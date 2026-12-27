# Kế hoạch hoàn thiện: Scorecard 3 trục, So sánh phiên bản CV & Dashboard Admin

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/scorecard-compare-admin-polish` (tách từ `feature/interview-room-polish`)  
> **Phạm vi đã chốt:**
> 1. **Scorecard 3 trục (`InterviewScorecardPage.jsx`):** Biểu đồ Radar tam giác 3 trục bằng SVG thuần (Kỹ thuật · Cấu trúc · Thực tiễn), nút **Mở rộng / Thu gọn tất cả**, nút **Sao chép dàn ý câu trả lời chuẩn** trên từng chủ đề, và nút **In / Lưu PDF Scorecard** (kèm CSS `@media print` gọn gàng, tự bung toàn bộ chủ đề khi in).
> 2. **So sánh phiên bản CV (`CvComparePage.jsx`):** Cảnh báo khi chọn trùng `v1` vs `v1`, nút **Đảo chiều nhanh (`Base ⇄ Target`)**, bảng đối chiếu 5 tiêu chí C1–C5 kèm **tên tiếng Việt đầy đủ & thanh so sánh trực quan**, huy hiệu màu xanh/đỏ cho kỹ năng khắc phục & kỹ năng mới khớp, và link xem thẳng báo cáo của từng phiên bản.
> 3. **Dashboard Quản trị Admin (`AdminDashboardPage.jsx`):** Bộ lọc trạng thái (`Tất cả / Hoạt động / Đã khóa`) + **phân trang (`Trang trước / Trang sau`)** ở tab Người dùng, và nút **Xuất báo cáo thống kê Zero-PII (JSON)** ở tab Giám sát AI.

---

## 1. Xử lý các tình huống thực tế & Edge Cases

| Màn hình | Tình huống thực tế / Edge Case | Giải pháp thiết kế |
| :--- | :--- | :--- |
| **Scorecard 3 trục** | Ứng viên muốn nhìn lướt biết mình lệch trục nào (mạnh Kỹ thuật nhưng trình bày Cấu trúc yếu) | Vẽ **Biểu đồ Radar tam giác 3 trục SVG thuần** (thang 0–5, vùng phủ Signal Emerald `#059669/20`, viền `#059669`) đặt ngay cạnh 3 thẻ trục điểm. |
| **Scorecard 3 trục** | Sinh viên muốn in/lưu PDF Scorecard để ôn trước buổi phỏng vấn thật, nhưng các thẻ chủ đề đang thu gọn hoặc dính Navbar/nút bấm | Thêm nút **In / Lưu PDF** (`window.print()`) tự động mở rộng toàn bộ chủ đề trước khi in + bổ sung quy tắc `print:hidden` cho nút điều hướng/Navbar trong `index.css`. |
| **Scorecard 3 trục** | Sinh viên muốn copy nhanh dàn ý câu trả lời mẫu vào Notion/Obsidian để học thuộc ý chính | Thêm nút **Sao chép dàn ý** (1-click copy + phản hồi `Đã sao chép ✓`) ngay trên khung *Dàn ý câu trả lời chuẩn* của từng chủ đề. |
| **So sánh CV** | Người dùng vô tình chọn trùng `Base === Target` (vd `v1` vs `v1`) | Hiện thông báo nhắc thân thiện *"Bạn đang chọn cùng một phiên bản. Hãy chọn 2 phiên bản khác nhau để so sánh."* và giữ UI sạch thay vì hiện kết quả cũ gây nhầm. |
| **So sánh CV** | Người dùng muốn đổi nhanh chiều so sánh `v1 → v2` thành `v2 → v1` hoặc xem lại báo cáo gốc của từng bản | Thêm nút **Đảo chiều (`⇄`)** giữa 2 dropdown và link **Xem báo cáo vX →** trên 2 thẻ điểm Base/Target. |
| **So sánh CV** | Chỉ hiện mã `C1..C5` khó hiểu với sinh viên mới | Hiển thị tên đầy đủ của cả 5 tiêu chí kèm **2 thanh tiến độ song song** (`Base` màu xám đậm vs `Target` màu xanh lá) và huy hiệu `+Δ / -Δ` rõ nét. |
| **Admin Dashboard** | Danh sách người dùng đông (> 20–30 tài khoản) hoặc Admin muốn lọc nhanh các tài khoản bị khóa | Bổ sung dropdown lọc **Trạng thái (`Tất cả / Hoạt động / Đã khóa`)** và thanh **phân trang (`Trang X / Y` · Trước / Sau)** nối thẳng tham số `page`, `status` của `GET /api/v1/admin/users`. |
| **Admin Dashboard** | Admin cần xuất số liệu thống kê token/chi phí/lỗi để báo cáo vận hành (vẫn đảm bảo Zero-PII) | Thêm nút **Xuất JSON (Zero-PII)** trên tab Giám sát AI tải về file `ai-observability-<range>.json`. |

---

## 2. Phân rã công việc theo từng tệp

| Bước | Tệp cần sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `client/src/pages/InterviewScorecardPage.jsx`, `client/src/index.css` | `frontend-specialist` | Thêm biểu đồ Radar 3 trục SVG thuần, nút Mở rộng/Thu gọn tất cả, nút Sao chép dàn ý trên từng chủ đề, và nút In / Lưu PDF + CSS `@media print` gọn đẹp. |
| **2** | `client/src/pages/CvComparePage.jsx` | `frontend-specialist` | Xử lý chọn trùng phiên bản, nút Đảo chiều `Base ⇄ Target`, tên tiếng Việt C1–C5 + thanh so sánh song song, huy hiệu màu cho kỹ năng khớp/khắc phục, và link mở nhanh báo cáo từng bản. |
| **3** | `client/src/pages/AdminDashboardPage.jsx` | `frontend-specialist` | Bổ sung lọc trạng thái + phân trang ở tab Người dùng và nút Xuất JSON Zero-PII ở tab Giám sát AI. |
| **4** | Kiểm thử & rà soát | `test-engineer` | Chạy `oxlint` (0 warnings, 0 errors), `vite build`, và xác nhận không phát sinh lỗi hồi quy. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] `oxlint` báo **0 warnings, 0 errors** trên toàn bộ 43 file client.
- [x] `vite build` thành công không lỗi.
- [ ] Kiểm thử giao diện: xem Radar 3 trục + Copy dàn ý + Print preview trên `/interviews/:sessionId/scorecard`; thử chọn trùng & đảo chiều trên `/workspaces/:id/compare`; thử lọc trạng thái/phân trang & Xuất JSON trên `/admin`.
