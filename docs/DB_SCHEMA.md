Trong thiết kế cơ sở dữ liệu hướng tài liệu (Document Database) như MongoDB, sai lầm phổ biến nhất là bê nguyên tư duy chuẩn hóa bảng (3NF) từ SQL sang rồi lạm dụng `$lookup` , hoặc ngược lại là nhồi nhét toàn bộ dữ liệu vào một tài liệu khổng lồ gây chạm trần kích thước 16MB của BSON. 

Thiết kế dưới đây được xây dựng theo phương pháp **Access-Pattern Driven Design** (thiết kế từ truy vấn đọc/ghi thực tế và các kịch bản tranh chấp dữ liệu trong SRS), hướng tới 4 tiêu chuẩn vận hành thực tế: **truy vấn đọc nhanh với số lượng** **`$lookup` tối thiểu** , **thực thi tính bất biến (invariants) ngay tại tầng DB thay vì chỉ dựa vào code ứng dụng** , **tối ưu dung lượng cho gói MongoDB Atlas miễn phí (M0 – 512MB)** , và **tuân thủ nguyên tắc Zero-PII ở tầng giám sát** . 

# **1. Tổng quan Kiến trúc Dữ liệu (10 Collections)** 

Thay vì gộp chung mọi dữ liệu vận hành vào 5 collection nghiệp vụ, kiến trúc tách rạch ròi thành **2 tầng** để tránh phình tài liệu và tách biệt chu kỳ ghi/xóa (Lifecycle Isolation): 

**NhómCollectionVai trò cốt lõiTốc độ tăng trưởng & Cơ chế dọn rácCore Domain (5)** usersTài khoản, phân quyền RBAC, trạng thái khóa, ghi đè Quota riêngChậm, lưu lâu dàijob_workspacesKhông gian ứng tuyển gắn với 1 JD và 1 targetLevelTối đa 20 workspace/usercv_versionsBản nháp (DRAFT) và các phiên bản CV bất biến (ANALYZED)TTL 24h cho DRAFT; xóa dây chuyền khi xóa Workspaceinterview_sessionsMáy trạng thái phiên phỏng vấn, lịch sử lượt hỏi–đáp (tối đa 15 lượt), tóm tắt cuốn chiếuTrung bình (kích thước bị chặn trần ~60KB/phiên)evaluation_reportsBáo cáo phân tích CV–JD và Scorecard phỏng vấn bất biến (phục vụ Dashboard & So sánh)Trung bình, tối ưu hóa cho Aggregation Pipeline **Operational & Governance** 

**(5)** refresh_tokensLưu bản băm Refresh Token để thu hồi phiên tức thìTự xóa qua TTL Index khi hết hạn 7 ngàydaily_quota_usagesBộ đếm hạn mức ngày theo (userId, dateKey GMT+7) xử lý nguyên tửTự xóa qua TTL Index sau 90 ngàysystem_configsCấu hình động trọng số Rubric theo cấp độ và hạn mức mặc định toàn hệ thốngSingleton (1 tài liệu duy nhất, cập nhật tăng rubricVersion)sample_jdsKho JD mẫu ngành CNTT do Admin quản trịRất nhỏ (~10–30 tài liệu)ai_telemetry_logsNhật ký kỹ thuật gọi LLM (token, độ trễ, mã lỗi, không chứa PII) 

Tăng nhanh nhất — tự xóa qua TTL Index sau 90 ngày 

# **2. Thiết kế Chi tiết từng Collection & Luận giải Kiến trúc** 

**2.1.** **`users` và** **`refresh_tokens` (Xác thực & Thu hồi tức thì)** 

// Collection: users { _id: ObjectId, fullName: String,             // 2–80 ký tự email: String,                // Luôn chuẩn hóa trim().toLowerCase() trước khi lưu passwordHash: String,         // bcrypt (cost >= 10) role: "candidate" | "admin",  // Mặc định "candidate" 

status: "active" | "locked",  // Mặc định "active" lockReason: String | null,    // Lý do khi Admin khóa tài khoản customQuotaOverride: {        // Null = áp dụng mặc định từ system_configs dailyCvQuota: Number | null, dailyInterviewQuota: Number | null, dailyParseQuota: Number | null }, createdAt: Date, updatedAt: Date } // Indexes: // 1. { email: 1 } -> { unique: true } // 2. { role: 1, status: 1, createdAt: -1 } -> Hỗ trợ Admin lọc danh sách người dùng // Collection: refresh_tokens { _id: ObjectId, userId: ObjectId,             // Ref -> users._id tokenHash: String,            // SHA-256 của Refresh Token (không lưu plain text) userAgent: String,            // Hỗ trợ nhận diện thiết bị expiresAt: Date,              // now + 7 ngày createdAt: Date } // Indexes: // 1. { tokenHash: 1 } -> { unique: true } // 2. { userId: 1 } -> Hỗ trợ thu hồi toàn bộ phiên khi đổi mật khẩu hoặc bị khóa // 3. { expiresAt: 1 } -> { expireAfterSeconds: 0 } (TTL Index tự dọn rác) **Tại sao thiết kế như thế?** 

