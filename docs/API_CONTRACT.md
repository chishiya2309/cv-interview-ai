# API Contract & Architecture Design (`docs/API_CONTRACT.md`)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Mã tài liệu / Phiên bản** | `docs/API_CONTRACT.md` — Phiên bản `1.0.0` (Baseline MVP) |
| **Tham chiếu nguồn chân lý** | `docs/SPEC.md` (v1.0), `docs/DB_SCHEMA.md`, `docs/RUBRIC_CONFIG.md`, `docs/RULE.md` |
| **Kiến trúc mục tiêu** | RESTful HTTP/JSON (`/api/v1`) trên Express.js + Node.js + MongoDB Atlas + Zod |
| **Mục đích** | Hợp đồng bất biến giữa Thành viên A (Backend/AI) và Thành viên B (Frontend/MSW) để phát triển song song từ Tuần 1, triệt tiêu Context Drift |

---

## 1. Luận giải Kiến trúc & Đánh đổi Thiết kế (Architecture Decision Records — ADR)

Trước khi đi vào danh sách endpoint, mọi quyết định thiết kế trong tài liệu này đều được chọn có chủ đích theo bài toán thực tế (MERN + LLM, 2 kỹ sư × 4 tuần, yêu cầu cao về tính toàn vẹn dữ liệu, chống race condition và bảo mật Zero-PII).

### ADR-01: Chọn RESTful HTTP/JSON (`/api/v1`) thay vì GraphQL hoặc tRPC

| Phương án | Đánh giá trong ngữ cảnh dự án | Quyết định |
| :--- | :--- | :---: |
| **REST + URI Versioning (`/api/v1`)** | Tự nhiên với `multipart/form-data` (tải tệp PDF CV), tận dụng trực tiếp mã trạng thái HTTP ngữ nghĩa (`409`, `422`, `429`), dễ test bằng Postman/Supertest, dễ mock bằng MSW, và tương thích chuẩn học thuật Express.js. | **Chọn** |
| **tRPC** | Type-safety tuyệt vời cho TypeScript monorepo, nhưng dự án hiện tại dùng JavaScript/JSX (`vite.config.js`, `commitlint.config.cjs`), đồng thời tRPC xử lý upload binary PDF và HTTP status code ngữ nghĩa kém tự nhiên hơn REST. | Loại |
| **GraphQL** | Quá phức tạp (over-engineering) cho 1 client web duy nhất, khó cấu hình Rate Limit theo từng tác vụ AI (`POST /analyze` vs `GET /dashboard`), và tốn thêm thời gian dựng schema/resolver trong khung 4 tuần. | Loại |

- **Trade-off chấp nhận:** REST có thể phát sinh một vài payload trả thừa trường nhỏ so với GraphQL (over-fetching nhẹ), nhưng được hóa giải bằng thiết kế response gọn theo từng màn hình (ví dụ `GET /users/me` trả kèm quota hiện tại và `activeInterviewSessionId` để giảm vòng gọi thừa lúc khởi động app).

---

### ADR-02: Chuẩn hóa Response Envelope thống nhất

Mọi endpoint (trừ `204 No Content`) đều trả về đúng 1 trong 2 cấu trúc bao bọc (Envelope):

```json
// Thành công (2xx)
{
  "success": true,
  "data": { "...": "..." },
  "meta": {
    "timestamp": "2026-04-12T10:15:30.123Z",
    "requestId": "req_01JRX9K2M4N6P8Q0"
  }
}

// Thất bại (4xx / 5xx)
{
  "success": false,
  "error": {
    "code": "DAILY_QUOTA_EXCEEDED",
    "message": "Bạn đã dùng hết 5 lượt phân tích CV hôm nay. Hạn mức sẽ làm mới lúc 00:00 (GMT+7).",
    "details": {
      "quotaType": "cvAnalyze",
      "used": 5,
      "limit": 5,
      "resetsAt": "2026-04-13T00:00:00+07:00"
    }
  },
  "meta": {
    "timestamp": "2026-04-12T10:15:30.123Z",
    "requestId": "req_01JRX9K2M4N6P8Q0"
  }
}
```

- **Tại sao chọn Envelope thay vì Direct Data?**
  1. Frontend chỉ cần viết **1 Axios/Fetch interceptor duy nhất** để xử lý lỗi tập trung (tự động refresh token khi `401 TOKEN_EXPIRED`, tự đăng xuất khi `403 ACCOUNT_LOCKED`, hiện toast tiếng Việt từ `error.message`, hiển thị countdown khi `429 DAILY_QUOTA_EXCEEDED`).
  2. Mọi request đều gắn `requestId` để đối chiếu log server khi debug mà **không bao giờ rò rỉ stack trace hay chi tiết nội bộ** (`NFR-05`).
- **Trade-off:** Tốn thêm ~60 byte wrapper JSON mỗi response — hoàn toàn không đáng kể so với lợi ích đồng nhất code FE/BE.

---

### ADR-03: Mô hình Hybrid REST — Tài nguyên chuẩn + Sub-resource hành động cho FSM & LLM

Theo chuẩn REST thuần túy, nhiều tài liệu khuyên chỉ dùng `PATCH /cvs/:id { status: "ANALYZED" }`. Tuy nhiên, trong hệ thống có **tác vụ bất đồng bộ tốn tiền (LLM), trừ Quota nguyên tử và Máy trạng thái (FSM)**, cách làm đó rất nguy hiểm vì trộn lẫn thao tác sửa dữ liệu nhẹ (không tốn Quota) với thao tác kích hoạt AI (trừ Quota & khóa bất biến).

Do đó, hợp đồng áp dụng **Hybrid REST (tương tự Stripe / GitHub API)**:
- **CRUD tài nguyên chuẩn (danh từ số nhiều):** `/workspaces`, `/cvs/:cvId`, `/interviews/:sessionId`, `/admin/users`.
- **Hành động chuyển trạng thái có tác dụng phụ nặng (Sub-resource verb có chủ đích):**
  - `POST /api/v1/workspaces/:workspaceId/clone` (`CF-02`)
  - `POST /api/v1/workspaces/:workspaceId/cvs/parse` (`CF-01` Bước 1 — không trừ Quota phân tích)
  - `POST /api/v1/cvs/:cvId/analyze` (`CF-01` Bước 2 — trừ Quota & khóa bất biến)
  - `POST /api/v1/interviews/:sessionId/turns` (`EC-INT-02..06` — khóa nguyên tử + idempotency)
  - `POST /api/v1/interviews/:sessionId/end` (`CF-05` — kết thúc sớm / chốt điểm)
- **Trade-off:** Hơi lệch khỏi REST thuần túy (pure HATEOAS), nhưng đổi lại **gắn middleware Rate Limit, Quota Check và Lock Status cực kỳ chính xác** trên từng route cụ thể, không bao giờ xảy ra lỗi chặn nhầm quyền đọc (`EC-QTA-08`).

---

### ADR-04: Phản hồi Synchronous JSON (MVP) thay vì SSE Streaming cho Lượt Phỏng vấn

`SPEC.md` (`NFR-01`) nêu *"ưu tiên Streaming SSE hoặc hiển thị tiến độ từng bước"*. Sau khi phân tích sâu kiến trúc AI Orchestration, hợp đồng chọn **Synchronous HTTP JSON cho MVP** (kèm hướng nâng cấp SSE ở V2):

- **Tại sao KHÔNG stream trực tiếp token thô từ LLM trong MVP?**
  1. Ở mỗi lượt phỏng vấn, LLM phải trả về **Structured Output JSON** gồm nhiều trường đồng bộ (`evaluation`, `nextAction: FOLLOW_UP | NEXT_TOPIC | COMPLETE`, `nextQuestion`, `updatedRollingSummary`) và **100% phải qua kiểm chứng Zod (`NFR-04`)** trước khi ghi vào MongoDB. Nếu stream token ra UI trước khi Zod pass và sau đó gặp lỗi schema phải retry (`EC-INT-06`), văn bản đã hiện trên màn hình bị giật/xóa ngược gây vỡ trải nghiệm.
  2. Kết hợp `Idempotency-Key` (`EC-INT-02`) + khóa nguyên tử `PROCESSING_TURN` (`EC-INT-03`) trên một HTTP POST chuẩn đơn giản, ổn định và dễ test E2E hơn rất nhiều so với SSE qua proxy Render/Vercel (thường hay bị buffer hoặc ngắt kết nối sớm).
- **Giải pháp UX bù đắp:** Với độ trễ mục tiêu `< 8s` (`NFR-01`), Frontend hiển thị trạng thái tiến độ tự nhiên (*"Người phỏng vấn đang phân tích câu trả lời..."* + nút *"Tải lại trạng thái phiên"* sau 45s theo `EC-INT-05`). Khi cần nâng cấp SSE sau này, chỉ cần hỗ trợ header `Accept: text/event-stream` trên chính endpoint `POST /interviews/:sessionId/turns` mà không phá vỡ contract.

