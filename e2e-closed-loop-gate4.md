# Kế hoạch Kiểm chứng Khép kín Toàn luồng Cục bộ (Verification Gate 4)

> **Mục tiêu:** Quét lại và chứng minh bằng bằng chứng thực thi rằng toàn bộ luồng nghiệp vụ lõi từ **Đăng ký → Tạo Job Workspace → Tải CV → Xác nhận/Hiệu chỉnh dữ liệu (HITL) → Phân tích CV–JD → Phỏng vấn thích ứng → Xem Bảng điểm (Scorecard 3 trục) → Dashboard cá nhân & Giám sát Admin Zero-PII** hoạt động khép kín, không lỗi ngầm, an toàn bảo mật và đạt chuẩn UX trên môi trường cục bộ.
>
> **Nhánh dự kiến khi thực thi (`/create`):** `test/e2e-closed-loop-gate4` (tạo từ `feature/mongodb-compass-aggregations` hoặc nhánh hiện tại sau khi đồng bộ).

---

## 1. Kết quả Quét Nền (Live Baseline Audit — đã thực thi)

Trước khi lập kế hoạch kiểm chứng chuyên sâu, toàn bộ hệ thống đã được quét tự động để xác định trạng thái nền hiện tại:

| Hạng mục kiểm tra | Công cụ / Lệnh | Kết quả | Ghi chú |
|---|---|---|---|
| **Backend Test Suite** | `Vitest + Supertest + MongoMemoryServer` | **PASS 40/40** (11 suites, 55.04s) | Bao phủ Auth, CV Ingestion/PII, Interview FSM, Resilience, Dashboard Aggregations, Privacy Erasure, Gate 2 & Gate 3 |
| **Frontend Static Analysis** | `oxlint` (46 tệp) | **PASS** (0 cảnh báo, 0 lỗi) | Không còn lỗi React hooks / dead code / Web Speech leak |
| **Frontend Production Build** | `vite build` | **PASS** (3.16s) | Bundle sạch, không lỗi import hoặc syntax |
| **Quét lỗ hổng bảo mật** | `security_scan.py` (139 tệp) | **0 mẫu mã nguy hiểm** | Các cảnh báo chỉ là false-positive dự kiến ở `.env` (đã gitignore) và dữ liệu giả trong `*.test.js` / `seedCompassDemo.js`; có 1 khuyến nghị mức trung bình về header bảo mật `helmet` |

### Khoảng trống còn lại cần lấp đầy ở Gate 4
1. **Chưa có 1 bài test tự động duy nhất nối liền toàn chuỗi 11 bước** từ `POST /auth/register` đến `GET /scorecard` → `GET /dashboard/overview` → `GET /admin/observability` trên cùng một user thực tế (các suite hiện tại đang kiểm chứng từng phân hệ riêng lẻ).
2. **Chưa có bằng chứng chạy thực tế khép kín trên trình duyệt (`http://localhost:5173`)** đi qua UI thật với MongoDB Atlas và mô hình AI thật (`claude-haiku-4-5`), kèm ảnh chụp từng màn hình và kiểm tra Console / Network 0 lỗi.

---

## 2. Phương án Kiểm chứng 2 Tầng (Theo lựa chọn đã thống nhất)