- **Chuẩn hóa email về chữ thường thay vì dùng Collation Index:** Trong MongoDB, nếu dùng case-insensitive collation cho index, mọi câu truy vấn về sau đều bắt buộc phải truyền đúng tham số .collation(...) nếu không sẽ bị _Collection Scan_ . Ép toLowerCase() ở tầng ứng dụng/Mongoose setter giúp truy vấn đơn giản và chắc chắn dùng đúng B-Tree Index. 

- **Tách riêng refresh_tokens khỏi users:** Nếu nhúng mảng refreshTokens[] vào users, mỗi lần người dùng đăng nhập trên nhiều thiết bị sẽ làm phình tài liệu users và không thể tận dụng **TTL Index** của MongoDB để tự động dọn token hết hạn. Khi Admin bấm khóa tài khoản (EC-QTA-07) hoặc người dùng đổi mật khẩu (FR-C02), chỉ cần chạy một lệnh deleteMany({ userId }) là thu hồi sạch phiên trên mọi thiết bị. 

- **Kiểm tra trạng thái khóa cực nhẹ (EC-QTA-07):** Vì status nằm ngay ở gốc tài liệu users có khóa chính _id, middleware trên các route AI chỉ cần truy vấn Users.findById(req.user.id, { status: 1 }).lean() (chỉ mất vài mili-giây hoặc kết hợp cache ngắn) để chặn ngay tài khoản vừa bị khóa mà không chờ Access Token hết hạn. 

**2.2.** **`system_configs` và** **`sample_jds` (Quản trị động)** 

// Collection: system_configs (Singleton document với _id cố định: "GLOBAL_CONFIG") { _id: "GLOBAL_CONFIG", quotas: { defaultDailyCvQuota: 5, defaultDailyInterviewQuota: 3, defaultDailyParseQuota: 15, maxTurnsPerInterview: 15 }, rubricVersion: 1,             // Tự động $inc lên 1 mỗi khi Admin sửa trọng số rubrics: { Intern: { cvWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 }, interviewWeights: { technical: 45, structure: 30, practical: 25 } }, Fresher: { cvWeights: { C1: 30, C2: 30, C3: 15, C4: 15, C5: 10 }, interviewWeights: { technical: 45, structure: 25, practical: 30 } }, Junior: { cvWeights: { C1: 30, C2: 35, C3: 20, C4: 5, C5: 10 }, interviewWeights: { technical: 40, structure: 20, practical: 40 } } }, updatedBy: ObjectId,          // Ref -> users._id (Admin) updatedAt: Date } // Collection: sample_jds { _id: ObjectId, title: String,                // Ví dụ: "Backend Intern (Node.js / Express)" roleCategory: String,         // "Backend" | "Frontend" | "Fullstack" | "Mobile" | "QA" targetLevel: "Intern" | "Fresher" | "Junior", jdText: String,               // 100–15.000 ký tự isActive: Boolean, createdBy: ObjectId, createdAt: Date, updatedAt: Date } // Index: { isActive: 1, targetLevel: 1, roleCategory: 1 } **Tại sao thiết kế như thế?** 

- **Singleton Pattern với _id: "GLOBAL_CONFIG":** Hệ thống chỉ có một cấu hình hiệu lực tại một thời điểm, việc dùng _id cố định giúp đọc trực tiếp theo khóa chính 

($O(1)$) và cập nhật nguyên tử kèm $inc: { rubricVersion: 1 } mà không bao giờ bị sinh nhầm hai bản ghi cấu hình trùng lặp. 

- **Hỗ trợ hóa giải mâu thuẫn CF-04:** Khi Admin sửa trọng số ở đây, lịch sử điểm đã chấm trong evaluation_reports không bị ảnh hưởng vì mỗi báo cáo đã chụp riêng bản sao rubricVersion và appliedWeights. 

2.3. `job_workspaces` (Cô lập ngữ cảnh ứng tuyển) // Collection: job_workspaces { _id: ObjectId, userId: ObjectId,             // Ref -> users._id (Bắt buộc lọc chống IDOR) title: String,                // 3–100 ký tự targetLevel: "Intern" | "Fresher" | "Junior", jdText: String,               // 100–15.000 ký tự jdSummary: String | null,     // Bản rút gọn JD (tối đa ~400 từ) cache sẵn cho Rolling Summary isJdLocked: Boolean,          // false -> chuyển thành true ngay khi có CV ANALYZED đầu tiên latestCvVersion: Number,      // Bộ đếm phiên bản (0, 1, 2...) phục vụ cấp số v1, v2 nguyên tử createdAt: Date, updatedAt: Date } // Indexes: // 1. { userId: 1, updatedAt: -1 } -> Hiển thị danh sách Workspace của user và đếm giới hạn 20 workspace 

