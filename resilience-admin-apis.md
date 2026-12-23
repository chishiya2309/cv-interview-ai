# Kế hoạch triển khai: Chống quá tải (Resilience) & Thống kê Admin không PII (Tuần 2 — Ngày 14)

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/resilience-admin-observability` (tách từ `feature/adaptive-interview-engine`)  
> **Phạm vi đã chốt:** Rate Limiting theo tài khoản + Retry tăng dần (Exponential Backoff 3 lần: `1s → 2s → 4s` + jitter + `Retry-After`) + Trọn bộ 11 API Admin không PII (`API_CONTRACT.md` §4.7) + Trang Quản trị Admin (`/admin`) hiển thị trực tiếp số liệu token & lỗi  
> **Tài liệu đối chiếu:** `docs/SPEC.md` (`FR-A01..A03`, `NFR-03`, `NFR-04`, `EC-QTA-06..07`), `docs/API_CONTRACT.md` (§4.7), `docs/AI_ARCHITECTURE.md` (§3, §6), `DESIGN.md`

---

## 1. Đánh giá hiện trạng & Các lỗ hổng cần xử lý

1. **Giới hạn tốc độ theo tài khoản (`server/src/middlewares/rateLimit.middleware.js` + `app.js`):**
   - **Vấn đề hiện tại:** `generalRateLimiter` đang gắn ở `/api/v1` **trước** bước xác thực `requireAuth`, nên lúc chạy middleware này `req.user` luôn là `undefined` → hệ thống đang tự rơi về giới hạn theo **địa chỉ IP**. Nếu nhiều sinh viên cùng dùng chung Wi-Fi trường/phòng lab, một người spam sẽ khiến cả phòng bị chặn `429`.
   - **Cách khắc phục:** Viết hàm `resolveAccountRateLimitKey(req)` tự kiểm tra và xác thực chữ ký JWT từ header `Authorization: Bearer <token>` để tách khóa theo đúng tài khoản (`user:<userId>`), chỉ dùng `ip:<req.ip>` cho các route công khai chưa đăng nhập. Đồng thời trả chuẩn header `Retry-After` + `RateLimit-*` và tách factory (`createGeneralRateLimiter`, `createAiRateLimiter`) để viết test chứng minh User A bị chặn `429` nhưng User B cùng IP vẫn gọi API `200 OK` bình thường.

2. **Cơ chế Retry có độ trễ tăng dần (Exponential Backoff + Jitter + `Retry-After`) trong `server/src/ai/gateway/llm.gateway.js`:**
   - **Vấn đề hiện tại:** Mới retry tối đa 2 lần (`1s → 3s`), chưa có độ trễ ngẫu nhiên (jitter) để chống dồn tải đồng loạt, chưa đọc header `Retry-After` khi nhà cung cấp LLM trả lỗi `429`, và mã lỗi ghi log chưa chuẩn hóa theo bảng thống kê Admin.
   - **Cách khắc phục:**
     - Nâng cấp lên **3 lần retry** với độ trễ tăng dần theo hàm mũ: `1s → 2s → 4s`, cộng thêm độ trễ ngẫu nhiên (**jitter** `0–250ms`) để tránh nhiều request gửi lại cùng một tích tắc.
     - Đọc header `Retry-After` (nếu nhà cung cấp LLM gửi kèm trong lỗi `429`) trong `openaiCompatible.adapter.js` và `gemini.adapter.js`, giới hạn trần an toàn tối đa `10 giây` để không treo kết nối.
     - Chuẩn hóa mã lỗi lưu vào `ai_telemetry_logs`: `429_RATE_LIMIT`, `500_PROVIDER_ERROR`, `504_TIMEOUT`, `ZOD_VALIDATION_ERROR`, `AI_PROVIDER_ERROR`.
     - Cho phép truyền `sleepFn` giả lập khi chạy unit test để kiểm thử chính xác thời gian chờ mà không cần chờ thật 7 giây.

3. **API Quản trị & Thống kê lỗi/Token cho Admin không lộ PII (`server/src/modules/admin/` + `client/src/pages/`):**
   - **Vấn đề hiện tại:** `admin.routes.js` mới có 2 route cơ bản (`/health` và khóa tài khoản), còn giao diện `/admin` (`AdminPlaceholderPage.jsx`) mới là trang giữ chỗ.
   - **Cách khắc phục:** Xây dựng đủ **11 API quản trị** theo `API_CONTRACT.md` §4.7 có khóa cứng `requireRole('admin')` và đảm bảo nguyên tắc **Zero-PII** (tuyệt đối không truy vấn hay trả về nội dung CV `parsedData`, mô tả công việc `jdText` của ứng viên, hay lịch sử hội thoại phỏng vấn `turns[]`). Thay `AdminPlaceholderPage.jsx` bằng **Trang Quản trị Admin Dashboard (`/admin`)** trực quan theo chuẩn `DESIGN.md`.

---

## 2. Thiết kế chi tiết 3 trụ cột

### 2.1. Rate Limiting theo tài khoản
- **Quy tắc sinh khóa:**
  - Có `req.user.id` → `user:<userId>`
  - Chưa qua `requireAuth` nhưng có header `Authorization: Bearer <jwt>` hợp lệ → giải mã & xác thực chữ ký lấy `user:<sub/userId>`
  - Request công khai chưa đăng nhập → `ip:<req.ip>`
- **3 tầng hạn mức:**
  - `generalRateLimiter`: `60 request / 60 giây` cho các API CRUD thông thường (`429 RATE_LIMIT_EXCEEDED`).
  - `aiRateLimiter`: `10 request / 60 giây` cho các API gọi AI (bóc tách CV, chấm CV, khởi tạo/trả lời/chốt phỏng vấn).
  - `loginRateLimiter`: `5 lần sai / 15 phút` theo cặp `(IP, email)` chống dò mật khẩu (`429 LOGIN_RATE_LIMITED`).

### 2.2. Chính sách Exponential Backoff cho LLM
- **Lỗi được phép thử lại:** HTTP `429`, `500`, `502`, `503`, `504` hoặc lỗi thông báo `rate limit` / `overloaded`. Các lỗi không nên thử lại (`400`, `401`, `403`, `AI_TIMEOUT`) sẽ báo lỗi ngay lập tức.
- **Công thức tính thời gian chờ:**
  - Nếu nhà cung cấp trả về `Retry-After` hợp lệ (> 0): chờ `min(retryAfterMs, 10_000)` ms.
  - Ngược lại: `1000 × 2^lần_thử + ngẫu_nhiên(0..250)` ms:
    - Lần thử lại 1: `1.000 – 1.250 ms`
    - Lần thử lại 2: `2.000 – 2.250 ms`
    - Lần thử lại 3: `4.000 – 4.250 ms`
- **Ghi nhận Telemetry (Zero-PII):** Lưu đầy đủ `retryCount`, `status`, `errorCode`, `promptTokens`, `completionTokens`, `estimatedCostUsd`, `latencyMs`, `zodFirstPassSuccess`, `pdfExtractionOutcome`, `injectionSuspected`.

### 2.3. Bộ 11 API Quản trị Admin (Zero-PII — `API_CONTRACT.md` §4.7)
- `GET /api/v1/admin/observability?range=24h|7d|30d` — Dùng MongoDB Aggregation trên `ai_telemetry_logs` trả về:
  - `overview`: tổng số lượt gọi LLM, tỷ lệ thành công (%), tổng Prompt Token, tổng Completion Token, chi phí ước tính (USD), độ trễ trung bình & độ trễ P95 (ms).
  - `byTaskType`: phân tách chi tiết theo từng tác vụ (`PDF_PARSE`, `CV_ANALYZE`, `INTERVIEW_INIT`, `INTERVIEW_TURN`, `INTERVIEW_SCORE`).
  - `pdfExtractionBreakdown`: tỷ lệ trích xuất chữ (`text`), chuyển sang Vision (`vision`) và từ chối (`rejected`).
  - `zodReliability`: tỷ lệ AI trả đúng JSON ngay lần đầu (`firstPassSuccessRate`), số lần sửa được qua Repair Loop và số lần thất bại.
  - `errorBreakdown`: danh sách mã lỗi (`429_RATE_LIMIT`, `500_PROVIDER_ERROR`, `504_TIMEOUT`, `ZOD_VALIDATION_ERROR`…) sắp xếp giảm dần theo số lần xảy ra.
  - `securitySignals`: số lần phát hiện dấu hiệu Prompt Injection (`promptInjectionFlaggedCount`).
  - `dailyTrend`: biểu đồ xu hướng theo từng ngày (múi giờ Việt Nam GMT+7): số lượt gọi, số lỗi, tổng token, chi phí.
- `GET /api/v1/admin/users?search=&status=&role=&page=1&limit=20` — Danh sách tài khoản có phân trang + lượng dùng Quota hôm nay (không lộ dữ liệu CV/phỏng vấn).
- `PATCH /api/v1/admin/users/:userId/status` — Khóa / mở khóa tài khoản + thu hồi ngay toàn bộ `RefreshToken`.
- `PATCH /api/v1/admin/users/:userId/quota` — Ghi đè hạn mức riêng (`customQuotaOverride`, truyền `null` để quay về mặc định).
- `GET /api/v1/admin/config`, `PUT /api/v1/admin/config/quotas`, `PUT /api/v1/admin/config/rubrics` — Đọc/sửa hạn mức mặc định & bảng trọng số Rubric 3 cấp độ (bắt buộc tổng trọng số = `100%` ở cả 3 cấp độ, tự tăng `rubricVersion`).
- `GET/POST/PATCH/DELETE /api/v1/admin/sample-jds` — Quản lý bộ JD mẫu CNTT.

---

## 3. Phân rã công việc theo từng giai đoạn

### Giai đoạn 1: Schema dùng chung (`backend-specialist`)
| Hạng mục | Tệp cần tạo/sửa | Nội dung |
| :--- | :--- | :--- |
| 1.1 | `shared/schemas/admin.schema.js` | Khai báo Zod schema kiểm tra đầu vào cho bộ lọc thống kê, lọc danh sách người dùng, khóa tài khoản, ghi đè quota, sửa cấu hình quota/Rubric (kiểm tra tổng = 100%) và CRUD JD mẫu. |
| 1.2 | `shared/schemas/index.js` | Export thêm `admin.schema.js`. |

### Giai đoạn 2: Chống quá tải Backend — Rate Limit & Exponential Backoff (`backend-specialist`)
| Hạng mục | Tệp cần tạo/sửa | Nội dung |
| :--- | :--- | :--- |
| 2.1 | `server/src/middlewares/rateLimit.middleware.js` | Nâng cấp `resolveAccountRateLimitKey(req)` xác thực JWT lấy `user:<id>` ngay cả khi chạy trước `requireAuth`; bổ sung factory `createGeneralRateLimiter` & `createAiRateLimiter` và header `Retry-After`. |
| 2.2 | `server/src/ai/gateway/openaiCompatible.adapter.js`, `server/src/ai/gateway/gemini.adapter.js` | Đọc và chuẩn hóa header `Retry-After` từ phản hồi `429` thành `err.retryAfterMs`. |
| 2.3 | `server/src/ai/gateway/llm.gateway.js`, `server/src/ai/gateway/mock.adapter.js` | Nâng cấp retry lên 3 lần (`1s → 2s → 4s` + jitter `0–250ms` + ưu tiên `Retry-After`), chuẩn hóa mã lỗi telemetry, bổ sung trigger giả lập lỗi `429`/`500` cho test tự động. |

### Giai đoạn 3: Module Quản trị Admin không PII (`backend-specialist`)
| Hạng mục | Tệp cần tạo/sửa | Nội dung |
| :--- | :--- | :--- |
| 3.1 | `server/src/modules/admin/admin.service.js` | Cài đặt toàn bộ logic nghiệp vụ cho 11 API Admin (Aggregation thống kê AI, danh sách user + quota hôm nay, khóa user, ghi đè quota, cấu hình Rubric/Quota, CRUD JD mẫu). |
| 3.2 | `server/src/modules/admin/admin.controller.js` | Tầng controller nhận request, kiểm tra Zod và trả JSON chuẩn `{ success, data }`. |
| 3.3 | `server/src/modules/admin/admin.routes.js` | Gắn toàn bộ 11 endpoint sau chuỗi bảo vệ `requireAuth` → `requireActiveAccount` → `requireRole('admin')`. |

### Giai đoạn 4: Giao diện Quản trị Admin (`/admin`) (`frontend-specialist`)
| Hạng mục | Tệp cần tạo/sửa | Nội dung |
| :--- | :--- | :--- |
| 4.1 | `client/src/api/admin.api.js` | Các hàm gọi API cho toàn bộ phân hệ Admin. |
| 4.2 | `client/src/pages/AdminDashboardPage.jsx` | Thay thế trang giữ chỗ cũ bằng giao diện Admin 3 tab chuẩn `DESIGN.md`: **1) Giám sát AI (Zero-PII)** (chọn mốc `24h / 7 ngày / 30 ngày`, thẻ KPI tổng lượt gọi, tỷ lệ thành công, tổng token vào/ra, chi phí ước tính, độ trễ TB/P95, bảng phân loại mã lỗi, phân tích theo tác vụ, tỷ lệ đúng chuẩn Zod, biểu đồ cột theo ngày, cảnh báo Prompt Injection); **2) Người dùng & Quota** (tìm kiếm, khóa/mở khóa, chỉnh quota riêng); **3) Cấu hình Rubric & JD mẫu** (xem/sửa hạn mức & trọng số 3 cấp độ có kiểm tra trực tiếp tổng = 100%). |
| 4.3 | `client/src/App.jsx` | Trỏ route `/admin` sang `AdminDashboardPage`. |

### Giai đoạn 5: Kiểm thử tự động (`test-engineer`)
| Hạng mục | Tệp cần tạo/sửa | Nội dung |
| :--- | :--- | :--- |
| 5.1 | `server/src/tests/resilience.unit.test.js` | Unit test kiểm tra hàm tính độ trễ `1s → 2s → 4s` + jitter + `Retry-After`, chuẩn hóa mã lỗi, và kịch bản `generateStructuredOutput` tự retry khi gặp `429`/`500` rồi thành công và ghi đúng `retryCount`. |
| 5.2 | `server/src/tests/admin-resilience.integration.test.js` | Integration test kiểm tra: cô lập Rate Limit theo tài khoản (User A bị `429` nhưng User B cùng IP vẫn `200`); tài khoản `candidate` bị chặn `403 FORBIDDEN_ROLE` trên `/api/v1/admin/*`; API `/observability?range=7d` trả chính xác thống kê token/lỗi/độ trễ và **không chứa PII**; cập nhật Quota riêng & kiểm tra lỗi khi tổng trọng số Rubric ≠ 100%. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] **Unit & Integration Tests:** `resilience.unit.test.js` + `admin-resilience.integration.test.js` + toàn bộ 23 test hiện có đều PASS (31/31 tests trên 8 suites).
- [x] **Kiểm tra tĩnh & Build Frontend:** `oxlint` (0 lỗi, 0 cảnh báo) + `vite build` thành công.
- [x] **Kiểm tra bảo mật & Zero-PII:** Xác nhận không có API Admin nào rò rỉ nội dung CV, JD cá nhân hay lịch sử phỏng vấn; chạy `security_scan.py` báo 0 dangerous patterns.
- [ ] **Kiểm thử trực tiếp trên trình duyệt:** Đăng nhập tài khoản Admin (`admin@cv-interview.local`) → mở `/admin` → xem số liệu token, chi phí & lỗi thực tế từ các lần bạn vừa test với `claude-haiku-4-5`!