---

### ADR-05: Chống IDOR bằng `404 RESOURCE_NOT_FOUND` thay vì `403 Forbidden`

- Khi Candidate A gửi request đọc/sửa/xóa `workspaceId`, `cvId` hoặc `sessionId` thuộc về Candidate B, truy vấn luôn lọc `{ _id, userId: req.user.id }` (`NFR-02`). Nếu không khớp, Backend trả **HTTP `404 RESOURCE_NOT_FOUND`** thay vì `403 Forbidden`.
- **Tại sao?** Trả `403` sẽ vô tình xác nhận với kẻ tấn công rằng ID tài nguyên đó **có tồn tại** trong hệ thống (Object ID Enumeration). Chỉ dùng `403 Forbidden` cho lỗi phân quyền vai trò (`candidate` gọi `/api/v1/admin/*` → `403 FORBIDDEN_ROLE`) hoặc tài khoản bị khóa (`403 ACCOUNT_LOCKED`).

---

### ADR-06: Chiến lược Mock dữ liệu bằng MSW (Mock Service Worker) thay vì `json-server`

- **Tại sao chọn MSW thay vì `json-server`?**
  - `json-server` chỉ giả lập được CRUD phẳng, **không thể** giả lập `multipart/form-data` tải PDF, cookie `HttpOnly`, header `Idempotency-Key`, các lỗi xung đột trạng thái `409` (`JD_LOCKED_AFTER_ANALYSIS`, `TURN_IN_PROGRESS`, `STALE_SESSION_STATE`), hay dữ liệu Aggregation của Dashboard.
  - **MSW** chạy trực tiếp như Service Worker trong trình duyệt (cùng origin, không cần chạy thêm port/server), dùng chung **cùng một bộ Zod Schema & Fixture** trong thư mục `shared/` của monorepo. Thành viên B chỉ cần bật biến môi trường `VITE_ENABLE_MSW=true` là dựng trọn vẹn 100% màn hình và test mọi kịch bản biên ngay từ Tuần 1.

---

## 2. Quy ước Chung (Global Conventions)

### 2.1. Base URL, Content-Type & Quy ước Dữ liệu
- **Base Path:** `/api/v1`
- **Content-Type:** `application/json; charset=utf-8` (riêng upload PDF dùng `multipart/form-data`).
- **Naming Convention:** `camelCase` cho toàn bộ JSON keys và query params (khớp 100% với `DB_SCHEMA.md` để chống Context Drift).
- **ID Format:** Chuỗi MongoDB ObjectId 24 ký tự hex (ví dụ: `"661a2b3c4d5e6f7a8b9c0d1e"`). Luôn trả field tên `id` (hoặc giữ nhất quán `id` ánh xạ từ `_id` qua Mongoose `toJSON` transform — **chốt dùng `id` ở toàn bộ JSON response** để Frontend không bao giờ phải đoán `_id` hay `id`).
- **Date/Time Format:** ISO-8601 UTC (`"2026-04-12T10:15:30.000Z"`). Riêng mốc reset Quota gửi kèm chuỗi ISO có offset Việt Nam (`"2026-04-13T00:00:00+07:00"`) theo `EC-QTA-05`.
- **Pagination:** Dùng **Offset Pagination** (`?page=1&limit=20`, tối đa `limit=50`) cho danh sách Admin Users và Sample JDs (tập dữ liệu nhỏ–trung bình, Admin cần nhảy trang). Các danh sách nhỏ bị chặn trần nghiệp vụ (tối đa 20 Workspaces, danh sách CV trong 1 Workspace) trả trọn mảng không cần phân trang phức tạp.

### 2.2. Xác thực & Phân quyền (Auth & RBAC Headers)
- **Access Token (JWT, hạn 15 phút):** Gửi qua header `Authorization: Bearer <accessToken>`. Lưu trong bộ nhớ RAM (React state/Zustand) phía Frontend, **không lưu `localStorage`** để chống XSS.
- **Refresh Token (Opaque random 256-bit, hạn 7 ngày):** Lưu trong Cookie `HttpOnly; Secure; SameSite=None` (production cross-site Vercel–Render) hoặc `SameSite=Lax` (dev cùng origin), tên cookie: `refreshToken`. Chỉ gửi tự động tới đường dẫn `Path=/api/v1/auth`.
- **Kiểm tra khóa tức thì (`EC-QTA-07`):** Mọi route AI và route ghi nhạy cảm chạy middleware `requireActiveAccount` kiểm tra `Users.findById(req.user.id, { status: 1 }).lean()`. Nếu `status === "locked"` → trả ngay `403 ACCOUNT_LOCKED`.

### 2.3. Standard Headers (Rate Limit, Idempotency & Tracing)

| Header | Hướng | Bắt buộc | Mô tả |
| :--- | :---: | :---: | :--- |
| `Authorization` | Request | Route bảo vệ | `Bearer <accessToken>` |
| `Idempotency-Key` | Request | `POST .../turns` | UUID v4 do Client sinh cho mỗi lượt trả lời (`EC-INT-02`) |
| `X-Request-Id` | Response | Mọi response | Mã truy vết request trùng với `meta.requestId` |
| `X-RateLimit-Limit` | Response | Route có RL | Tổng số request tối đa trong cửa sổ (60/phút thường, 10/phút AI) |
| `X-RateLimit-Remaining` | Response | Route có RL | Số request còn lại trong cửa sổ hiện tại |
| `X-RateLimit-Reset` | Response | Route có RL | Unix timestamp (giây) thời điểm reset cửa sổ |
| `Retry-After` | Response | Khi trả `429` | Số giây cần chờ trước khi thử lại |

### 2.4. Giới hạn Bảo vệ (2 Lớp độc lập)
1. **Lớp 1 — Rate Limit tốc độ:**
   - Auth Login: tối đa `5` lần sai / `15 phút` theo cặp `(IP, email)` (`FR-G02`).
   - API CRUD thường: `60 req / phút / userId`.
   - API AI (`/parse`, `/analyze`, `/interviews`, `/turns`, `/end`): `10 req / phút / userId`.
2. **Lớp 2 — Daily Quota nghiệp vụ (reset `00:00:00 Asia/Ho_Chi_Minh`):**
   - `dailyCvQuota`: mặc định `5` lượt/ngày.
   - `dailyInterviewQuota`: mặc định `3` phiên/ngày (trần cứng `15` lượt/phiên).
   - `dailyParseQuota`: mặc định `15` lượt/ngày (`EC-QTA-04`).
   - Công thức tính lượt còn lại: `remaining = Math.max(0, limit - used)` (`EC-QTA-06`).

---

## 3. Bảng Mã lỗi Chuẩn hóa (Standardized Error Registry)

Mọi mã lỗi dưới đây là **hợp đồng bắt buộc**. Backend phải trả đúng `HTTP Status` + `error.code`, Frontend dựa vào `error.code` để rẽ nhánh UX (hiện dialog, đồng bộ tab, auto-logout...).