#### **Tại sao thiết kế như thế?** 

- **Chống sửa JD làm hỏng lịch sử so sánh (CF-02):** Cờ isJdLocked cho phép tầng Service từ chối ngay yêu cầu sửa jdText/targetLevel bằng HTTP 409 Conflict mà không cần chạy thêm truy vấn countDocuments sang cv_versions. 

- **Cấp số phiên bản v1, v2, ... không bị trùng khi tranh chấp:** Khi chốt phân tích một bản nháp CV, Backend dùng lệnh nguyên tử findOneAndUpdate({ _id: workspaceId, userId }, { $inc: { latestCvVersion: 1 }, $set: { isJdLocked: true } }, { new: true }). Giá trị latestCvVersion trả về chính là versionNumber duy nhất, loại bỏ hoàn toàn race condition so với việc đếm count + 1. 

- **Cache jdSummary tại Workspace:** Một Workspace có thể chạy nhiều phiên phỏng vấn cho nhiều phiên bản CV khác nhau; lưu bản tóm tắt JD ngay tại đây giúp tái sử dụng cho cơ chế _Rolling Summary_ mà không phải gọi LLM tóm tắt lại JD mỗi lần mở phiên. 

2.4. cv_versions (Luồng 2 bước Draft $\rightarrow$ Analyzed & Chống trùng lặp) // Collection: cv_versions { _id: ObjectId, workspaceId: ObjectId,        // Ref -> job_workspaces._id userId: ObjectId,             // Denormalize từ workspace để lọc chống IDOR trực tiếp 

status: "DRAFT" | "ANALYZED", versionNumber: Number | null, // null khi DRAFT; 1, 2, 3... khi ANALYZED contentHash: String,          // SHA-256 của văn bản chuẩn hóa (phát hiện tải trùng EC-PDF-09) extractionMeta: { method: "text" | "vision" | "pasted", originalFileName: String | null, pageCount: Number | null, warnings: [String]          // Ví dụ: ["FONT_QUALITY_LOW", "MULTI_COLUMN_LAYOUT"] }, piiSignals: {                 // Cờ boolean gửi cho LLM chấm C5 thay vì gửi PII thật (CF-03) hasContactInfo: Boolean, hasGithubLink: Boolean, hasPortfolioLink: Boolean }, parsedData: {                 // Dữ liệu sạch cho chính chủ sở hữu xem và chỉnh sửa (Human-in-theloop) summary: String, skills: [String], projects: [{ name: String, role: String, techStack: [String], highlights: [String] }], experiences: [{ company: String, title: String, duration: String, highlights: [String] }], education: [{ school: String, major: String, gpa: String | null, period: String }] }, cvSummary: String | null,     // Tóm tắt cô đọng (~300 từ) tạo khi ANALYZED để nạp cho phỏng vấn latestReportId: ObjectId | null, // Con trỏ nhanh tới evaluation_reports._id (CV_ANALYSIS) expiresAt: Date | null,       // now + 24h khi DRAFT; gán null ngay khi chuyển sang ANALYZED createdAt: Date, updatedAt: Date } 

// Indexes: 

// 1. { workspaceId: 1, versionNumber: 1 } -> { unique: true, partialFilterExpression: { status: "ANALYZED", versionNumber: { $exists: true } } } 

// 2. { workspaceId: 1, userId: 1, status: 1, versionNumber: -1 } -> Danh sách phiên bản trong Workspace 

// 3. { workspaceId: 1, contentHash: 1, status: 1 } -> Kiểm tra tải trùng CV cực nhanh (ECPDF-09) 

// 4. { expiresAt: 1 } -> { expireAfterSeconds: 0 } (TTL Index tự xóa DRAFT mồ côi sau 24h) 

#### **Tại sao thiết kế như thế?** 

- **Partial Unique Index cho** **`(workspaceId, versionNumber)` :** Đây là điểm tinh tế rất dễ mắc lỗi nếu đánh Unique Index thường. Vì nhiều bản nháp `DRAFT` chưa được cấp số ( `versionNumber: null` ) có thể cùng tồn tại tạm thời, một Unique Index bình thường sẽ báo lỗi trùng `null` . Dùng `partialFilterExpression: { status: "ANALYZED", versionNumber: { $exists: true } }` chỉ áp đặt tính duy nhất cho các phiên bản đã chốt, hoàn toàn hợp khớp với luồng 2 bước của `CF-01` . 

- **Cơ chế tự hủy** **`DRAFT` bằng TTL Index (** **`EC-PDF-10` ):** Khi tạo bản nháp, `expiresAt` được đặt là `Date.now() + 24h` . Ngay khi ứng viên nhấn _"Xác nhận & Phân tích"_ , bản ghi chuyển sang `ANALYZED` và gán `expiresAt: null` — tiến trình TTL của MongoDB (chạy định kỳ khoảng 60 giây/lần) sẽ bỏ qua các tài liệu có `expiresAt: null` và chỉ tự động xóa sạch các bản nháp bị bỏ rơi quá 24 giờ. 

