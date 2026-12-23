# Hướng dẫn chạy Cổng kiểm duyệt 3 (Verification Gate 3) bằng Postman

Thư mục này chứa bộ **Postman Collection v2.1** và **Environment** chuẩn để kiểm thử tự động toàn bộ API lõi của hệ thống **CV-Interview AI**.

## 1. Chuẩn bị
1. Đảm bảo Backend đang chạy tại `http://localhost:5000`:
   ```powershell
   npm run dev:server
   ```
2. Mở ứng dụng **Postman**.

## 2. Import Collection & Environment
1. Bấm **Import** → chọn cả 2 file:
   - `docs/postman/cv-interview-ai.postman_collection.json`
   - `docs/postman/cv-interview-ai.local.postman_environment.json`
2. Ở góc trên bên phải Postman, chọn Environment **`CV-Interview AI — Local (localhost:5000)`**.
3. Nếu mật khẩu Admin trong file `.env` của bạn khác `Admin@123456`, mở Environment vừa chọn và cập nhật biến `adminEmail` / `adminPassword` cho khớp.

## 3. Chạy kiểm duyệt toàn bộ API lõi (1-click)
1. Nhấn vào dấu `⋯` bên cạnh Collection **`CV-Interview AI — Verification Gate 3 Core APIs`** → chọn **Run collection**.
2. Giữ nguyên thứ tự thư mục từ `01` đến `06` (lưu ý: các request AI thật có thể mất 15–40 giây mỗi lượt, nên đặt **Delay** khoảng `500ms`).
3. Bấm **Run CV-Interview AI — Verification Gate 3 Core APIs**.
4. Toàn bộ các biến `accessToken`, `adminAccessToken`, `workspaceId`, `cvId`, `sessionId` và `idempotencyKey` (UUID v4) sẽ được tự động truyền giữa các bước và kiểm chứng bằng `pm.test(...)`.
