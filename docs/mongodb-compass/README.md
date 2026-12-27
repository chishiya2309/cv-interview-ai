# Hướng dẫn kiểm chứng MongoDB Aggregation Pipeline trên MongoDB Compass

Tài liệu này giúp bạn tự kiểm chứng trực quan từng stage (`$match`, `$lookup`, `$unwind`, `$group`, `$sort`, `$limit`, `$project`, `$facet`) và **Explain Plan (`IXSCAN`)** trên **MongoDB Compass** bằng dữ liệu mẫu thực tế.

---

## Bước 1: Nạp dữ liệu mẫu kiểm chứng (An toàn, có thể dọn sạch)

Chạy lệnh sau tại thư mục gốc dự án:
```powershell
node server/src/seeds/seedCompassDemo.js
```
Script sẽ tạo tài khoản demo riêng biệt (`compass.demo@cv-interview.local`), nạp:
- 2 Job Workspaces (`Backend Intern` với CV `v1 → v2 → v3`, `Fresher Fullstack` với CV `v1 → v2`)
- 3 phiên phỏng vấn (2 phiên hoàn tất + 1 phiên dừng sớm `< 50%` để test luật `CF-05`)
- 8 bản ghi `ai_telemetry_logs` trải đều nhiều ngày & có lỗi `429_RATE_LIMIT`

> Lưu lại chuỗi **`ObjectId("...")`** mà script in ra trên terminal!

---

## Bước 2: Mở MongoDB Compass & dán Pipeline

1. Mở **MongoDB Compass** → dán chuỗi `MONGODB_URI` trong `.env` → bấm **Connect**.
2. Chọn database của dự án → mở collection **`evaluation_reports`** → chuyển sang tab **Aggregations**.
3. Chuyển chế độ sang **Text** (biểu tượng `</>` góc trên bên trái của khung Aggregation).
4. Mở file [`pipelines.json`](./pipelines.json), copy mảng của từng pipeline (`1_cvProgression...`, `2_interviewProgression...`, `3_weakTopics_top5...`), thay `<USER_OBJECT_ID>` bằng ObjectId vừa in ở Bước 1, rồi dán vào Compass:
   - **Pipeline 1 (`cvProgression`):** Kiểm tra kết quả nhóm thành 2 Workspace, mỗi Workspace có mảng `versions` tăng dần `62.5 → 76 → 86.5`.
   - **Pipeline 2 (`interviewProgression`):** Kiểm tra chỉ trả về **2 phiên hoàn tất** (`68.0` và `80.5`), tự động loại phiên dừng sớm `49.0` (`includeInDefaultAvg: false`).
   - **Pipeline 3 (`weakTopics`):** Kiểm tra `$unwind` tách từng chủ đề và xếp hạng **Top 5 yếu nhất** (`System Thinking: 58`, `Database: 59`, `Performance & Caching: 62`...).
5. Chuyển sang collection **`ai_telemetry_logs`** → tab **Aggregations** → dán **Pipeline 4 (`4_adminObservabilityFacet`)** để xem `$facet` trả cùng lúc `overview`, `errorBreakdown` và `dailyTrend` theo múi giờ `Asia/Ho_Chi_Minh`.

---

## Bước 3: Kiểm chứng hiệu năng Index bằng Explain Plan (`IXSCAN`)

1. Ngay trên thanh công cụ tab **Aggregations** trong Compass, bấm nút **Explain**.
2. Kiểm tra phần **Query Performance Summary**:
   - Đảm bảo thấy **`IXSCAN`** (sử dụng Compound Index `{ userId: 1, reportType: 1, ... }` đã khai báo trong `EvaluationReport.model.js`), **KHÔNG** phải `COLLSCAN` quét toàn bảng.
3. Bạn có thể chụp ảnh màn hình từng stage và bảng Explain Plan để đưa vào mục **Kiểm chứng hiệu năng CSDL** trong báo cáo đồ án.

---

## Bước 4: Dọn sạch dữ liệu demo sau khi kiểm chứng xong

```powershell
node server/src/seeds/seedCompassDemo.js --clean
```
Lệnh này chỉ xóa đúng tài khoản `compass.demo@cv-interview.local` và dữ liệu đi kèm, **không đụng chạm** tới tài khoản thật của bạn.