- **Denormalize** **`userId` vào** **`cv_versions` :** Theo yêu cầu chống IDOR ( `NFR-02` ), mọi truy vấn CV đều phải xác minh quyền sở hữu `{ _id: cvId, userId: req.user.id }` . Lưu trực tiếp `userId` ở đây giúp kiểm tra trong **1 truy vấn duy nhất** thay vì phải join ngược về `job_workspaces` . 

- **Tách** **`piiSignals` tách biệt khỏi** **`parsedData` (** **`CF-03` ):** Bản sạch `parsedData` chỉ phục vụ chủ sở hữu xem và chỉnh sửa trên UI; khi gửi ra LLM, lớp AI Orchestration tạo bản sao trong RAM, dùng Regex che mờ SĐT/email/địa chỉ trong văn bản nhưng vẫn gửi kèm đối tượng `piiSignals` dạng boolean để LLM chấm công bằng tiêu chí ATS `C5` . 

2.5. `interview_sessions` (Máy trạng thái, Khóa tranh chấp & Rolling Summary) // Collection: interview_sessions { _id: ObjectId, workspaceId: ObjectId, cvVersionId: ObjectId, userId: ObjectId,             // Denormalize chống IDOR targetLevel: "Intern" | "Fresher" | "Junior", // Snapshot phòng trường hợp đối chiếu nhanh 

// --- Quản lý Máy trạng thái (FSM) & Khóa đồng thời --status: "CREATED" | "IN_PROGRESS" | "PROCESSING_TURN" | "SCORING" | "COMPLETED" | "ABANDONED" | "EXPIRED", isActive: Boolean,            // true khi status thuộc [CREATED, IN_PROGRESS, PROCESSING_TURN, SCORING]; false ở trạng thái đóng 

lockedAt: Date | null,        // Thời điểm vào PROCESSING_TURN (kiểm tra Lease Timeout 90s - EC-INT-05) currentTurnIndex: Number,     // 0, 1, 2... Dùng cho Optimistic Concurrency đa tab (ECINT-04) lastActivityAt: Date,         // Kiểm tra bỏ dở quá 24h -> EXPIRED (EC-INT-07) // --- Snapshot bất biến ngữ cảnh đầu vào (tránh join mỗi lượt) --contextSnapshot: { cvVersionNumber: Number, cvSummary: String, jdSummary: String }, // --- Bộ đếm cứng điều khiển luồng hỏi (không giao cho LLM tự đếm - EC-INT-09) --currentTopicIndex: Number,    // 0..4 interviewPlan: [{ topicIndex: Number, topicName: String,          // Ví dụ: "Tối ưu truy vấn MongoDB trong dự án E-commerce" topicTag: String,           // Chuẩn hóa nhóm kiến thức: "Database", "REST API", "Auth/Security"... sourceAnchor: String,       // Dự án/kỹ năng trên CV làm mỏ neo hỏi sâu followUpCount: Number,      // Trần cứng: tối đa 2 hintCount: Number,          // Trần cứng: tối đa 1 status: "PENDING" | "ACTIVE" | "DONE" | "SKIPPED" }], answeredTopicsCount: Number,  // K: số chủ đề đã trả lời thực tế (dùng cho CF-05) totalTopicsCount: Number,     // N = 5 // --- Nén ngữ cảnh (Rolling Summary - FR-C09) --rollingSummary: String,       // Tóm tắt tích lũy các lượt từ lượt 1 đến (current - 2) // --- Lịch sử hội thoại nhúng (Bounded Array: trần cứng <= 15 lượt) --turns: [{ turnIndex: Number, topicIndex: Number, turnType: "MAIN" | "FOLLOW_UP" | "HINT", idempotencyKey: String | null, // UUID v4 từ Client khi user gửi trả lời (EC-INT-02) questionText: String, answerText: String | null, inputMode: "text" | "voice_edited" | null, isSkipped: Boolean, askedAt: Date, answeredAt: Date | null }], reportId: ObjectId | null,    // Con trỏ tới evaluation_reports._id khi COMPLETED 

createdAt: Date, updatedAt: Date } // Indexes: // 1. { userId: 1 } -> { unique: true, partialFilterExpression: { isActive: true } } //    (Ép cứng tối đa 1 phiên đang mở trên mỗi tài khoản ở tầng DB - FR-C09) // 2. { userId: 1, workspaceId: 1, createdAt: -1 } -> Lịch sử phỏng vấn theo Workspace // 3. { workspaceId: 1, isActive: 1 } -> Kiểm tra nhanh trước khi xóa Workspace (EC-INT-08) 

#### **Tại sao thiết kế như thế?** 