| HTTP | `error.code` | Ngữ cảnh / Mã SRS | Hành động UX khuyến nghị phía Frontend |
| :---: | :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Dữ liệu đầu vào không qua Zod (`NFR-02`) | Highlight lỗi đỏ trực tiếp dưới từng field theo `error.details.fields[]`. |
| `400` | `INVALID_FILE_SIGNATURE` | Tệp giả mạo `.pdf`, thiếu `%PDF-` (`EC-PDF-01`) | Báo định dạng PDF không hợp lệ + nút chuyển sang tab *"Dán văn bản CV"*. |
| `400` | `PDF_PAGE_LIMIT_EXCEEDED` | Tệp PDF vượt quá 5 trang (`EC-PDF-02`) | Nhắc giới hạn tối đa 5 trang + hướng dẫn rút gọn hoặc dán text. |
| `400` | `INVALID_RUBRIC_WEIGHTS` | Trọng số âm hoặc tổng ≠ 100% (`FR-A02`) | Highlight tổng trọng số màu đỏ, vô hiệu hóa lưu cho tới khi đủ 100%. |
| `401` | `UNAUTHORIZED` | Thiếu Access Token (`FR-G03`) | Chuyển hướng về `/login`. |
| `401` | `TOKEN_EXPIRED` | Access Token hết hạn 15 phút (`FR-G02`) | Interceptor âm thầm gọi `POST /auth/refresh` rồi replay request cũ. |
| `401` | `INVALID_CREDENTIALS` | Sai email hoặc mật khẩu khi đăng nhập | Hiện thông báo chung *"Email hoặc mật khẩu không chính xác"* (không lộ email tồn tại hay không). |
| `401` | `INVALID_REFRESH_TOKEN` | Refresh Token hết hạn hoặc đã bị thu hồi | Xóa state đăng nhập, chuyển về `/login`. |
| `403` | `FORBIDDEN_ROLE` | `candidate` gọi `/api/v1/admin/*` (`US-A03`) | Hiện trang 403 hoặc chuyển về Dashboard của ứng viên. |
| `403` | `ACCOUNT_LOCKED` | Tài khoản bị Admin khóa (`EC-QTA-07`) | Tự động đăng xuất ngay, hiện modal kèm `error.details.lockReason`. |
| `404` | `RESOURCE_NOT_FOUND` | Không tìm thấy hoặc không thuộc `userId` (`NFR-02`) | Hiện Empty/404 State, không tiết lộ tồn tại tài nguyên. |
| `409` | `EMAIL_ALREADY_EXISTS` | Đăng ký trùng email (`FR-G02`) | Hiện lỗi ngay dưới ô Email. |
| `409` | `WORKSPACE_LIMIT_REACHED` | Đạt trần 20 Workspace hoạt động (`FR-C01`) | Hiện thông báo yêu cầu xóa bớt Workspace cũ trước khi tạo mới. |
| `409` | `JD_LOCKED_AFTER_ANALYSIS` | Sửa `jdText`/`targetLevel` khi đã có CV `ANALYZED` (`CF-02`) | Hiện modal giải thích + nút 1-click **"Nhân bản Workspace mới"**. |
| `409` | `CV_ALREADY_ANALYZED` | Sửa nháp hoặc bấm phân tích lại CV đã `ANALYZED` (`CF-01`) | Điều hướng sang màn hình xem báo cáo CV đó hoặc gợi ý tạo v2. |
| `409` | `ACTIVE_INTERVIEW_EXISTS` | Tạo phiên mới khi đang có phiên `IN_PROGRESS`, hoặc xóa Workspace/CV dính phiên đang mở (`FR-C09`, `EC-INT-08`) | Nếu tạo mới: nút *"Tiếp tục phiên đang dở"*. Nếu xóa: hiện hộp thoại xác nhận rồi gọi lại kèm `?force=true`. |
| `409` | `TURN_IN_PROGRESS` | Double-click / gửi song song khi đang `PROCESSING_TURN` (`EC-INT-03`) | Giữ nguyên trạng thái loading, bỏ qua thao tác bấm thừa. |
| `409` | `STALE_SESSION_STATE` | Đa tab gửi `expectedTurnIndex` cũ (`EC-INT-04`) | Dùng `error.details.latestSession` để tự động đồng bộ lại UI + hiện toast *"Phiên vừa được cập nhật từ tab khác"*. |
| `409` | `SESSION_NOT_ACTIVE` | Gửi câu trả lời vào phiên đã `COMPLETED`/`ABANDONED`/`EXPIRED` | Đồng bộ lại trạng thái phiên, chuyển sang Scorecard hoặc màn hình kết thúc. |
| `413` | `FILE_TOO_LARGE` | Tệp PDF vượt quá 5MB (`EC-PDF-02`) | Báo lỗi ngay trước khi upload (FE check) và xử lý fallback từ BE. |
| `422` | `PDF_ENCRYPTED` | PDF đặt mật khẩu bảo vệ (`EC-PDF-03`) | Hướng dẫn gỡ mật khẩu hoặc chuyển sang tab *"Dán văn bản CV"*. |
| `422` | `PDF_CORRUPTED` | Tệp PDF 0 byte hoặc hỏng cấu trúc (`EC-PDF-03`) | Hướng dẫn xuất lại PDF hoặc dán văn bản. |
| `422` | `NOT_A_VALID_CV` | Tài liệu rác không phải CV (`EC-PDF-07`) | Hiện thông báo lịch sự kèm `error.details.reason`, không trừ Quota phân tích. |
| `429` | `LOGIN_RATE_LIMITED` | Sai mật khẩu ≥ 5 lần / 15 phút (`FR-G02`) | Hiện đếm ngược theo `Retry-After`. |
| `429` | `RATE_LIMIT_EXCEEDED` | Quá tần suất gọi API/phút | Hiện toast *"Bạn thao tác quá nhanh, vui lòng thử lại sau vài giây"*. |
| `429` | `DAILY_QUOTA_EXCEEDED` | Hết hạn mức ngày (CV / Interview / Parse) (`EC-QTA-01`, `04`) | Vô hiệu hóa nút AI, hiện đồng hồ đếm ngược đến `00:00 (GMT+7)`. |
| `502` | `AI_PROVIDER_ERROR` | LLM trả lỗi 429/500/Zod sau khi hết retry (`EC-INT-06`, `EC-QTA-02`) | Trấn an người dùng: *"Hệ thống AI tạm quá tải. Dữ liệu của bạn được giữ nguyên và lượt dùng (nếu có) đã tự động hoàn lại."* + nút *"Thử lại"*. |
| `504` | `AI_TIMEOUT` | Parse quá 30s hoặc LLM timeout (`EC-PDF-10`, `NFR-01`) | Giữ nguyên tệp/câu trả lời trên UI + nút *"Thử lại"*. |
| `500` | `INTERNAL_SERVER_ERROR` | Lỗi không lường trước | Hiện thông báo chung kèm `meta.requestId` để báo hỗ trợ. |

---

## 4. Đặc tả Chi tiết Endpoints theo Phân hệ

> **Lưu ý về Khách (`FR-G01`):** Trang giới thiệu và Báo cáo minh họa tĩnh (Sample CV–JD Report & Sample Scorecard) được đọc trực tiếp từ tệp JSON cục bộ phía Frontend — **không tạo endpoint Backend** để đảm bảo chi phí DB/LLM bằng 0.

---

### 4.1. Phân hệ Xác thực & Tài khoản (`Auth & Profile`)

| Method | Endpoint | Auth / Role | SRS | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | `FR-G02` | Đăng ký tài khoản `candidate` mới |
| `POST` | `/api/v1/auth/login` | Public | `FR-G02` | Đăng nhập, cấp Access Token + Cookie Refresh Token |
| `POST` | `/api/v1/auth/refresh` | Cookie | `FR-G02` | Cấp lại Access Token mới (xoay vòng Refresh Token) |
| `POST` | `/api/v1/auth/logout` | Cookie / Auth | `FR-G02` | Thu hồi Refresh Token hiện tại và xóa Cookie |
| `GET` | `/api/v1/users/me` | Candidate / Admin | `FR-C02`, `FR-C09` | Lấy hồ sơ, hạn mức ngày hiện tại và phiên phỏng vấn đang dở (nếu có) |
| `PATCH` | `/api/v1/users/me/password` | Candidate / Admin | `FR-C02` | Đổi mật khẩu và thu hồi toàn bộ phiên trên mọi thiết bị |
| `DELETE` | `/api/v1/users/me` | Candidate | `FR-C02`, `EC-INT-08` | Xóa vĩnh viễn toàn bộ tài khoản & dữ liệu liên quan (Hard Delete) |

#### `POST /api/v1/auth/register`
- **Request Body:**
```json
{
  "fullName": "Nguyễn Văn An",
  "email": "An.Nguyen@Example.com",
  "password": "Password123"
}
```
- **Validation:** `fullName` (2–80 ký tự), `email` (RFC, BE tự `trim().toLowerCase()`), `password` (≥ 8 ký tự, ít nhất 1 chữ cái và 1 chữ số).
- **Response `201 Created`:** (+ header `Set-Cookie: refreshToken=...; HttpOnly; Secure; Path=/api/v1/auth; Max-Age=604800`)
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "expiresIn": 900,
    "user": {
      "id": "661a2b3c4d5e6f7a8b9c0d1e",
      "fullName": "Nguyễn Văn An",
      "email": "an.nguyen@example.com",
      "role": "candidate",
      "status": "active"
    }
  },
  "meta": { "timestamp": "2026-04-12T10:00:00.000Z", "requestId": "req_01" }
}
```
- **Errors:** `400 VALIDATION_ERROR`, `409 EMAIL_ALREADY_EXISTS`.

#### `POST /api/v1/auth/login`
- **Request Body:** `{ "email": "an.nguyen@example.com", "password": "Password123" }`
- **Response `200 OK`:** Giống cấu trúc `data` của `/register` + `Set-Cookie`.
- **Errors:** `401 INVALID_CREDENTIALS`, `403 ACCOUNT_LOCKED`, `429 LOGIN_RATE_LIMITED`.

#### `POST /api/v1/auth/refresh`
- **Request:** Tự động đọc cookie `refreshToken` (không cần body).
- **Response `200 OK`:** `{ "success": true, "data": { "accessToken": "...", "expiresIn": 900 } }` (+ xoay vòng cookie mới).
- **Errors:** `401 INVALID_REFRESH_TOKEN`, `403 ACCOUNT_LOCKED`.

#### `POST /api/v1/auth/logout`
- **Response `204 No Content`** (+ `Clear-Cookie: refreshToken`).

#### `GET /api/v1/users/me`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "661a2b3c4d5e6f7a8b9c0d1e",
      "fullName": "Nguyễn Văn An",
      "email": "an.nguyen@example.com",
      "role": "candidate",
      "status": "active",
      "createdAt": "2026-04-01T08:00:00.000Z"
    },
    "quota": {
      "dateKey": "2026-04-12",
      "resetsAt": "2026-04-13T00:00:00+07:00",
      "cvAnalyze": { "used": 2, "limit": 5, "remaining": 3 },
      "interview": { "used": 1, "limit": 3, "remaining": 2 },
      "pdfParse": { "used": 3, "limit": 15, "remaining": 12 }
    },
    "activeInterview": {
      "sessionId": "661f99994d5e6f7a8b9c0d99",
      "workspaceId": "661b11114d5e6f7a8b9c0d22",
      "workspaceTitle": "Backend Intern Node.js - Shopee",
      "status": "IN_PROGRESS",
      "currentTurnIndex": 3,
      "lastActivityAt": "2026-04-12T09:50:00.000Z"
    }
  }
}
```
> *Lưu ý:* `activeInterview` là `null` nếu không có phiên đang mở. Việc nhúng sẵn `quota` và `activeInterview` giúp Navbar và Banner *"Tiếp tục phiên phỏng vấn đang dở"* hiển thị ngay lập tức chỉ với 1 request khởi động.

