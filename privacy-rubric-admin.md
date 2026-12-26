# Kế hoạch triển khai: Xóa vĩnh viễn Dữ liệu Riêng tư & Quản trị Rubric / JD Mẫu cho Admin

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/privacy-erasure-rubric-admin` (tách từ `feature/candidate-dashboard-aggregation`)  
> **Phạm vi đã chốt:**
> 1. Xóa vĩnh viễn dữ liệu riêng tư ở đủ 3 tầng (MongoDB Transaction + ẩn danh hóa `ai_telemetry_logs` + dọn tệp lưu trữ an toàn + xóa sạch `localStorage` trình duyệt), hỗ trợ cả 2 mức: **Xóa sạch dữ liệu riêng tư (giữ tài khoản)** và **Xóa vĩnh viễn tài khoản**.
> 2. Nâng cấp giao diện Quản trị Rubric trên `/admin` (tên tiêu chí rõ ràng, báo thiếu/thừa %, khóa nút Lưu khi lệch tổng, nút Khôi phục mặc định, Bộ mô phỏng điểm trực tiếp theo trọng số mới) + thêm tab **Quản lý JD mẫu CNTT**.

---

## 1. Xử lý các tình huống thực tế & Edge Cases

### 1.1. Quyền riêng tư & Xóa dữ liệu 3 tầng (`FR-C02`, `EC-INT-08`, `NFR-03`)
| Tình huống thực tế | Giải pháp thiết kế |
| :--- | :--- |
| **Người dùng muốn dọn sạch CV/Phỏng vấn nhưng vẫn giữ tài khoản** | Bổ sung `GET /api/v1/users/me/data-summary` (hiển thị chính xác số Workspace, CV, Phiên phỏng vấn, Báo cáo, và xác nhận `0 tệp PDF gốc lưu trên ổ đĩa — xử lý RAM-only`) + `DELETE /api/v1/users/me/privacy-data?force=false` (yêu cầu xác nhận mật khẩu, xóa sạch toàn bộ 4 collection nghiệp vụ, giữ nguyên tài khoản đăng nhập). |
| **Vết `userId` còn sót trong `ai_telemetry_logs` khi xóa tài khoản** | Trong `deleteCurrentUserAccount`, chạy thêm `AiTelemetryLog.updateMany({ userId }, { $set: { userId: null } })` — vừa cắt đứt 100% liên kết cá nhân (Right to be Forgotten), vừa giữ nguyên độ chính xác số liệu token/lỗi của Admin. |
| **Tệp gốc hoặc thư mục tạm trên ổ đĩa (`server/uploads`)** | Xây dựng `server/src/utils/storageCleanup.service.js`: kiểm tra và xóa an toàn mọi tệp liên quan đến `userId` / `cvId` (dùng `fs.rm(..., { recursive: true, force: true })` chống Path Traversal bằng `path.resolve` + tiền tố thư mục gốc, không bao giờ ném lỗi nếu tệp không tồn tại do kiến trúc RAM-only). |
| **Sinh viên dùng máy tính công cộng / phòng lab** | Viết helper `clearAllClientCvDrafts()` dọn sạch toàn bộ khóa `cv_draft_*` trong `localStorage` ngay khi xóa dữ liệu riêng tư hoặc xóa tài khoản — không để sót văn bản CV trên trình duyệt. |
| **Đang có phiên phỏng vấn dở dang (`EC-INT-08`)** | Cả `DELETE /users/me/privacy-data` và `DELETE /users/me` đều trả `409 ACTIVE_INTERVIEW_EXISTS` nếu `force !== true`; chỉ xóa dây chuyền khi người dùng xác nhận tường minh (`force=true`). |
| **Tài khoản Admin bấm nhầm tự xóa** | Chặn cứng `user.role === 'admin'` không thể tự xóa tài khoản quản trị (`400 VALIDATION_ERROR`). |

### 1.2. Quản trị Trọng số Rubric & JD Mẫu trên `/admin` (`FR-A02`, `CF-04`)
| Tình huống thực tế | Giải pháp thiết kế |
| :--- | :--- |
| **Admin không nhớ C1..C5 là gì & dễ cộng nhầm tổng ≠ 100%** | Hiển thị tên tiếng Việt đầy đủ của từng tiêu chí (`C1: Độ khớp công nghệ`, `C2: Chiều sâu dự án`, `C3: Định lượng XYZ`, `C4: Học thuật & Tự học`, `C5: Cấu trúc ATS`); hiển thị huy hiệu **thiếu/thừa bao nhiêu %** trực tiếp (vd: `Thiếu 5%` / `Thừa 10%`), và **khóa nút Lưu** cho tới khi cả 6 tổng (3 cấp độ × CV & Phỏng vấn) đều bằng đúng `100%`. |
| **Muốn thử tác động của trọng số mới trước khi áp dụng thật** | Tích hợp **Bộ mô phỏng điểm trực tiếp (Live Score Preview)** ngay trong tab Rubric: với 1 hồ sơ mẫu chuẩn (vd `C1=3, C2=4, C3=2, C4=4, C5=4`), Admin thấy ngay điểm tổng thay đổi theo thời gian thực khi điều chỉnh % từng tiêu chí. |
| **Lỡ tay chỉnh sai nhiều ô muốn quay về chuẩn** | Thêm nút **`Khôi phục mặc định chuẩn`** (nạp lại bộ trọng số gốc trong `RUBRIC_CONFIG.md`) + hộp thoại xác nhận trước khi lưu và tăng `rubricVersion` kèm lời nhắc bất biến `CF-04` (không làm thay đổi điểm lịch sử đã chấm). |
| **Admin cần thêm/sửa/ẩn-hiện JD mẫu CNTT không cần Postman** | Bổ sung Tab 4 **`JD mẫu CNTT`** trên `/admin`: danh sách toàn bộ JD mẫu (kể cả đang ẩn), nút **Bật/Tắt hiển thị**, **Sửa**, **Xóa**, và form **Thêm JD mẫu mới** (kiểm tra ≥ 100 ký tự). |

---

## 2. Phân rã công việc theo từng giai đoạn

| Bước | Tệp cần tạo / sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `server/src/utils/storageCleanup.service.js`, `server/src/modules/user/{user.service.js, user.controller.js, user.routes.js}` | `backend-specialist` | Tạo service dọn tệp lưu trữ an toàn; thêm `GET /users/me/data-summary`, `DELETE /users/me/privacy-data`; nâng cấp `deleteCurrentUserAccount` (chặn Admin tự xóa, ẩn danh hóa `ai_telemetry_logs.userId: null`, gọi dọn tệp lưu trữ). |
| **2** | `client/src/api/user.api.js`, `client/src/pages/ProfilePage.jsx` | `frontend-specialist` | Thêm khu vực **Trung tâm Quyền riêng tư & Dữ liệu** (thống kê bản ghi đang lưu, xác nhận RAM-only không lưu PDF gốc, 2 tùy chọn xóa dữ liệu riêng tư vs xóa cả tài khoản + dọn sạch `localStorage` `cv_draft_*`). |
| **3** | `client/src/pages/AdminDashboardPage.jsx` | `frontend-specialist` | Nâng cấp tab **Cấu hình Rubric** (tên tiêu chí đầy đủ, báo thiếu/thừa %, khóa nút Lưu khi lệch 100%, nút Khôi phục mặc định, Bộ mô phỏng điểm trực tiếp) + thêm Tab 4 **JD mẫu CNTT** (CRUD đầy đủ). |
| **4** | `server/src/tests/privacy-erasure.integration.test.js` | `test-engineer` | Kiểm thử: `GET /users/me/data-summary`, `DELETE /users/me/privacy-data` (chặn `409` khi có phiên phỏng vấn đang chạy, xóa sạch 4 collection khi `force=true` nhưng vẫn giữ tài khoản đăng nhập), `DELETE /users/me` ẩn danh hóa `ai_telemetry_logs.userId === null` & chặn Admin tự xóa. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] `privacy-erasure.integration.test.js` (2/2 PASS) + toàn bộ 10 test suites cũ đều **PASS 100%** (tổng 40/40 tests).
- [x] `oxlint` (0 warnings, 0 errors trên 42 files) và `vite build` **PASS** (1.51s).
- [x] Chạy `security_scan.py` (0 dangerous code patterns trên 134 files).
- [ ] Kiểm thử giao diện: xem thống kê dữ liệu & xóa dữ liệu riêng tư ở `/profile`; chỉnh Rubric với bộ mô phỏng điểm & thêm/ẩn-hiện JD mẫu ở `/admin`.
