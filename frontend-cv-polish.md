# Kế hoạch hoàn thiện giao diện: Tài khoản, HITL Draft & Báo cáo CV–JD (Tuần 3)

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/fe-cv-hitl-polish` (tách từ `feature/resilience-admin-observability`)  
> **Phạm vi đã chốt:** Trang Tài khoản (`/profile`) + Hoàn thiện màn hình Human-in-the-loop sửa đủ 5 khối & tab JSON nhanh + Nâng cấp Báo cáo CV–JD (điền trực tiếp số liệu thật thay `[X%]` & sao chép 1-click)  
> **Tài liệu đối chiếu:** `docs/SPEC.md` (`FR-C01..C06`, `EC-INT-08`), `docs/API_CONTRACT.md` (§4.1, §4.3, §4.4), `DESIGN.md`

---

## 1. Đánh giá hiện trạng & Những phần cần hoàn thiện

| Phân hệ | Hiện đã có | Phần cần hoàn thiện ở đợt này |
| :--- | :--- | :--- |
| **Xác thực & Tài khoản** | `LoginPage`, `RegisterPage`, tự động refresh token `401`, tự đăng xuất `403 ACCOUNT_LOCKED` | Bổ sung trang **`/profile`** (xem chi tiết hạn mức ngày kèm giờ reset `00:00 GMT+7`, đổi mật khẩu qua `PATCH /users/me/password`, xóa tài khoản có xác nhận mật khẩu & xử lý `409 ACTIVE_INTERVIEW_EXISTS`); biến tên người dùng trên `Navbar` thành liên kết tới `/profile`. |
| **Tải CV & Human-in-the-loop** | `CvUploadModal` (PDF ≤ 5MB + dán văn bản), `CvDraftEditorPage` sửa Summary / Skills / Projects & xóa/chuyển Experience | Nâng cấp `CvDraftEditorPage` cho phép **thêm/sửa/xóa đầy đủ cả 5 khối** (thêm chỉnh sửa trực tiếp **Kinh nghiệm làm việc** và **Học vấn**: trường, ngành, GPA, niên khóa) + bổ sung **chuyển đổi nhanh giữa chế độ Biểu mẫu trực quan và JSON thô** có kiểm tra lỗi cú pháp & lược đồ Zod theo thời gian thực. |
| **Báo cáo Phân tích CV–JD** | `CvReportPage` (5 tiêu chí BARS, bản đồ kỹ năng khớp/thiếu), `RewriteSuggestionCard` tô nổi bật `[X%]` | Nâng cấp `RewriteSuggestionCard` với **chế độ điền nhanh số liệu thật thay cho từng biến `[X%]` / `[N người dùng]`** ngay trên thẻ + nút **Sao chép 1-click** có thông báo "Đã sao chép". Nâng cấp `CvReportPage` thêm **thanh tỷ lệ khớp kỹ năng trực quan**, nút **Tải phiên bản CV mới (v2)** ngay trên trang báo cáo để khép kín vòng lặp tối ưu CV. |

---

## 2. Thiết kế chi tiết từng màn hình (theo chuẩn `DESIGN.md`)

### 2.1. Trang Hồ sơ & Cài đặt tài khoản (`/profile`)
- **Thông tin & Hạn mức ngày:** Hiển thị họ tên, email, vai trò, bảng 3 thanh hạn mức sử dụng hôm nay (`Chấm CV–JD`, `Phỏng vấn thử`, `Tải & bóc tách PDF`) kèm mốc tự động làm mới lúc `00:00 (GMT+7)`.
- **Đổi mật khẩu (`PATCH /api/v1/users/me/password`):** Form gồm mật khẩu hiện tại, mật khẩu mới (≥ 8 ký tự có chữ và số), xác nhận mật khẩu mới; hiển thị thông báo rõ ràng và thu hồi phiên đăng nhập ở các thiết bị khác.
- **Vùng nguy hiểm — Xóa tài khoản (`DELETE /api/v1/users/me`):** Yêu cầu nhập lại mật khẩu xác nhận; nếu còn phiên phỏng vấn đang dở (`409 ACTIVE_INTERVIEW_EXISTS`), hiện hộp thoại xác nhận xóa dây chuyền (`?force=true`), sau đó tự động đăng xuất và đưa về trang chủ.

### 2.2. Nâng cấp Màn hình Human-in-the-loop (`CvDraftEditorPage.jsx`)
- **Chế độ 1 — Biểu mẫu trực quan (mặc định):**
  - Khối 1–3 giữ nguyên luồng mượt hiện có (Tóm tắt, Kỹ năng kỹ thuật, Dự án / Đồ án).
  - **Khối 4 (Kinh nghiệm làm việc):** Cho phép `+ Thêm kinh nghiệm`, sửa trực tiếp chức danh (`title`), công ty (`company`), thời gian (`duration`), mô tả đóng góp (`highlights`), nút `Sang Dự án` và `Xóa`.
  - **Khối 5 (Học vấn):** Cho phép `+ Thêm học vấn`, sửa trực tiếp trường (`school`), chuyên ngành (`major`), `GPA`, niên khóa (`period`) và `Xóa`.
- **Chế độ 2 — Hiệu chỉnh nhanh JSON (`JSON Editor`):**
  - Nút gạt 2 tab ngay thanh công cụ: **`Biểu mẫu`** | **`JSON nhanh`**.
  - Hiển thị JSON đã định dạng (`JSON.stringify(..., null, 2)`), kiểm tra lỗi cú pháp JSON & validate bằng `parsedCvDataSchema` (Zod dùng chung từ `@cv-ai/shared`) ngay khi người dùng bấm **"Áp dụng JSON"** hoặc chuyển về tab Biểu mẫu — báo rõ dòng/trường bị sai để không bao giờ lưu dữ liệu hỏng.

### 2.3. Nâng cấp Báo cáo CV–JD (`CvReportPage.jsx` & `RewriteSuggestionCard.jsx`)
- **Thanh tỷ lệ khớp kỹ năng trực quan:** Hiển thị `% kỹ năng đã khớp` (`matched / (matched + missingRequired)`) ngay đầu khung **Bản đồ Khoảng trống Kỹ năng**, phân biệt rõ 3 nhóm: Đã khớp (xanh lá), Bắt buộc còn thiếu (đỏ nhạt), Điểm cộng nên bổ sung (xám/vàng nhạt).
- **Thẻ gợi ý viết lại XYZ / STAR tương tác (`RewriteSuggestionCard.jsx`):**
  - Tự động tách toàn bộ các biến giữ chỗ dạng `[...]` (ví dụ `[X%]`, `[N người dùng]`, `[M ms]`) từ `suggestedBullet`.
  - Hiển thị **ô nhập nhỏ gọn cho từng biến giữ chỗ** ngay dưới đoạn gợi ý — khi người dùng gõ số thật (vd: `35%`, `200 người dùng`), đoạn văn bản phía trên cập nhật trực tiếp theo thời gian thực và đổi màu xanh lá cho các biến đã điền!
  - Nút **`Sao chép`** (1-click copy vào clipboard, đổi trạng thái sang `Đã sao chép ✓` trong 2 giây) — copy đúng phiên bản đã điền số liệu thật của ứng viên.
- **Khép kín vòng lặp tối ưu CV:** Bổ sung nút **`Tải CV phiên bản mới (v2)`** ngay trên đầu trang `CvReportPage` (mở trực tiếp `CvUploadModal`) bên cạnh nút **`Luyện phỏng vấn từ CV này →`**.

---

## 3. Phân rã công việc theo từng giai đoạn

| Giai đoạn | Tệp cần tạo / sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `client/src/api/user.api.js`, `client/src/pages/ProfilePage.jsx`, `client/src/components/Navbar.jsx`, `client/src/App.jsx` | `frontend-specialist` | Dựng trang `/profile` (Hạn mức ngày, Đổi mật khẩu, Xóa tài khoản an toàn) và gắn link từ tên người dùng trên `Navbar`. |
| **2** | `client/src/pages/CvDraftEditorPage.jsx` | `frontend-specialist` | Cho phép sửa/thêm/xóa trực tiếp Khối 4 (Kinh nghiệm) & Khối 5 (Học vấn); thêm chế độ chuyển đổi tab **Biểu mẫu / JSON nhanh** kèm kiểm chứng Zod `parsedCvDataSchema`. |
| **3** | `client/src/components/RewriteSuggestionCard.jsx`, `client/src/pages/CvReportPage.jsx` | `frontend-specialist` | Thêm ô điền số liệu thật thay thế `[X%]` theo thời gian thực + nút Copy 1-click trên thẻ gợi ý; thêm thanh tỷ lệ khớp kỹ năng & nút tải nhanh CV phiên bản mới ngay trên trang báo cáo. |
| **4** | Kiểm thử & rà soát | `test-engineer` | Chạy `oxlint` (0 lỗi, 0 cảnh báo), `vite build`, kiểm tra lại toàn bộ 31 test backend để đảm bảo không ảnh hưởng luồng API. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] `oxlint` báo **0 warnings, 0 errors** trên toàn bộ 40 file client.
- [x] `vite build` thành công không lỗi (2.06s).
- [x] Toàn bộ 31/31 test phía server không bị ảnh hưởng (không thay đổi backend/shared contract).
- [ ] Kiểm thử giao diện: đổi mật khẩu ở `/profile`, chỉnh sửa cả 5 khối & JSON nhanh trên `/cvs/:cvId/draft`, điền số liệu thật thay `[X%]` và sao chép 1-click trên `/cvs/:cvId/report`.