#### `PATCH /api/v1/users/me/password`
- **Request Body:** `{ "currentPassword": "Password123", "newPassword": "NewPassword456" }`
- **Response `200 OK`:** `{ "success": true, "data": { "message": "Đổi mật khẩu thành công. Vui lòng đăng nhập lại trên các thiết bị khác." } }` (BE chạy `RefreshToken.deleteMany({ userId })` và cấp lại cặp token mới cho phiên hiện tại).
- **Errors:** `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`.

#### `DELETE /api/v1/users/me?force=false`
- **Request Body:** `{ "password": "Password123" }` (bắt buộc xác nhận mật khẩu chống bấm nhầm/CSRF).
- **Hành vi (`EC-INT-08`):** Nếu tài khoản đang có phiên phỏng vấn `IN_PROGRESS` và `force !== true` → trả `409 ACTIVE_INTERVIEW_EXISTS`. Khi `force=true` → chạy MongoDB Transaction xóa dây chuyền toàn bộ `evaluation_reports`, `interview_sessions`, `cv_versions`, `job_workspaces`, `refresh_tokens`, `daily_quota_usages`, `users`.
- **Response `204 No Content`** (+ xóa cookie).

---

### 4.2. Phân hệ Dữ liệu Tham chiếu (`Sample JDs & Active Rubrics`)

| Method | Endpoint | Auth / Role | SRS | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/sample-jds` | Candidate / Admin | `FR-C01` | Lấy danh sách JD mẫu CNTT đang hoạt động (`isActive: true`) |
| `GET` | `/api/v1/rubrics/active` | Candidate / Admin | `FR-A02` | Xem bảng trọng số Rubric đang áp dụng & `rubricVersion` |

#### `GET /api/v1/sample-jds?targetLevel=Intern&roleCategory=Backend`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "661a00004d5e6f7a8b9c0001",
        "title": "Backend Intern (Node.js / Express / MongoDB)",
        "roleCategory": "Backend",
        "targetLevel": "Intern",
        "jdText": "Chúng tôi tìm kiếm thực tập sinh Backend Node.js..."
      }
    ]
  }
}
```

#### `GET /api/v1/rubrics/active`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "rubricVersion": 1,
    "rubrics": {
      "Intern": {
        "cvWeights": { "C1": 25, "C2": 30, "C3": 10, "C4": 20, "C5": 15 },
        "interviewWeights": { "technical": 45, "structure": 30, "practical": 25 }
      },
      "Fresher": {
        "cvWeights": { "C1": 30, "C2": 30, "C3": 15, "C4": 15, "C5": 10 },
        "interviewWeights": { "technical": 45, "structure": 25, "practical": 30 }
      },
      "Junior": {
        "cvWeights": { "C1": 30, "C2": 35, "C3": 20, "C4": 5, "C5": 10 },
        "interviewWeights": { "technical": 40, "structure": 20, "practical": 40 }
      }
    }
  }
}
```

---

### 4.3. Phân hệ Không gian Ứng tuyển (`Job Workspaces`)

| Method | Endpoint | Auth / Role | SRS | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces` | Candidate | `FR-C01` | Danh sách Workspace của tôi (tối đa 20) |
| `POST` | `/api/v1/workspaces` | Candidate | `FR-C01` | Tạo Workspace mới |
| `GET` | `/api/v1/workspaces/:workspaceId` | Candidate (Owner) | `FR-C01` | Xem chi tiết Workspace kèm danh sách phiên bản CV |
| `PATCH` | `/api/v1/workspaces/:workspaceId` | Candidate (Owner) | `FR-C01`, `CF-02` | Sửa `title` (hoặc `jdText`/`targetLevel` nếu chưa khóa) |
| `POST` | `/api/v1/workspaces/:workspaceId/clone` | Candidate (Owner) | `CF-02` | Nhân bản sang Workspace mới để đổi JD/Level mà giữ sạch lịch sử cũ |
| `DELETE` | `/api/v1/workspaces/:workspaceId` | Candidate (Owner) | `FR-C02`, `EC-INT-08` | Xóa dây chuyền Workspace & toàn bộ CV/Phỏng vấn/Báo cáo con |

#### `POST /api/v1/workspaces`
- **Request Body:**
```json
{
  "title": "Backend Intern Node.js - VNG",
  "targetLevel": "Intern",
  "jdText": "Yêu cầu nắm vững JavaScript ES6+, Node.js, Express.js, MongoDB, RESTful API, Git..."
}
```
- **Validation:** `title` (3–100 ký tự), `targetLevel` (`"Intern" | "Fresher" | "Junior"`), `jdText` (100–15.000 ký tự). Kiểm tra số lượng hiện tại `< 20`.
- **Response `201 Created`:**
```json
{
  "success": true,
  "data": {
    "id": "661b11114d5e6f7a8b9c0d22",
    "title": "Backend Intern Node.js - VNG",
    "targetLevel": "Intern",
    "jdText": "Yêu cầu nắm vững JavaScript ES6+...",
    "isJdLocked": false,
    "latestCvVersion": 0,
    "createdAt": "2026-04-12T10:05:00.000Z",
    "updatedAt": "2026-04-12T10:05:00.000Z"
  }
}
```
- **Errors:** `400 VALIDATION_ERROR`, `409 WORKSPACE_LIMIT_REACHED`.

#### `GET /api/v1/workspaces`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "661b11114d5e6f7a8b9c0d22",
        "title": "Backend Intern Node.js - VNG",
        "targetLevel": "Intern",
        "isJdLocked": true,
        "latestCvVersion": 2,
        "latestCvScore": 81.5,
        "interviewCount": 1,
        "updatedAt": "2026-04-12T11:30:00.000Z"
      }
    ],
    "total": 1,
    "maxAllowed": 20
  }
}
```

#### `PATCH /api/v1/workspaces/:workspaceId`
- **Request Body:** `{ "title"?: "...", "targetLevel"?: "...", "jdText"?: "..." }`
- **Hành vi (`CF-02`):** Nếu `workspace.isJdLocked === true` và request có truyền `jdText` hoặc `targetLevel` khác giá trị hiện tại → từ chối bằng `409 JD_LOCKED_AFTER_ANALYSIS`:
```json
{
  "success": false,
  "error": {
    "code": "JD_LOCKED_AFTER_ANALYSIS",
    "message": "Workspace này đã có CV được phân tích nên không thể sửa JD hoặc Cấp độ. Hãy nhân bản sang Workspace mới để giữ sạch lịch sử so sánh.",
    "details": { "suggestedAction": "CLONE_WORKSPACE" }
  }
}
```

#### `POST /api/v1/workspaces/:workspaceId/clone`
- **Request Body (Optional override):**
```json
{
  "title": "Backend Fresher Node.js - VNG (Copy)",
  "targetLevel": "Fresher",
  "jdText": "..."
}
```
- **Response `201 Created`:** Trả Workspace mới với `isJdLocked: false`, `latestCvVersion: 0`.

#### `DELETE /api/v1/workspaces/:workspaceId?force=false`
- **Hành vi (`EC-INT-08`):** Nếu có phiên phỏng vấn `isActive: true` thuộc Workspace này và `force !== true` → trả `409 ACTIVE_INTERVIEW_EXISTS` kèm `{ activeSessionId }`. Khi `force=true` → xóa dây chuyền trong MongoDB Transaction.
- **Response `204 No Content`**.

---

### 4.4. Phân hệ Tải CV, Xác nhận Nháp (HITL), Phân tích & So sánh Phiên bản

| Method | Endpoint | Auth / Role | Quota / RL | SRS | Mô tả |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/workspaces/:workspaceId/cvs/parse` | Candidate (Owner) | RL AI + `dailyParseQuota` (15/ngày) | `FR-C03`, `CF-01`, `EC-PDF-01..10` | **Bước 1:** Tải PDF hoặc dán text → bóc tách sang bản nháp `DRAFT` |
| `GET` | `/api/v1/cvs/:cvId` | Candidate (Owner) | RL thường | `FR-C04`, `FR-C05` | Xem chi tiết CV (`DRAFT` hoặc `ANALYZED` kèm báo cáo) |
| `PATCH` | `/api/v1/cvs/:cvId/draft` | Candidate (Owner) | RL thường | `FR-C04`, `CF-01` | **Bước 1.5 (HITL):** Lưu chỉnh sửa JSON khi còn là `DRAFT` |
| `POST` | `/api/v1/cvs/:cvId/analyze` | Candidate (Owner) | RL AI + `dailyCvQuota` (5/ngày) | `FR-C05`, `CF-01`, `CF-03`, `EC-QTA-01,02` | **Bước 2:** Khóa bản nháp thành `ANALYZED` (v1, v2...) & chấm điểm CV–JD |
| `GET` | `/api/v1/workspaces/:workspaceId/cvs/compare` | Candidate (Owner) | RL thường | `FR-C06`, `CF-04`, `EC-QTA-08` | Đối chiếu cạnh nhau 2 phiên bản `ANALYZED` trong cùng Workspace |
| `DELETE` | `/api/v1/cvs/:cvId` | Candidate (Owner) | RL thường | `FR-C02`, `EC-INT-08` | Xóa vĩnh viễn 1 phiên bản CV (kiểm tra `?force=true` nếu dính phỏng vấn dở) |