- **Nhúng (Embed) mảng turns[] thay vì tách collection interview_turns:** Vì quy định SRS khóa trần cứng **tối đa 15 lượt/phiên** (EC-QTA-03), mỗi lượt giới hạn câu trả lời tối đa 3.000 ký tự, tổng dung lượng mảng turns[] tối đa chỉ quanh mức 50–80KB — rất xa giới hạn 16MB của MongoDB. Nhúng turns[] mang lại hai lợi ích lớn: (1) khôi phục toàn bộ phòng phỏng vấn (EC-INT-01) chỉ tốn **1 lần đọc đĩa** , và (2) kiểm tra trùng idempotencyKey (EC-INT-02), tăng currentTurnIndex (EC-INT-04) và cập nhật rollingSummary diễn ra **nguyên tử trên cùng một tài liệu** mà không cần multi-document transaction. 

- **Ép giới hạn "Tối đa 1 phiên IN_PROGRESS/tài khoản" bằng Partial Unique Index trên isActive: true:** Nếu chỉ kiểm tra bằng if (await findActiveSession()) ở Express, hai tab bấm "Bắt đầu phỏng vấn" cùng lúc vẫn có thể lọt qua và tạo ra 2 phiên song song. Đặt trường boolean isActive kèm Partial Unique Index { userId: 1 }, { unique: true, partialFilterExpression: { isActive: true } } buộc MongoDB chặn triệt để tình huống này ngay ở tầng lưu trữ, đồng thời tương thích ổn định trên mọi phiên bản MongoDB. 

- **Tách bộ đếm followUpCount và hintCount vào interviewPlan[]:** LLM thường hay "quên" đếm số câu hỏi phụ và rơi vào vòng lặp hỏi mãi một chủ đề. Lưu trạng thái đếm cứng trong DB giúp Backend quyết định dứt khoát khi nào ép chuyển chủ đề (EC-INT-09) 

2.6. `evaluation_reports` (Báo cáo Bất biến & Tối ưu cho Aggregation) // Collection: evaluation_reports (Polymorphic Pattern: CV_ANALYSIS | INTERVIEW_SCORECARD) { _id: ObjectId, userId: ObjectId, workspaceId: ObjectId, reportType: "CV_ANALYSIS" | "INTERVIEW_SCORECARD", targetLevel: "Intern" | "Fresher" | "Junior", 

// --- Khóa liên kết theo loại báo cáo --cvVersionId: ObjectId,        // Luôn có (cả CV lẫn Phỏng vấn đều gắn với 1 CV Version) cvVersionNumber: Number,      // Denormalize (v1, v2...) để vẽ biểu đồ không cần $lookup interviewSessionId: ObjectId | null, // Chỉ có khi reportType === "INTERVIEW_SCORECARD" 

// --- Snapshot trọng số bất biến tại thời điểm chấm (CF-04) --rubricSnapshot: { rubricVersion: Number, appliedWeights: Object      // Lưu { C1..C5 } hoặc { technical, structure, practical } }, // --- Điểm tổng xác định do Backend tính (thang 0..100) --totalScore: Number,           // Làm tròn 1 chữ số thập phân (ví dụ: 78.5) // --- Dữ liệu riêng khi reportType === "CV_ANALYSIS" --cvAnalysis: {                 // null nếu là INTERVIEW_SCORECARD criteriaScores: [{          // Đúng 5 phần tử C1..C5 code: "C1" | "C2" | "C3" | "C4" | "C5", score: Number,            // Số nguyên 0..5 theo BARS evidence: String,         // Dẫn chứng trích từ CV feedback: String }], matchedSkills: [String], missingSkills: { required: [String], niceToHave: [String] }, rewriteSuggestions: [{      // Tối đa 5 gợi ý dạng XYZ/STAR có biến giữ chỗ [X%] section: String, originalBullet: String, suggestedBullet: String, placeholdersNote: String }] } | null, // --- Dữ liệu riêng khi reportType === "INTERVIEW_SCORECARD" --interviewScorecard: {         // null nếu là CV_ANALYSIS answeredTopicsCount: Number, // K totalTopicsCount: Number,    // N = 5 completionRatio: Number,     // K / N (0.4, 0.6, 1.0...) isPartial: Boolean,          // true nếu K < N includeInDefaultAvg: Boolean,// true nếu completionRatio >= 0.5 (CF-05) axisAverages: { technical: Number,         // Trung bình thang 0..5 structure: Number, practical: Number }, topicEvaluations: [{         // Phục vụ $unwind tìm Top 5 chủ đề yếu nhất (FR-C11) topicIndex: Number, topicName: String, 

topicTag: String,          // Ví dụ: "Database", "REST API", "React State" topicScore: Number,        // Điểm quy đổi thang 100 của riêng chủ đề này axes: { technical: { score: Number, evidence: String }, structure: { score: Number, evidence: String }, practical: { score: Number, evidence: String } }, strengths: [String], improvements: [String], idealAnswerOutline: String }], overallFeedback: String } | null, 

