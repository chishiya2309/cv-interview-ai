# Kế hoạch triển khai: Dashboard Tiến độ Cá nhân & MongoDB Aggregation Pipeline (FR-C11)

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/candidate-dashboard-aggregation` (tách từ `feature/fe-cv-hitl-polish`)  
> **Phạm vi đã chốt:** Backend MongoDB Aggregation Pipeline (`GET /api/v1/dashboard/overview`) + Integration Test + Trang Dashboard Tiến độ (`/dashboard`) vẽ 3 nhóm biểu đồ bằng SVG thuần chuẩn `DESIGN.md` & gắn lên `Navbar`  
> **Tài liệu đối chiếu:** `docs/SPEC.md` (`FR-C11`, `CF-05`, `EC-QTA-08`), `docs/API_CONTRACT.md` (§4.6), `docs/DB_SCHEMA.md`, `DESIGN.md`

---

## 1. Thiết kế 3 MongoDB Aggregation Pipeline (`evaluation_reports`)

Tất cả truy vấn đều lọc cứng theo `userId: new mongoose.Types.ObjectId(userId)` ngay tại bước `$match` đầu tiên (tận dụng các Compound Index đã tạo sẵn trong `EvaluationReport.model.js` và chống rò rỉ dữ liệu chéo tài khoản):

1. **Pipeline 1 — Diễn biến điểm CV theo phiên bản (`cvProgression`):**
   - `$match`: `{ userId, reportType: 'CV_ANALYSIS', ...(workspaceId ? { workspaceId } : {}) }`
   - `$sort`: `{ cvVersionNumber: 1, createdAt: 1 }`
   - `$lookup`: ghép với `job_workspaces` để lấy `title` và `targetLevel`.
   - `$group`: gom theo `workspaceId`, đẩy danh sách `versions[]` gồm `{ cvVersionId, versionNumber, totalScore, rubricVersion, createdAt }`.
   - `$sort`: sắp xếp Workspace có cập nhật mới nhất lên trước.

2. **Pipeline 2 — Tiến độ điểm phỏng vấn theo thời gian (`interviewProgression`):**
   - `$match`: `{ userId, reportType: 'INTERVIEW_SCORECARD', ...(workspaceId ? { workspaceId } : {}), ...(includePartial ? {} : { 'interviewScorecard.includeInDefaultAvg': true }) }`
   - `$sort`: `{ createdAt: 1 }`
   - `$lookup`: ghép `job_workspaces` lấy `workspaceTitle`.
   - `$project`: trả `{ sessionId, workspaceId, workspaceTitle, totalScore, completionRatio, isPartial, includeInDefaultAvg, createdAt }`.

3. **Pipeline 3 — Top 5 chủ đề kỹ thuật thường bị trừ điểm (`weakTopics`):**
   - `$match`: `{ userId, reportType: 'INTERVIEW_SCORECARD', ...(workspaceId ? { workspaceId } : {}), ...(includePartial ? {} : { 'interviewScorecard.includeInDefaultAvg': true }) }`
   - `$unwind`: `'$interviewScorecard.topicEvaluations'`
   - `$group`: gom theo `_id: '$interviewScorecard.topicEvaluations.topicTag'`, tính:
     - `avgScore`: trung bình `topicScore` (làm tròn 1 chữ số thập phân)
     - `appearances`: số lần chủ đề này xuất hiện trong các buổi phỏng vấn
     - `lastTestedAt`: `$max: '$createdAt'`
   - `$sort`: `{ avgScore: 1, appearances: -1 }` (điểm thấp nhất lên đầu) → `$limit: 5`.

4. **Khối tổng quan (`summary`):**
   - `totalWorkspaces`, `totalCvAnalyzed`, `totalInterviewsCompleted`, `avgInterviewScore` (tính từ các phiên thỏa điều kiện `includePartial`).

---

## 2. Thiết kế giao diện Dashboard (`/dashboard`) bằng SVG thuần (`DESIGN.md`)

- **Thanh lọc trên cùng:**
  - Dropdown chọn **Tất cả vị trí** hoặc lọc riêng **1 Workspace** cụ thể (`workspaceId`).
  - Công tắc **`Tính cả phiên dừng sớm (< 50%)`** (`includePartial=true/false`, mặc định tắt theo `CF-05`).
- **4 thẻ KPI tổng quan:** Tổng vị trí ứng tuyển, Tổng CV đã chấm, Tổng phiên phỏng vấn hoàn tất, Điểm phỏng vấn trung bình.
- **Biểu đồ 1 — Diễn biến điểm CV qua các phiên bản (`v1, v2, ...`):**
  - Biểu đồ đường SVG sắc nét (trục Y `0–100`, trục X `v1, v2, ...`, đường nối màu Signal Emerald `#059669`), hỗ trợ chuyển nhanh giữa các Workspace nếu đang chọn "Tất cả vị trí", hover xem điểm & Rubric, click vào điểm mở thẳng `/cvs/:cvId/report`.