#### `POST /api/v1/workspaces/:workspaceId/cvs/parse`
- **Hỗ trợ 2 định dạng đầu vào:**
  1. `multipart/form-data`: field `file` (tệp `.pdf`, ≤ 5MB, ≤ 5 trang, kiểm tra magic bytes `%PDF-`).
  2. `application/json`: `{ "pastedText": "Nguyễn Văn An - Backend Intern..." }` (300–20.000 ký tự).
- **Quy trình Backend:** Xử lý buffer trên RAM rồi hủy ngay (`FR-C02`) → kiểm tra mật độ chữ `< 150 ký tự/trang` hoặc tỷ lệ lỗi font `> 12%` để tự rẽ nhánh Vision AI (`EC-PDF-04`, `05`) → tiền kiểm `is_valid_cv` (`EC-PDF-07`) → tính `contentHash` SHA-256 đối chiếu bản `ANALYZED` cũ (`EC-PDF-09`) → tạo `cv_versions` trạng thái `DRAFT` với `expiresAt = now + 24h` (`EC-PDF-10`). **Không trừ `dailyCvQuota`.**
- **Response `201 Created`:**
```json
{
  "success": true,
  "data": {
    "cv": {
      "id": "661c22224d5e6f7a8b9c0d33",
      "workspaceId": "661b11114d5e6f7a8b9c0d22",
      "status": "DRAFT",
      "versionNumber": null,
      "extractionMeta": {
        "method": "vision",
        "originalFileName": "CV_NguyenVanAn_Canva.pdf",
        "pageCount": 2,
        "warnings": ["IMAGE_BASED_PDF_VISION_FALLBACK"]
      },
      "piiSignals": {
        "hasContactInfo": true,
        "hasGithubLink": true,
        "hasPortfolioLink": false
      },
      "parsedData": {
        "summary": "Sinh viên năm cuối CNTT định hướng Backend Node.js...",
        "skills": ["Node.js", "Express.js", "MongoDB", "Docker", "Git"],
        "projects": [
          {
            "name": "E-Commerce REST API",
            "role": "Backend Developer",
            "techStack": ["Node.js", "Express", "MongoDB", "Redis"],
            "highlights": ["Xây dựng API giỏ hàng và xác thực JWT."]
          }
        ],
        "experiences": [],
        "education": [
          {
            "school": "ĐH Công nghệ Thông tin",
            "major": "Kỹ thuật Phần mềm",
            "gpa": "3.45/4.0",
            "period": "2022 - 2026"
          }
        ]
      },
      "expiresAt": "2026-04-13T10:10:00.000Z"
    },
    "duplicateWarning": {
      "isDuplicate": false,
      "existingCvId": null,
      "existingVersionNumber": null
    }
  }
}
```
- **Errors:** `400 INVALID_FILE_SIGNATURE`, `400 PDF_PAGE_LIMIT_EXCEEDED`, `413 FILE_TOO_LARGE`, `422 PDF_ENCRYPTED`, `422 PDF_CORRUPTED`, `422 NOT_A_VALID_CV`, `429 DAILY_QUOTA_EXCEEDED` (parse), `502 AI_PROVIDER_ERROR`, `504 AI_TIMEOUT`.

#### `PATCH /api/v1/cvs/:cvId/draft`
- **Request Body:** `{ "parsedData": { /* 5 khối summary, skills, projects, experiences, education */ } }`
- **Response `200 OK`:** Trả lại đối tượng `cv` đã cập nhật (cập nhật lại `contentHash`).
- **Errors:** `400 VALIDATION_ERROR`, `404 RESOURCE_NOT_FOUND`, `409 CV_ALREADY_ANALYZED`.

#### `POST /api/v1/cvs/:cvId/analyze`
- **Request Body (Optional):** Cho phép gửi kèm `{ "parsedData": { ... } }` nếu người dùng sửa xong rồi bấm thẳng *"Xác nhận & Phân tích"* (giảm 1 lần gọi `PATCH` thừa).
- **Quy trình Backend:** Reserve-Commit-Refund `dailyCvQuota` (`EC-QTA-01`, `02`) → tạo bản sao che mờ PII trong RAM + giữ `piiSignals` (`CF-03`) → bọc `<candidate_cv_data>` chống Prompt Injection (`EC-PDF-08`) → gọi LLM Structured Output → Zod Validate → tính tổng điểm xác định thang 100 theo `system_configs.rubrics[targetLevel]` → cấp `versionNumber` nguyên tử từ `job_workspaces` + bật `isJdLocked: true` → lưu `evaluation_reports` (`CV_ANALYSIS`) + chuyển CV sang `ANALYZED` (`expiresAt: null`).
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "cv": {
      "id": "661c22224d5e6f7a8b9c0d33",
      "workspaceId": "661b11114d5e6f7a8b9c0d22",
      "status": "ANALYZED",
      "versionNumber": 1,
      "latestReportId": "661d33334d5e6f7a8b9c0d44"
    },
    "report": {
      "id": "661d33334d5e6f7a8b9c0d44",
      "reportType": "CV_ANALYSIS",
      "targetLevel": "Intern",
      "cvVersionNumber": 1,
      "rubricSnapshot": {
        "rubricVersion": 1,
        "appliedWeights": { "C1": 25, "C2": 30, "C3": 10, "C4": 20, "C5": 15 }
      },
      "totalScore": 74.0,
      "cvAnalysis": {
        "criteriaScores": [
          {
            "code": "C1",
            "score": 4,
            "evidence": "CV có Node.js, Express.js, MongoDB và Git khớp yêu cầu chính của JD.",
            "feedback": "Bổ sung thêm Unit Test (Jest) và kiến thức CI/CD cơ bản nếu đã từng dùng."
          },
          { "code": "C2", "score": 4, "evidence": "...", "feedback": "..." },
          { "code": "C3", "score": 2, "evidence": "...", "feedback": "..." },
          { "code": "C4", "score": 4, "evidence": "...", "feedback": "..." },
          { "code": "C5", "score": 4, "evidence": "...", "feedback": "..." }
        ],
        "matchedSkills": ["Node.js", "Express.js", "MongoDB", "REST API", "Git"],
        "missingSkills": {
          "required": ["Unit Testing (Jest)", "SQL cơ bản"],
          "niceToHave": ["Redis Caching", "Docker Compose"]
        },
        "rewriteSuggestions": [
          {
            "section": "projects[0].highlights[0]",
            "originalBullet": "Xây dựng API giỏ hàng và xác thực JWT.",
            "suggestedBullet": "Thiết kế và triển khai [N] RESTful API cho module giỏ hàng và xác thực JWT (Access/Refresh Token), hỗ trợ [M] người dùng thử nghiệm với độ trễ trung bình dưới [X ms].",
            "placeholdersNote": "Thay [N], [M], [X ms] bằng số liệu đo thực tế từ dự án của bạn."
          }
        ]
      },
      "createdAt": "2026-04-12T10:15:00.000Z"
    },
    "remainingQuota": { "used": 3, "limit": 5, "remaining": 2 }
  }
}
```
- **Errors:** `409 CV_ALREADY_ANALYZED`, `429 DAILY_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR` (đã hoàn Quota), `504 AI_TIMEOUT` (đã hoàn Quota).

#### `GET /api/v1/workspaces/:workspaceId/cvs/compare?baseId=<cvId1>&targetId=<cvId2>`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "rubricVersionMismatch": true,
    "rubricWarning": "Trọng số tiêu chí đã cập nhật giữa hai phiên bản (Rubric v1 → v2). Vui lòng đối chiếu thêm điểm gốc thang 0–5 của từng tiêu chí.",
    "base": {
      "cvId": "661c22224d5e6f7a8b9c0d33",
      "versionNumber": 1,
      "totalScore": 74.0,
      "rubricVersion": 1,
      "analyzedAt": "2026-04-12T10:15:00.000Z"
    },
    "target": {
      "cvId": "661c55554d5e6f7a8b9c0d55",
      "versionNumber": 2,
      "totalScore": 84.5,
      "rubricVersion": 2,
      "analyzedAt": "2026-04-13T09:00:00.000Z"
    },
    "totalScoreDelta": 10.5,
    "criteriaDiff": [
      { "code": "C1", "baseScore": 4, "targetScore": 5, "delta": 1 },
      { "code": "C2", "baseScore": 4, "targetScore": 4, "delta": 0 },
      { "code": "C3", "baseScore": 2, "targetScore": 4, "delta": 2 },
      { "code": "C4", "baseScore": 4, "targetScore": 4, "delta": 0 },
      { "code": "C5", "baseScore": 4, "targetScore": 4, "delta": 0 }
    ],
    "skillsDiff": {
      "resolvedMissingRequired": ["Unit Testing (Jest)"],
      "remainingMissingRequired": ["SQL cơ bản"],
      "newlyMatchedSkills": ["Unit Testing (Jest)", "Redis"]
    }
  }
}
```
- **Errors:** `400 VALIDATION_ERROR` (thiếu `baseId`/`targetId` hoặc trùng nhau), `404 RESOURCE_NOT_FOUND` (1 trong 2 CV không thuộc Workspace hoặc chưa `ANALYZED`).

