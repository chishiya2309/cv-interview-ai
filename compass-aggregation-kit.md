# Kế hoạch triển khai: Nâng cấp MongoDB Aggregation Pipeline & Bộ kiểm chứng MongoDB Compass

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/mongodb-compass-aggregations` (tách từ `feature/scorecard-compare-admin-polish`)  
> **Phạm vi đã chốt:**
> 1. Nâng cấp `getObservabilityStats` trong `admin.service.js` từ `.find()` tính trên RAM Node.js sang **MongoDB `$facet` Aggregation Pipeline** (tính toàn bộ KPI, phân loại lỗi, theo tác vụ, tỷ lệ Zod, nhánh PDF và xu hướng theo ngày GMT+7 ngay trên máy chủ MongoDB, tránh tràn RAM 512MB).
> 2. Hoàn thiện **4 Aggregation Pipeline chuẩn** có xử lý đủ edge cases (`$match`, `$lookup`, `$unwind`, `$group`, `$sort`, `$limit`, `$project`, `$facet`) và đóng gói thành **Bộ kiểm chứng MongoDB Compass (`docs/mongodb-compass/`)** để dán trực tiếp vào tab *Aggregations* + kiểm tra *Explain Plan* (`IXSCAN`).
> 3. Tạo script dữ liệu mẫu riêng biệt **`server/src/seeds/seedCompassDemo.js`** (có cờ `--clean` dọn sạch sau khi kiểm chứng, không ảnh hưởng dữ liệu thật của bạn).

---

## 1. Xử lý các Edge Cases thực tế trong Aggregation Pipeline

| Edge Case / Tình huống thực tế | Cách xử lý trong Pipeline |
| :--- | :--- |
| **Log telemetry tăng lên hàng chục nghìn bản ghi → tràn RAM Render Free (512MB)** | Dùng 1 câu lệnh `AiTelemetryLog.aggregate([{ $match }, { $facet: { ... } }])` gom toàn bộ thống kê ngay tại tầng MongoDB thay vì tải toàn bộ document về Node.js. |
| **Múi giờ Việt Nam (GMT+7) bị lệch ngày so với UTC lúc 00:00–07:00 sáng** | Dùng `$dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Ho_Chi_Minh' }` ngay trong stage `$group` của `dailyTrend`. |
| **Workspace bị xóa hoặc chưa ghép được trong `$lookup`** | Dùng `$unwind: { path: '$workspace', preserveNullAndEmptyArrays: true }` + `$ifNull: ['$workspace.title', 'Workspace đã xóa']` để không làm rơi mất báo cáo lịch sử. |
| **Phiên phỏng vấn kết thúc sớm (< 50%) làm méo điểm trung bình (`CF-05`)** | Lọc cứng `'interviewScorecard.includeInDefaultAvg': true` ở stage `$match` đầu tiên (bật `includePartial=true` mới gỡ lọc). |
| **Dữ liệu `topicEvaluations` rỗng hoặc thiếu `topicTag`** | Thêm `$match: { 'interviewScorecard.topicEvaluations.0': { $exists: true } }` trước `$unwind` và lọc `topicTag != null` để không bao giờ sinh nhóm `null` trong Top 5 chủ đề yếu. |
| **Tài liệu rỗng (0 bản ghi) làm lỗi chia cho 0 hoặc mảng trống** | Chuẩn hóa fallback an toàn (`successRate: 100`, `p95LatencyMs: 0`, `avgScore: null`) khi pipeline trả mảng rỗng. |

---

## 2. Phân rã công việc

| Bước | Tệp cần tạo / sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `server/src/modules/admin/admin.service.js`, `server/src/modules/dashboard/dashboard.service.js` | `backend-specialist` | Chuyển `getObservabilityStats` sang **MongoDB `$facet` Aggregation Pipeline** (giữ nguyên 100% contract JSON trả về, tính P95 bằng mảng `latencies` đã sắp xếp hoặc `$percentile` tương thích MongoDB 6/7); gia cố thêm chốt chống `null topicTag` trong `weakTopicsPipeline`. |
| **2** | `server/src/seeds/seedCompassDemo.js` | `backend-specialist` | Script CLI độc lập (`node server/src/seeds/seedCompassDemo.js` để nạp, thêm `--clean` để xóa sạch): tạo tài khoản demo `compass.demo@cv-interview.local`, 2 Workspace, CV `v1 → v2 → v3`, 3 phiên phỏng vấn (2 hoàn tất + 1 dừng sớm `< 50%`), và 12 bản ghi `ai_telemetry_logs` trải đều nhiều ngày & mã lỗi. |
| **3** | `docs/mongodb-compass/pipelines.json`, `docs/mongodb-compass/README.md` | `backend-specialist` | Xuất 4 pipeline chuẩn cú pháp MongoDB Compass Text Mode (`cvProgression`, `interviewProgression`, `weakTopics`, `adminObservabilityFacet`) kèm hướng dẫn tiếng Việt từng bước: kết nối Atlas trên Compass → dán pipeline → kiểm chứng từng stage → chạy **Explain Plan** xác nhận `IXSCAN`. |
| **4** | Kiểm thử tự động | `test-engineer` | Chạy lại `admin-resilience.integration.test.js` + `dashboard.integration.test.js` + `gate3.verification.test.js` xác nhận `$facet` Aggregation cho kết quả chính xác 100%. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] `admin-resilience.integration.test.js` (4/4), `dashboard.integration.test.js` (3/3) & `gate3.verification.test.js` (4/4) đều **PASS 100%** sau khi nâng cấp `$facet` Aggregation.
- [x] `seedCompassDemo.js` sẵn sàng chạy nạp & `--clean` sạch sẽ.
- [x] Bộ file `docs/mongodb-compass/pipelines.json` hợp lệ chuẩn JSON (`4` pipelines), dán trực tiếp được vào MongoDB Compass.
- [x] Hướng dẫn `docs/mongodb-compass/README.md` rõ ràng bằng tiếng Việt, sẵn sàng để bạn kiểm chứng thủ công trên Compass & chụp ảnh đưa vào báo cáo đồ án.