- **Biểu đồ 2 — Tiến độ điểm phỏng vấn theo thời gian:**
  - Biểu đồ đường SVG theo dòng thời gian, phân biệt trực quan phiên hoàn tất (chấm tròn đặc xanh lá) vs phiên kết thúc sớm (chấm viền vàng), click vào điểm mở thẳng `/interviews/:sessionId/scorecard`.
- **Biểu đồ 3 — Top 5 chủ đề kỹ thuật hay bị trừ điểm nhất:**
  - Biểu đồ thanh ngang sắp xếp từ yếu nhất đến khá hơn (mã màu rõ ràng: đỏ `< 50`, vàng `50–74`, xanh `≥ 75`), hiển thị tên chuẩn hóa (`topicTag`), điểm trung bình `/100`, số lần kiểm tra và ngày thi gần nhất.
- **Trạng thái rỗng thân thiện (Empty States):** Nếu ứng viên chưa có đủ dữ liệu CV hoặc phỏng vấn, hiển thị lời mời hành động rõ ràng kèm nút quay lại `Workspaces`.

---

## 3. Phân rã công việc

| Bước | Tệp cần tạo / sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `shared/schemas/dashboard.schema.js`, `shared/schemas/index.js` | `backend-specialist` | Khai báo Zod schema kiểm tra query `workspaceId` (ObjectId tùy chọn) & `includePartial` (`true`/`false`). |
| **2** | `server/src/modules/dashboard/{dashboard.service.js, dashboard.controller.js, dashboard.routes.js}`, `server/src/app.js` | `backend-specialist` | Cài đặt 3 MongoDB Aggregation Pipeline + gắn route `GET /api/v1/dashboard/overview` (chỉ role `candidate`). |
| **3** | `client/src/api/dashboard.api.js`, `client/src/pages/CandidateDashboardPage.jsx`, `client/src/App.jsx`, `client/src/components/Navbar.jsx` | `frontend-specialist` | Dựng trang `/dashboard` với 3 biểu đồ SVG thuần tương tác và thêm nút **`Tiến độ`** trên `Navbar`. |
| **4** | `server/src/tests/dashboard.integration.test.js` | `test-engineer` | Kiểm thử 3 Aggregation Pipeline: tiến bộ `v1 → v2`, lọc `includePartial`, xếp hạng Top 5 `weakTopics`, và cô lập dữ liệu giữa 2 ứng viên. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] `dashboard.integration.test.js` (3/3 PASS) + toàn bộ 9 test suites cũ đều **PASS 100%** (tổng 38/38 tests).
- [x] `oxlint` (0 warnings, 0 errors trên 42 files) và `vite build` **PASS** (1.63s).
- [ ] Kiểm thử trực tiếp trên `/dashboard`: xem biểu đồ điểm CV thật, điểm phỏng vấn và Top chủ đề yếu.