---

### 4.5. Phân hệ Phỏng vấn Giả lập Thích ứng & Scorecard (`Interviews`)

| Method | Endpoint | Auth / Role | Quota / RL | SRS | Mô tả |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/interviews/active` | Candidate | RL thường | `FR-C09`, `EC-INT-07` | Kiểm tra phiên đang mở hoặc vừa `EXPIRED` quá 24h |
| `POST` | `/api/v1/interviews` | Candidate | RL AI + `dailyInterviewQuota` (3/ngày) | `FR-C07`, `EC-QTA-03` | Khởi tạo phiên mới từ 1 CV `ANALYZED`, sinh 5 chủ đề + Q1 |
| `GET` | `/api/v1/interviews/:sessionId` | Candidate (Owner) | RL thường | `EC-INT-01`, `EC-INT-05` | Lấy toàn bộ trạng thái phiên & lịch sử lượt (Resume + tự mở khóa 90s) |
| `POST` | `/api/v1/interviews/:sessionId/turns` | Candidate (Owner) | RL AI (không trừ Quota ngày) | `FR-C07..09`, `CF-06`, `EC-INT-02..06,09` | Gửi câu trả lời / Xin gợi ý / Bỏ qua câu hỏi |
| `POST` | `/api/v1/interviews/:sessionId/end` | Candidate (Owner) | RL AI (không trừ Quota ngày) | `FR-C10`, `CF-05`, `EC-INT-07` | Kết thúc sớm hoặc chốt chấm điểm phiên `EXPIRED` (`K ≥ 2`) |
| `GET` | `/api/v1/interviews/:sessionId/scorecard` | Candidate (Owner) | RL thường | `FR-C10`, `EC-QTA-08` | Xem bảng điểm 3 trục bất biến |
| `GET` | `/api/v1/workspaces/:workspaceId/interviews` | Candidate (Owner) | RL thường | `FR-C09` | Lịch sử các phiên phỏng vấn thuộc Workspace |

#### `POST /api/v1/interviews`
- **Request Body:** `{ "cvVersionId": "661c22224d5e6f7a8b9c0d33" }`
- **Quy trình Backend:** Kiểm tra `cvVersion.status === "ANALYZED"` → Reserve `dailyInterviewQuota` → tạo `interview_sessions` (Partial Unique Index `isActive: true` tự chặn tạo song song) → gọi LLM sinh `interviewPlan` (5 chủ đề) + Câu hỏi 1 → chuyển `IN_PROGRESS` (nếu lỗi LLM → hủy bản ghi `CREATED` + Refund Quota).
- **Response `201 Created`:**
```json
{
  "success": true,
  "data": {
    "session": {
      "id": "661f99994d5e6f7a8b9c0d99",
      "workspaceId": "661b11114d5e6f7a8b9c0d22",
      "cvVersionId": "661c22224d5e6f7a8b9c0d33",
      "targetLevel": "Intern",
      "status": "IN_PROGRESS",
      "currentTurnIndex": 0,
      "currentTopicIndex": 0,
      "answeredTopicsCount": 0,
      "totalTopicsCount": 5,
      "maxTurns": 15,
      "interviewPlan": [
        {
          "topicIndex": 0,
          "topicName": "Thiết kế xác thực JWT trong dự án E-Commerce",
          "topicTag": "Auth/Security",
          "followUpCount": 0,
          "hintCount": 0,
          "status": "ACTIVE"
        }
      ],
      "turns": [
        {
          "turnIndex": 0,
          "topicIndex": 0,
          "turnType": "MAIN",
          "questionText": "Trong dự án E-Commerce REST API trên CV, bạn đã dùng JWT để xác thực. Hãy giải thích luồng hoạt động giữa Access Token và Refresh Token mà bạn đã triển khai?",
          "answerText": null,
          "inputMode": null,
          "isSkipped": false,
          "askedAt": "2026-04-12T10:30:00.000Z",
          "answeredAt": null
        }
      ],
      "lastActivityAt": "2026-04-12T10:30:00.000Z"
    },
    "remainingQuota": { "used": 2, "limit": 3, "remaining": 1 }
  }
}
```
- **Errors:** `404 RESOURCE_NOT_FOUND`, `409 ACTIVE_INTERVIEW_EXISTS`, `429 DAILY_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR`.

#### `POST /api/v1/interviews/:sessionId/turns`
- **Headers:** `Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000` (bắt buộc UUID v4).
- **Request Body:**
```json
{
  "expectedTurnIndex": 0,
  "action": "ANSWER",
  "answerText": "Em dùng Access Token hạn 15 phút lưu ở memory để gửi qua header Bearer, còn Refresh Token hạn 7 ngày lưu trong HttpOnly cookie để chống XSS...",
  "inputMode": "voice_edited"
}
```
  - `action`: `"ANSWER"` (`answerText` bắt buộc 10–3.000 ký tự) | `"HINT"` (xin gợi ý nhỏ, tối đa 1 lần/chủ đề theo `EC-INT-09`) | `"SKIP"` (bỏ qua câu hỏi, `answerText` tùy chọn).
  - `inputMode`: `"text"` | `"voice_edited"` (`CF-06`).
- **Quy trình Backend:**
  1. Kiểm tra `turns` có sẵn `idempotencyKey` chưa → nếu có, trả thẳng kết quả lượt đó (`200 OK`, không gọi LLM — `EC-INT-02`).
  2. Chạy lệnh nguyên tử `findOneAndUpdate` khóa `PROCESSING_TURN` kèm `expectedTurnIndex` và Lease Timeout 90s (`EC-INT-03`, `04`, `05`).
  3. Từ lượt 3 trở đi, nén ngữ cảnh bằng `Rolling Summary` (`FR-C09`).
  4. Kiểm tra bộ đếm cứng DB (`followUpCount < 2`, `hintCount < 1`, `turns.length < 15`) để quyết định hỏi đào sâu, gợi ý, chuyển chủ đề hay chốt phiên (`SCORING → COMPLETED`).
  5. Nếu lỗi LLM/Zod sau retry → rollback về `IN_PROGRESS` (`EC-INT-06`).
- **Response `200 OK` (Trường hợp tiếp tục hỏi):**
```json
{
  "success": true,
  "data": {
    "sessionStatus": "IN_PROGRESS",
    "currentTurnIndex": 1,
    "currentTopicIndex": 0,
    "answeredTopicsCount": 0,
    "nextAction": "FOLLOW_UP",
    "previousTurn": {
      "turnIndex": 0,
      "answerText": "Em dùng Access Token hạn 15 phút...",
      "briefFeedback": "Hướng tiếp cận tách Access/Refresh Token và dùng HttpOnly cookie rất chuẩn."
    },
    "nextTurn": {
      "turnIndex": 1,
      "topicIndex": 0,
      "turnType": "FOLLOW_UP",
      "questionText": "Vậy nếu người dùng bị lộ Refresh Token hoặc bị Admin khóa tài khoản ngay khi Access Token còn hạn 10 phút, bạn xử lý thu hồi thế nào?",
      "askedAt": "2026-04-12T10:32:15.000Z"
    },
    "topicControls": {
      "canRequestHint": true,
      "remainingFollowUps": 1
    },
    "reportId": null
  }
}
```
- **Response `200 OK` (Trường hợp hoàn tất chủ đề cuối hoặc chạm trần 15 lượt):**
  `sessionStatus: "COMPLETED"`, `nextTurn: null`, `reportId: "661e4444..."` (Frontend điều hướng thẳng sang màn hình Scorecard).
- **Errors:** `400 VALIDATION_ERROR`, `409 TURN_IN_PROGRESS`, `409 STALE_SESSION_STATE` (kèm `details.latestSession`), `409 SESSION_NOT_ACTIVE`, `502 AI_PROVIDER_ERROR`.

#### `POST /api/v1/interviews/:sessionId/end`
- **Request Body:** `{ "reason": "USER_EARLY_EXIT" }` (tùy chọn).
- **Hành vi (`CF-05`):**
  - Nếu `answeredTopicsCount < 2`: Chuyển trạng thái sang `ABANDONED`, `isActive: false`, **không tạo `evaluation_reports`**, trả nhận xét ngắn cho câu đã làm (nếu `K === 1`).
  - Nếu `answeredTopicsCount >= 2`: Chuyển `SCORING → COMPLETED`, tạo Scorecard với `isPartial: K < N`, `includeInDefaultAvg: (K / N) >= 0.5`.
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "sessionStatus": "COMPLETED",
    "answeredTopicsCount": 3,
    "totalTopicsCount": 5,
    "isPartial": true,
    "includeInDefaultAvg": true,
    "reportId": "661e44444d5e6f7a8b9c0d66",
    "abandonedSummary": null
  }
}
```