### Tầng 1 — Bài test Tự động E2E Khép kín Toàn chuỗi (Backend Integration)
- **Tệp tạo mới:** `server/src/tests/closed-loop-e2e.integration.test.js`
- **Môi trường:** `Vitest + Supertest + MongoMemoryServer` (tách biệt hoàn toàn, chạy lặp lại được trên CI và máy cá nhân; stub `llmGateway` có kiểm chứng Zod để chạy nhanh, tất định, không tốn quota LLM).
- **Kịch bản 11 bước nối tiếp trên cùng 1 ứng viên (`gate4.e2e@example.com`):**
  1. `POST /api/v1/auth/register` → nhận `accessToken` + cookie refresh; xác nhận `quota` mặc định (`5 CV`, `3 Interview`).
  2. `POST /api/v1/workspaces` → tạo Job Workspace (`Backend Intern — Node.js / MongoDB`, level `Intern`).
  3. `POST /api/v1/workspaces/:id/cvs/parse` → gửi nội dung CV có chứa PII (email, SĐT, địa chỉ) + từ khóa prompt injection nhẹ → xác nhận `status: "parsed_draft"`, PII bị che mờ trước khi gọi LLM, lưu trữ bản nháp hợp lệ.
  4. `PATCH /api/v1/cvs/:id/draft` → mô phỏng bước **Human-in-the-loop (HITL)** chỉnh sửa kỹ năng/dự án và lưu nháp thành công.
  5. `POST /api/v1/cvs/:id/analyze` → xác nhận dữ liệu và chạy chấm điểm BARS 0–5 theo Rubric → nhận `overallScore` tất định (backend tính toán), `matchedSkills`, `missingSkills`, `rewriteSuggestions`, `version: 1`, `jdLocked: true`, quota CV giảm từ `5 → 4`.
  6. `POST /api/v1/interviews` → khởi tạo phiên phỏng vấn từ CV v1 → xác nhận trạng thái `in_progress`, 5 chủ đề kỹ thuật đã chuẩn hóa, câu hỏi mở đầu đầu tiên, quota PV giảm từ `3 → 2`.
  7. `POST /api/v1/interviews/:id/turns` (với `Idempotency-Key` + test gửi lại cùng key trả đúng phản hồi cũ không nhân đôi lượt):
     - Lượt 1: Yêu cầu gợi ý (`action: "hint"`) → xác nhận `hintCount` tăng lên `1` và không vượt giới hạn cứng.
     - Lượt 2 & Lượt 3: Trả lời kỹ thuật qua 2 chủ đề → xác nhận **Rolling Summary** tự động kích hoạt sau mỗi 2 lượt và khóa `processing` giải phóng sạch.
  8. `POST /api/v1/interviews/:id/end` → kết thúc phiên (hoặc kết thúc sớm `terminated_early` khi đã có dữ liệu trả lời) → kích hoạt chấm điểm Scorecard 3 trục.
  9. `GET /api/v1/interviews/:id/scorecard` → xác nhận điểm 3 trục (`technicalAccuracy`, `depthAndClarity`, `roleReadiness`), điểm tổng tất định, nhận xét từng chủ đề và dàn ý câu trả lời tối ưu.
  10. `GET /api/v1/dashboard/overview` → xác nhận cả 3 MongoDB Aggregation Pipelines (`cvProgression`, `interviewProgression`, `weakTopics`) đều có dữ liệu khớp 100% với hành trình vừa chạy.
  11. `GET /api/v1/admin/observability` (bằng tài khoản Admin) → xác nhận có ghi nhận telemetry lượt gọi AI, **tuyệt đối Zero-PII** (không rò rỉ email, SĐT, nội dung CV hay transcript hội thoại).

### Tầng 2 — Kiểm duyệt Trực tiếp trên Trình duyệt Thật (`http://localhost:5173`)
- **Điều kiện chạy:** Backend (`http://localhost:5000`) kết nối MongoDB Atlas + LLM thật (`claude-haiku-4-5`) và Frontend (`http://localhost:5173`) hoạt động đồng thời.
- **Chính sách tài khoản test (theo yêu cầu người dùng):**
  - Đăng ký mới 1 tài khoản chuyên dụng dạng `gate4.demo.<timestamp>@example.com` (mật khẩu chuẩn đủ mạnh).
  - **GIỮ NGUYÊN tài khoản và toàn bộ dữ liệu trên MongoDB Atlas** sau khi hoàn tất để người dùng có thể tự đăng nhập xem lại Báo cáo CV, Scorecard 3 trục và Dashboard cá nhân.
  - Bàn giao lại đầy đủ thông tin đăng nhập (email / mật khẩu) trong báo cáo cuối cùng.
- **Lộ trình 8 điểm kiểm tra UI + Chụp ảnh bằng chứng:**
  1. **Đăng ký (`/register`):** Tạo tài khoản mới, kiểm tra tự động điều hướng vào `/workspaces`, thanh header hiển thị quota `CV: 5/5`, `PV: 3/3`.
  2. **Tạo Job Workspace (`/workspaces`):** Tạo 1 workspace từ mẫu JD (hoặc nhập JD thực tế) → vào chi tiết workspace.
  3. **Tải / Nhập CV (`/workspaces/:id`):** Tải tệp PDF hợp lệ hoặc dán văn bản CV mẫu (chứa SĐT/email giả lập để kiểm tra lớp bảo vệ PII) → xác nhận hiển thị Bit mascot overlay trong lúc chờ bóc tách.
  4. **Xác nhận dữ liệu HITL (`/cvs/:id/draft`):** Kiểm tra 5 khối dữ liệu đã bóc tách, thực hiện 1 chỉnh sửa nhỏ (ví dụ thêm 1 kỹ năng), thử bật chế độ **JSON nhanh** kiểm tra không lỗi schema, bấm **Lưu nháp** rồi bấm **Xác nhận & Phân tích**.
  5. **Báo cáo Phân tích CV–JD (`/cvs/:id/report`):** Kiểm tra điểm tổng `/100`, 5 tiêu chí BARS 0–5, bản đồ kỹ năng khớp/thiếu, thẻ gợi ý viết lại XYZ/STAR (thử điền placeholder `[X%]`), kiểm tra quota giảm còn `CV: 4/5`.
  6. **Phòng Phỏng vấn Giả lập (`/interviews/:id`):** Bấm **Luyện phỏng vấn từ CV này**, kiểm tra câu hỏi mở đầu, gửi ít nhất 2 lượt trả lời (kèm kiểm tra nút Gợi ý, trạng thái `BitThinkingBubble`, tải lại trang `F5` kiểm tra **Resume Session** không mất dữ liệu), sau đó bấm **Kết thúc phỏng vấn**.
  7. **Bảng điểm Scorecard 3 trục (`/interviews/:id/scorecard`):** Kiểm tra biểu đồ Radar 3 trục SVG, điểm tổng, danh sách chủ đề, nút Mở rộng/Thu gọn dàn ý trả lời tối ưu, nút sao chép dàn ý.
  8. **Dashboard Cá nhân (`/dashboard`):** Kiểm tra cả 3 biểu đồ tiến độ (Diễn biến điểm CV, Tiến độ phỏng vấn, Top chủ đề yếu) hiển thị dữ liệu thật vừa tạo, kiểm tra **Console trình duyệt = 0 lỗi nghiêm trọng**, **Network = 0 lỗi 5xx**.