createdAt: Date } // Indexes: // 1. { userId: 1, reportType: 1, workspaceId: 1, createdAt: 1 } -> Biểu đồ tiến bộ CV & Phỏng vấn (FR-C11) // 2. { workspaceId: 1, reportType: 1, cvVersionId: 1 } -> So sánh trực tiếp 2 phiên bản CV v1 vs v2 (FR-C06) 

// 3. { userId: 1, reportType: 1, "interviewScorecard.includeInDefaultAvg": 1, createdAt: 1 } -> Lọc nhanh cho CF-05 

#### **Tại sao thiết kế như thế?** 

- **Tách evaluation_reports thành collection riêng thay vì nhúng vào cv_versions hay interview_sessions:** 

   - cv_versions chứa cấu trúc CV thô, interview_sessions chứa lịch sử chat turns[] khá nặng. Khi vẽ Dashboard cá nhân (FR-C11) hoặc so sánh v1 với v2 (FRC06), hệ thống chỉ cần đọc trực tiếp từ evaluation_reports mà **không phải kéo theo hàng chục KB lịch sử hội thoại hay nội dung CV** và **không cần $lookup** nhờ đã denormalize cvVersionNumber và workspaceId. 

- **Đưa cờ includeInDefaultAvg được tính sẵn vào tài liệu (Computed Pattern):** Thay vì bắt MongoDB tính phép chia $divide: [K, N] trên từng tài liệu mỗi lần ứng viên mở Dashboard, cờ boolean này giúp bộ lọc mặc định completionRatio >= 0.5 (CF-05) tận dụng trực tiếp Compound Index số 3. 

- **Lưu rubricSnapshot bất biến:** Bảo vệ tuyệt đối tính toàn vẹn lịch sử khi Admin chỉnh trọng số (CF-04), đồng thời cho phép màn hình so sánh v1 và v2 kiểm tra v1.rubricSnapshot.rubricVersion !== v2.rubricSnapshot.rubricVersion để hiển thị cảnh báo lệch trọng số. 

2.7. `daily_quota_usages` (Kiểm soát hạn mức nguyên tử theo GMT+7) // Collection: daily_quota_usages { 

_id: ObjectId, userId: ObjectId, dateKey: String,              // "YYYY-MM-DD" tính cố định theo múi giờ Asia/Ho_Chi_Minh (EC-QTA-05) cvAnalyzeUsed: Number,        // Mặc định trần 5/ngày interviewUsed: Number,        // Mặc định trần 3/ngày pdfParseUsed: Number,         // Trần bảo vệ ngầm 15/ngày (EC-QTA-04) expiresAt: Date,              // Tự dọn sau 90 ngày để giữ DB Atlas gọn nhẹ updatedAt: Date } // Indexes: // 1. { userId: 1, dateKey: 1 } -> { unique: true } // 2. { expiresAt: 1 } -> { expireAfterSeconds: 0 } (TTL Index) 

#### **Tại sao thiết kế như thế?** 

- **Tách khỏi** **`users` để tránh ghi tranh chấp (Write Contention) và tăng trưởng vô hạn:** Nếu lưu lịch sử sử dụng hằng ngày thành mảng trong `users` , mảng sẽ dài mãi theo thời gian. Tách thành từng document theo cặp `(userId, dateKey)` vừa hỗ trợ **cập nhật nguyên tử không bị race condition (** **`EC-QTA-01` )** , vừa tự động dọn sạch lịch sử cũ bằng TTL Index sau 90 ngày, lại giúp Admin dễ dàng xem lượng dùng trong ngày của bất kỳ người dùng nào ( `FR-A01` ). 

- **Lưu** **`dateKey` dạng chuỗi** **`"YYYY-MM-DD"` theo** **`Asia/Ho_Chi_Minh` :** Giải quyết dứt điểm lỗi lệch múi giờ UTC+0 trên máy chủ Cloud ( `EC-QTA-05` ) mà không cần các phép so sánh khoảng `Date` phức tạp giữa `$gte` và `$lt` . 

2.8. `ai_telemetry_logs` (Giám sát AI tuân thủ Zero-PII) // Collection: ai_telemetry_logs { _id: ObjectId, userId: ObjectId | null,      // Chỉ phục vụ truy vết spam, không gắn với nội dung văn bản taskType: "PDF_PARSE" | "CV_VALIDATE" | "CV_ANALYZE" | "INTERVIEW_INIT" | "INTERVIEW_TURN" | "INTERVIEW_SCORE", provider: String,             // Ví dụ: "gemini" | "openai" | "groq" model: String,                // Ví dụ: "gemini-2.5-flash" promptTokens: Number, completionTokens: Number, estimatedCostUsd: Number, latencyMs: Number, status: "SUCCESS" | "FAILED", errorCode: String | null,     // "429_RATE_LIMIT" | "504_TIMEOUT" | "ZOD_VALIDATION_ERROR" | null zodFirstPassSuccess: Boolean | null, // Đo tỷ lệ vượt qua kiểm chứng Zod ngay lần đầu (NFR-04) 