#### `GET /api/v1/interviews/:sessionId/scorecard`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": "661e44444d5e6f7a8b9c0d66",
    "reportType": "INTERVIEW_SCORECARD",
    "targetLevel": "Intern",
    "cvVersionNumber": 1,
    "rubricSnapshot": {
      "rubricVersion": 1,
      "appliedWeights": { "technical": 45, "structure": 30, "practical": 25 }
    },
    "totalScore": 76.5,
    "interviewScorecard": {
      "answeredTopicsCount": 5,
      "totalTopicsCount": 5,
      "completionRatio": 1.0,
      "isPartial": false,
      "includeInDefaultAvg": true,
      "axisAverages": { "technical": 3.8, "structure": 4.0, "practical": 3.6 },
      "topicEvaluations": [
        {
          "topicIndex": 0,
          "topicName": "Thiết kế xác thực JWT trong dự án E-Commerce",
          "topicTag": "Auth/Security",
          "topicScore": 82.0,
          "axes": {
            "technical": { "score": 4, "evidence": "Giải thích đúng cơ chế HttpOnly và lưu hash Refresh Token." },
            "structure": { "score": 4, "evidence": "Trình bày theo thứ tự luồng cấp phát → làm mới → thu hồi." },
            "practical": { "score": 4, "evidence": "Gắn trực tiếp vào middleware kiểm tra status trong dự án E-Commerce." }
          },
          "strengths": ["Hiểu rõ rủi ro XSS và cách phòng vệ bằng HttpOnly Cookie."],
          "improvements": ["Cần đề cập thêm cơ chế Refresh Token Rotation để phát hiện đánh cắp token."],
          "idealAnswerOutline": "1. Tách Access (15m, memory) & Refresh (7d, HttpOnly Cookie + hash DB). 2. Thu hồi tức thì qua DB check/blacklist..."
        }
      ],
      "overallFeedback": "Nền tảng Backend vững cho vị trí Intern, cần đào sâu thêm về đánh chỉ mục MongoDB..."
    },
    "createdAt": "2026-04-12T10:48:00.000Z"
  }
}
```

---

### 4.6. Phân hệ Dashboard Tiến độ Cá nhân (`Candidate Dashboard`)

| Method | Endpoint | Auth / Role | SRS | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/dashboard/overview` | Candidate | `FR-C11`, `CF-05`, `EC-QTA-08` | Tổng hợp toàn bộ biểu đồ tiến bộ & Top 5 chủ đề yếu nhất bằng Aggregation Pipeline |