---

## 3. Tiêu chí Đánh giá UX, Kiến trúc & Bảo mật (Kiểm tra chéo trong quá trình chạy)

| Trục kiểm tra | Tiêu chí đạt chuẩn |
|---|---|
| **Thiết kế & Khả năng truy cập (`DESIGN.md` + `web-design-guidelines`)** | Nền `#FAFAFA`/`#FFFFFF`, chữ `#09090B`/`#52525B`, điểm nhấn Signal Emerald `#059669`, bo góc sắc `2px`, không dùng màu tím/indigo, không tràn chữ trên viewport desktop `1280×800`, tất cả nút bấm có trạng thái loading/disabled chống bấm đúp |
| **Khả năng chịu lỗi & Trạng thái UI (`frontend-architecture`)** | Không có màn hình trắng (`ErrorBoundary`), có `PageSkeleton` khi tải, không rò rỉ bộ nhớ Web Speech API khi rời phòng phỏng vấn, tự khôi phục bản nháp/phiên khi F5 |
| **An toàn & Quyền riêng tư (`vulnerability-scanner`)** | PII bị che mờ trước khi gửi LLM, không có lỗi 401/403 ngoài ý muốn khi refresh token, Admin chỉ thấy dữ liệu Zero-PII, kiểm tra xem có cần bổ sung header bảo mật (`helmet` hoặc tương đương) nếu phát hiện rủi ro thực tế |

---

## 4. Phân rã Tác vụ & Thứ tự Thực thi (Khi chạy `/create`)

| Bước | Nội dung | Tệp / Phạm vi ảnh hưởng | Tiêu chí hoàn thành |
|---|---|---|---|
| **1** | Tạo nhánh `test/e2e-closed-loop-gate4` và viết bài test tự động khép kín 11 bước | `server/src/tests/closed-loop-e2e.integration.test.js` | Test mới PASS 100%, không sửa đổi logic nghiệp vụ nếu không phát hiện bug |
| **2** | Chạy toàn bộ 12 bộ test Backend + `oxlint` + `vite build` | `server/`, `client/` | 12/12 suites PASS (dự kiến ≥ 41/41 tests), `oxlint` 0 lỗi/0 cảnh báo, `vite build` PASS |
| **3** | Đảm bảo server cục bộ (`5000`) & client (`5173`) sẵn sàng, ủy quyền `browser` subagent đi hết 8 bước E2E trên UI thật | Trình duyệt thật tại `http://localhost:5173` + MongoDB Atlas | Đi trọn 8 bước từ Đăng ký → Scorecard → Dashboard, 0 lỗi Console/5xx, giữ lại tài khoản test |
| **4** | (Nếu phát hiện lỗi thực tế ở Bước 1–3) Sửa triệt để nguyên nhân gốc và chạy lại bước bị lỗi để xác minh | Chỉ sửa các tệp có bug thực sự | Toàn bộ lỗi phát hiện được xác minh đã khắc phục 100% |
| **5** | Tổng hợp **Báo cáo Kết quả Gate 4** (tỉ lệ pass, danh sách màn hình đã kiểm chứng, thông tin tài khoản test giữ lại trên Atlas, đề xuất bước tiếp theo) | Trả lời trực tiếp cho người dùng | Người dùng có thể đăng nhập ngay tài khoản test để tự nghiệm thu |

---

## 5. Danh sách Kiểm tra Cuối cùng (Phase X Checklist)

- [ ] `server/src/tests/closed-loop-e2e.integration.test.js` chạy PASS 100% toàn chuỗi 11 bước.
- [ ] Toàn bộ 12 suites Backend Vitest PASS 100% (dùng `$env:TEMP` trong workspace để tránh đầy ổ `C:`).
- [ ] `oxlint` đạt 0 warnings, 0 errors; `vite build` thành công.
- [ ] Luồng UI thật trên `http://localhost:5173` hoàn thành khép kín 8 bước: Đăng ký → Workspace → Tải CV → HITL Draft → Báo cáo CV–JD → Phỏng vấn → Scorecard 3 trục → Dashboard.
- [ ] Đối chiếu kết quả trình duyệt khớp 100% với nhật ký xác thực host, 0 lỗi Console/5xx.
- [ ] Tài khoản test được **giữ nguyên trên MongoDB Atlas** và cung cấp rõ email/mật khẩu để người dùng tự kiểm tra lại.