retryCount: Number,           // 0, 1, 2 pdfExtractionOutcome: "text" | "vision" | "rejected" | null, injectionSuspected: Boolean,  // Cờ phát hiện mẫu Prompt Injection đáng ngờ (EC-PDF-08) createdAt: Date               // Dùng làm khóa lọc thời gian và TTL Index } // Indexes: // 1. { createdAt: -1, taskType: 1, status: 1 } -> Phục vụ Aggregation lọc 24h / 7 ngày / 30 ngày (FR-A03) // 2. { createdAt: 1 } -> { expireAfterSeconds: 7776000 } (TTL tự xóa sau 90 ngày bảo vệ hạn mức 512MB của Atlas M0) 

#### **Tại sao thiết kế như thế?** 

- **Zero-PII theo thiết kế (Privacy by Design):** Schema hoàn toàn không có bất kỳ trường nào chứa nội dung CV, JD hay câu trả lời (NFR-03). Nhờ đó, trang Admin Dashboard (FR-A03) có thể tổng hợp toàn bộ chỉ số vận hành và xuất số liệu thực nghiệm cho báo cáo cuối kỳ mà không có nguy cơ lộ thông tin cá nhân của ứng viên. 

- **Index bắt đầu bằng createdAt: -1:** Mọi truy vấn Admin Observability đều lọc trước theo cửa sổ thời gian (24h, 7 ngày, 30 ngày), nên đặt createdAt ở vị trí đầu tiên của Compound Index giúp MongoDB chỉ quét đúng lát cắt thời gian cần thiết. 

# **3. Các mẫu Thao tác Nguyên tử & Aggregation Cốt lõi** 

Thiết kế Schema tốt phải đi kèm cách thao tác đúng với động cơ lưu trữ MongoDB để giải quyết 4 bài toán hóc búa nhất trong SRS: 

**3.1. Cấp phát Quota Nguyên tử (Tránh bẫy** **`upsert` sinh lỗi** **`E11000` –** **`EC-QTA-01` ,** **`ECQTA-02` )** 

Một lỗi kinh điển khi viết `findOneAndUpdate` kèm `upsert: true` và điều kiện `$lt: limit` trong MongoDB là: khi tài liệu đã tồn tại nhưng `used >= limit` , bộ lọc không khớp nên MongoDB cố tạo tài liệu mới và ném ra ngoại lệ trùng khóa `E11000` . Cách xử lý chuẩn ở tầng Service gồm 2 bước ngắn gọn: 

// Bước 1: Đảm bảo bản ghi ngày hôm nay tồn tại (idempotent, không tăng bộ đếm) await DailyQuotaUsage.updateOne( { userId, dateKey }, { $setOnInsert: { cvAnalyzeUsed: 0, interviewUsed: 0, pdfParseUsed: 0, expiresAt: addDays(new Date(), 90) 

} }, { upsert: true } ); 

// Bước 2: Reserve nguyên tử (chỉ thành công nếu cvAnalyzeUsed < effectiveLimit) const reserved = await DailyQuotaUsage.findOneAndUpdate( { userId, dateKey, cvAnalyzeUsed: { $lt: effectiveLimit } }, { $inc: { cvAnalyzeUsed: 1 } }, { new: true } ); 

if (!reserved) { throw new AppError(429, "DAILY_QUOTA_EXCEEDED"); } 

try { 

// Gọi LLM + Zod Validate + Lưu CV ANALYZED & EvaluationReport (Commit) } catch (err) { // Pha 3: Refund nguyên tử nếu lỗi xuất phát từ hệ thống/LLM/Zod (EC-QTA-02) await DailyQuotaUsage.updateOne( 

{ userId, dateKey, cvAnalyzeUsed: { $gt: 0 } }, { $inc: { cvAnalyzeUsed: -1 } } ); throw err; } 

**3.2. Khóa lượt phỏng vấn + Kiểm soát đa tab + Tự mở khóa 90 giây (** **`EC-INT-03` ,** **`04` ,** **`05` )** 

Thay vì viết nhiều câu lệnh `if/else` dễ dính race condition, toàn bộ logic chống double-click, chống lệch tab và tự giải phóng khóa treo 90 giây được gói trong **một lệnh** **`findOneAndUpdate` nguyên tử duy nhất** : 

const leaseCutoff = new Date(Date.now() - 90_000); // 90 giây 