#### `GET /api/v1/dashboard/overview?workspaceId=<optional>&includePartial=false`
- **Query Params:**
  - `workspaceId` (optional): Lọc biểu đồ CV theo 1 Workspace cụ thể (nếu bỏ trống sẽ nhóm theo từng Workspace).
  - `includePartial` (default `false`): Mặc định chỉ tính các phiên phỏng vấn có `includeInDefaultAvg: true` (`≥ 50%` chủ đề theo `CF-05`); bật `true` để xem kèm phiên kết thúc sớm.
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "summary": {
      "totalWorkspaces": 3,
      "totalCvAnalyzed": 5,
      "totalInterviewsCompleted": 4,
      "avgInterviewScore": 77.2
    },
    "cvProgression": [
      {
        "workspaceId": "661b11114d5e6f7a8b9c0d22",
        "workspaceTitle": "Backend Intern Node.js - VNG",
        "targetLevel": "Intern",
        "versions": [
          { "cvVersionId": "661c2222...", "versionNumber": 1, "totalScore": 74.0, "rubricVersion": 1, "createdAt": "2026-04-12T10:15:00.000Z" },
          { "cvVersionId": "661c5555...", "versionNumber": 2, "totalScore": 84.5, "rubricVersion": 1, "createdAt": "2026-04-13T09:00:00.000Z" }
        ]
      }
    ],
    "interviewProgression": [
      {
        "sessionId": "661f9999...",
        "workspaceTitle": "Backend Intern Node.js - VNG",
        "totalScore": 76.5,
        "completionRatio": 1.0,
        "isPartial": false,
        "createdAt": "2026-04-12T10:48:00.000Z"
      }
    ],
    "weakTopics": [
      {
        "topicTag": "Database",
        "avgScore": 58.4,
        "appearances": 3,
        "lastTestedAt": "2026-04-12T10:48:00.000Z"
      },
      {
        "topicTag": "System Thinking",
        "avgScore": 64.0,
        "appearances": 2,
        "lastTestedAt": "2026-04-11T15:20:00.000Z"
      }
    ]
  }
}
```

---

### 4.7. Phân hệ Quản trị Hệ thống & Giám sát AI (`Admin — Zero-PII`)

> **Ràng buộc bảo mật tuyệt đối (`NFR-03`, `US-A03`):**
> - Mọi route `/api/v1/admin/*` đi qua middleware `requireRole("admin")`; tài khoản `candidate` bị chặn bằng `403 FORBIDDEN_ROLE`.
> - Không có bất kỳ endpoint nào trả về `parsedData`, `jdText` của ứng viên hay `turns[]` hội thoại.

| Method | Endpoint | SRS | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/users` | `FR-A01` | Danh sách tài khoản (lọc theo email, status, role + lượng dùng Quota hôm nay) |
| `PATCH` | `/api/v1/admin/users/:userId/status` | `FR-A01`, `EC-QTA-07` | Khóa / mở khóa tài khoản (kèm `lockReason`), thu hồi toàn bộ Refresh Token |
| `PATCH` | `/api/v1/admin/users/:userId/quota` | `FR-A01`, `EC-QTA-06` | Ghi đè hạn mức riêng `customQuotaOverride` (hoặc truyền `null` để về mặc định) |
| `GET` | `/api/v1/admin/config` | `FR-A01`, `FR-A02` | Đọc `GLOBAL_CONFIG` (hạn mức mặc định + Rubric hiện hành) |
| `PUT` | `/api/v1/admin/config/quotas` | `FR-A01` | Cập nhật hạn mức mặc định toàn hệ thống |
| `PUT` | `/api/v1/admin/config/rubrics` | `FR-A02`, `CF-04` | Cập nhật trọng số Rubric 3 cấp độ (kiểm tra tổng = 100%, tự tăng `rubricVersion`) |
| `GET` | `/api/v1/admin/sample-jds` | `FR-A02` | Danh sách toàn bộ JD mẫu (bao gồm cả `isActive: false`) |
| `POST` | `/api/v1/admin/sample-jds` | `FR-A02` | Tạo mới 1 JD mẫu CNTT |
| `PATCH` | `/api/v1/admin/sample-jds/:sampleJdId` | `FR-A02` | Cập nhật hoặc bật/tắt `isActive` của JD mẫu |
| `DELETE` | `/api/v1/admin/sample-jds/:sampleJdId` | `FR-A02` | Xóa JD mẫu |
| `GET` | `/api/v1/admin/observability` | `FR-A03`, `NFR-03` | Thống kê Telemetry AI không PII theo `range=24h\|7d\|30d` |

#### `GET /api/v1/admin/users?search=&status=active&page=1&limit=20`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "661a2b3c4d5e6f7a8b9c0d1e",
        "fullName": "Nguyễn Văn An",
        "email": "an.nguyen@example.com",
        "role": "candidate",
        "status": "active",
        "lockReason": null,
        "customQuotaOverride": {
          "dailyCvQuota": null,
          "dailyInterviewQuota": null,
          "dailyParseQuota": null
        },
        "todayUsage": {
          "dateKey": "2026-04-12",
          "cvAnalyzeUsed": 2,
          "interviewUsed": 1,
          "pdfParseUsed": 3
        },
        "createdAt": "2026-04-01T08:00:00.000Z"
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
  }
}
```

#### `PATCH /api/v1/admin/users/:userId/status`
- **Request Body:** `{ "status": "locked", "lockReason": "Phát hiện hành vi gửi yêu cầu tự động bất thường." }`
- **Hành vi:** Không cho phép Admin tự khóa chính mình (`400 VALIDATION_ERROR`). Khi chuyển sang `"locked"`, chạy ngay `RefreshToken.deleteMany({ userId })`.
- **Response `200 OK`:** Trả bản ghi user đã cập nhật.

#### `PATCH /api/v1/admin/users/:userId/quota`
- **Request Body:** `{ "dailyCvQuota": 10, "dailyInterviewQuota": 5, "dailyParseQuota": null }` (giá trị `null` = dùng mặc định hệ thống; giá trị số nguyên `>= 0`).
- **Response `200 OK`:** Trả bản ghi user đã cập nhật.

#### `PUT /api/v1/admin/config/rubrics`
- **Request Body:**
```json
{
  "rubrics": {
    "Intern": {
      "cvWeights": { "C1": 25, "C2": 30, "C3": 10, "C4": 20, "C5": 15 },
      "interviewWeights": { "technical": 45, "structure": 30, "practical": 25 }
    },
    "Fresher": {
      "cvWeights": { "C1": 30, "C2": 30, "C3": 15, "C4": 15, "C5": 10 },
      "interviewWeights": { "technical": 45, "structure": 25, "practical": 30 }
    },
    "Junior": {
      "cvWeights": { "C1": 30, "C2": 35, "C3": 20, "C4": 5, "C5": 10 },
      "interviewWeights": { "technical": 40, "structure": 20, "practical": 40 }
    }
  }
}
```
- **Validation:** Mọi trọng số nguyên `≥ 0`, tổng 5 tiêu chí `C1..C5 === 100` và tổng 3 trục `technical + structure + practical === 100` ở cả 3 cấp độ.
- **Response `200 OK`:** Trả `GLOBAL_CONFIG` mới với `rubricVersion` đã tăng thêm 1.
- **Errors:** `400 INVALID_RUBRIC_WEIGHTS`.

#### `GET /api/v1/admin/observability?range=7d`
- **Query Params:** `range`: `"24h" | "7d" | "30d"` (mặc định `"7d"`).
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "range": "7d",
    "generatedAt": "2026-04-12T12:00:00.000Z",
    "overview": {
      "totalLlmCalls": 342,
      "successRate": 97.4,
      "totalPromptTokens": 412500,
      "totalCompletionTokens": 128900,
      "estimatedCostUsd": 0.48,
      "avgLatencyMs": 3120,
      "p95LatencyMs": 7450
    },
    "pdfExtractionBreakdown": {
      "text": 58,
      "vision": 19,
      "rejected": 6
    },
    "zodReliability": {
      "totalStructuredCalls": 280,
      "firstPassSuccessCount": 275,
      "firstPassSuccessRate": 98.2,
      "retriedAndSucceededCount": 4,
      "failedAfterRetryCount": 1
    },
    "errorBreakdown": [
      { "errorCode": "429_RATE_LIMIT", "count": 4 },
      { "errorCode": "504_TIMEOUT", "count": 2 },
      { "errorCode": "ZOD_VALIDATION_ERROR", "count": 1 }
    ],
    "securitySignals": {
      "promptInjectionFlaggedCount": 3
    },
    "dailyTrend": [
      { "date": "2026-04-11", "calls": 52, "tokens": 84200, "errors": 1 },
      { "date": "2026-04-12", "calls": 64, "tokens": 98100, "errors": 0 }
    ]
  }
}
```

---

## 5. Chiến lược Giả lập Dữ liệu (MSW) & Phát triển Song song (Tuần 1–2)

Để Thành viên B (Frontend) bắt đầu dựng giao diện ngay lập tức mà **không phải chờ Backend xong**, cả 2 thành viên chia sẻ chung cấu trúc trong monorepo:

```text
cv-interview-ai/
├── shared/
│   └── schemas/                # Nguồn chân lý Zod dùng chung (FE form validation + BE request/LLM validation)
│       ├── auth.schema.js
│       ├── workspace.schema.js
│       ├── cv.schema.js
│       ├── interview.schema.js
│       └── admin.schema.js
└── client/
    └── src/
        └── mocks/              # Bộ giả lập MSW bám sát 100% API_CONTRACT.md
            ├── browser.js      # setupWorker(...handlers) kích hoạt khi VITE_ENABLE_MSW=true
            ├── fixtures/       # Dữ liệu mẫu tiếng Việt/Anh thực tế (CV 1 cột, Canva Vision, v1 vs v2, Scorecard)
            └── handlers/
                ├── auth.handlers.js
                ├── workspace.handlers.js
                ├── cv.handlers.js
                ├── interview.handlers.js
                ├── dashboard.handlers.js
                └── admin.handlers.js
```

### Quy tắc Giả lập Kịch bản Biên trên MSW (Edge-Case Simulator)
Trong quá trình dựng UI, Thành viên B không chỉ mock Happy Path mà gắn thêm cơ chế kích hoạt kịch bản biên qua query/header giả lập hoặc từ khóa đầu vào:
1. Tải tệp có tên chứa `canva` → MSW trả `extractionMeta.method: "vision"` kèm delay 2s để test thanh trạng thái Vision AI (`EC-PDF-04`).
2. Tải tệp có tên chứa `locked` → MSW trả `422 PDF_ENCRYPTED` (`EC-PDF-03`).
3. Tải tệp có tên chứa `invoice` → MSW trả `422 NOT_A_VALID_CV` (`EC-PDF-07`).
4. Gửi câu trả lời phỏng vấn chứa từ `[MOCK_409_STALE]` → MSW trả `409 STALE_SESSION_STATE` để test đồng bộ đa tab (`EC-INT-04`).
5. Gửi câu trả lời chứa từ `[MOCK_502]` → MSW trả `502 AI_PROVIDER_ERROR` để kiểm chứng câu trả lời không bị xóa khỏi ô nhập (`EC-INT-06`).
6. Nhấn Phân tích CV khi bộ đếm mock đạt 5/5 → MSW trả `429 DAILY_QUOTA_EXCEEDED` để test đồng hồ đếm ngược `00:00 (GMT+7)` (`EC-QTA-01`).

---

## 6. Ma trận Đối chiếu Độ phủ Yêu cầu (Contract Traceability Matrix)

| Nhóm Endpoint | Số lượng API | Mã SRS được bao phủ |
| :--- | :---: | :--- |
| **Auth & Profile** (`/auth/*`, `/users/me`) | 7 | `FR-G02`, `FR-G03`, `FR-C02`, `EC-INT-08`, `EC-QTA-07` |
| **Reference** (`/sample-jds`, `/rubrics/active`) | 2 | `FR-C01`, `FR-A02` |
| **Job Workspaces** (`/workspaces/*`) | 6 | `FR-C01`, `FR-C02`, `CF-02`, `EC-INT-08`, `NFR-02` |
| **CV Pipeline & Compare** (`/cvs/*`) | 6 | `FR-C03`–`FR-C06`, `CF-01`, `CF-03`, `CF-04`, `EC-PDF-01..10`, `EC-QTA-01,02,04,08` |
| **Adaptive Interview** (`/interviews/*`) | 7 | `FR-C07`–`FR-C10`, `CF-05`, `CF-06`, `EC-INT-01..10`, `EC-QTA-03` |
| **Candidate Dashboard** (`/dashboard/overview`) | 1 | `FR-C11`, `CF-05`, `EC-QTA-08` |
| **Admin Governance & Observability** (`/admin/*`) | 11 | `FR-A01`–`FR-A03`, `CF-04`, `EC-QTA-06`, `EC-QTA-07`, `NFR-03` |
| **Tổng cộng** | **40 Endpoints** | **Phủ 100% MVP (`FR-G`, `FR-C`, `FR-A`, `CF-01..06`, `EC-*`)** |