const lockedSession = await InterviewSession.findOneAndUpdate( { _id: sessionId, userId, currentTurnIndex: expectedTurnIndex, // Chống lệch đa tab (EC-INT-04) $or: [ { status: "IN_PROGRESS" }, 

// Tự động thu hồi khóa nếu bị treo quá 90s do crash server (EC-INT-05) { status: "PROCESSING_TURN", lockedAt: { $lt: leaseCutoff } } ] }, { $set: { status: "PROCESSING_TURN", lockedAt: new Date(), lastActivityAt: new Date() } }, { new: true } ); // Nếu lockedSession === null: truy vấn nhẹ trạng thái hiện tại để phân biệt // giữa 409 TURN_IN_PROGRESS (double-click) và 409 STALE_SESSION_STATE (đa tab). 

## **3.3. Aggregation Pipeline tìm Top 5 Chủ đề Kỹ thuật yếu nhất (** **`FR-C11` )** 

Nhờ cấu trúc `topicEvaluations[]` được gắn `topicTag` chuẩn hóa ngay trong `evaluation_reports` , truy vấn thống kê chủ đề cần ôn tập chạy rất gọn và tận dụng hoàn toàn Compound Index: 

const weakTopics = await EvaluationReport.aggregate([ { $match: { userId: new ObjectId(userId), reportType: "INTERVIEW_SCORECARD", "interviewScorecard.includeInDefaultAvg": true // Áp dụng quy tắc CF-05 } }, { $unwind: "$interviewScorecard.topicEvaluations" }, { $group: { _id: "$interviewScorecard.topicEvaluations.topicTag", avgScore: { $avg: "$interviewScorecard.topicEvaluations.topicScore" }, appearances: { $sum: 1 }, lastTestedAt: { $max: "$createdAt" } } }, { $sort: { avgScore: 1, appearances: -1 } }, // Điểm thấp nhất & hay gặp nhất lên đầu { $limit: 5 }, { $project: { 

_id: 0, topicTag: "$_id", avgScore: { $round: ["$avgScore", 1] }, appearances: 1, lastTestedAt: 1 } } ]); 

## **3.4. Xóa dây chuyền sạch (Cascading Hard Delete – FR-C02)** 

MongoDB không tự động thực thi ON DELETE CASCADE như SQL. Do MongoDB Atlas (kể cả gói M0 miễn phí) vận hành dưới dạng Replica Set, thao tác xóa một JobWorkspace hoặc xóa toàn bộ User nên bọc trong một **Multi-Document Transaction** (mongoose.startSession() $\rightarrow$ session.withTransaction(...)) để xóa đồng bộ evaluation_reports $\rightarrow$ interview_sessions $\rightarrow$ cv_versions $\rightarrow$ job_workspaces (và refresh_tokens, daily_quota_usages, users nếu xóa tài khoản). Lưu ý nhỏ cho môi trường phát triển cục bộ: nếu chạy MongoDB local dạng standalone (không bật Replica Set), Transaction sẽ không khả dụng — nên nhóm nên dùng chung trực tiếp **MongoDB Atlas** (tạo 2 database riêng dev và prod trên cùng cluster) ngay từ Tuần 1 để môi trường dev và deploy giống nhau. 

### 4. Tóm tắt các Quyết định Đánh đổi Kiến trúc (ADR Summary) 

**Quyết định thiết kếPhương án đã chọnPhương án loại bỏLý do đánh đổi cốt lõiLưu lượt hội thoại phỏng vấn** Nhúng turns[] vào interview_sessionsTách collection interview_turns 

Số lượt bị chặn trần cứng ở 15 (EC-QTA-03), nên nhúng cho phép đọc/khôi phục phiên và cập nhật nguyên tử idempotencyKey trong 1 thao tác duy nhất. 

**Lưu kết quả chấm điểm** Tách sang collection evaluation_reports (Polymorphic)Nhúng trực tiếp vào cv_versions & interview_sessions 

Giảm lượng dữ liệu quét khi chạy Dashboard Aggregation (FR-C11) và so sánh v1–v2 (FR-C06) mà không kéo theo lịch sử chat hay dữ liệu CV thô. 

**Lưu lịch sử hạn mức ngày** Tách collection daily_quota_usages + TTL 90 ngàyNhúng mảng lịch sử vào users 

Tránh mảng tăng trưởng không giới hạn trong users, hỗ trợ khóa nguyên tử theo (userId, dateKey) không làm nghẽn thao tác đăng nhập. 

**Lưu Rubric trong báo cáo** Chụp rubricSnapshot bất biến vào từng evaluation_reportsChỉ lưu rubricVersion rồi join về lịch sử Rubric 

Bảo toàn tính trung thực lịch sử (CF-04) mà không cần bảng lịch sử phiên bản Rubric phức tạp và không cần $lookup khi xem lại báo cáo. 

**Tệp PDF CV gốc** Xử lý trên RAM buffer rồi hủy ngay (FR-C02)Lưu tệp nhị phân bằng GridFS hoặc ổ đĩa server 

Tiết kiệm dung lượng gói Atlas M0 512MB, tránh mất file trên filesystem tạm thời của Render, và giảm thiểu rủi ro lưu trữ tệp chứa PII gốc 

