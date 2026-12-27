# Kế hoạch rà soát & gia cố mã nguồn React: Trạng thái UI & Chống rò rỉ bộ nhớ Web Speech API

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/react-resilience-memory-audit` (tách từ `feature/mongodb-compass-aggregations`)  
> **Phạm vi đã chốt:**
> 1. Vá triệt để **rò rỉ bộ nhớ (memory leak)** & thu âm ngầm trên **Web Speech API** (`useSpeechToText.js`, `useTextToSpeech.js`).
> 2. Dựng thanh trạng thái toàn cục **`SystemStatusBanner`** xử lý **`Network Disconnected`** (`offline`/`online` trên toàn bộ ứng dụng) và **`429 Rate Limit Exceeded`** (đếm ngược chính xác theo `Retry-After` từ `axiosClient.js`).
> 3. Bọc **`ErrorBoundary`** toàn cục chống trắng màn hình khi có lỗi runtime ngoài ý muốn.
> 4. Đồng bộ **Loading Skeleton** khớp bố cục thực tế (`PageSkeleton.jsx`) và **Empty State** thân thiện trên mọi danh sách/bảng (kể cả Admin Users & Sample JDs khi tìm kiếm trả 0 kết quả).

---

## 1. Danh sách lỗ hổng đã phát hiện & Giải pháp triệt để

| Hạng mục | Lỗ hổng thực tế trong mã nguồn | Giải pháp kỹ thuật |
| :--- | :--- | :--- |
| **Memory Leak Web Speech API** | `useSpeechToText.js` chỉ gọi `.stop()` (bất đồng bộ) khi tắt/unmount mà không gỡ 4 handler `onstart/onresult/onerror/onend = null`, không gọi `.abort()` khi unmount, không có `isMountedRef` và không tắt mic khi chuyển tab (`visibilitychange`). | Thêm `isMountedRef`, tách hàm `teardownRecognition(rec, useAbort)` gỡ sạch 4 handler về `null` trước khi gọi `.abort()` (khi unmount) hoặc `.stop()` (khi tạm dừng); tự tắt mic khi `document.visibilityState === 'hidden'` kèm thông báo nhẹ *"Micro đã tự tạm dừng khi bạn chuyển tab để bảo vệ quyền riêng tư"*. |
| **Network Disconnected toàn cục** | Chỉ có mỗi `InterviewRoomPage` theo dõi `offline/online`; 9 trang còn lại không báo khi mất mạng. | Tạo component **`SystemStatusBanner.jsx`** gắn ngay dưới `<Navbar />` trong `App.jsx`: hiện thanh vàng khi mất mạng, tự chuyển xanh *"Đã khôi phục kết nối mạng"* trong 3 giây khi có mạng trở lại. |
| **Rate Limit Exceeded (`429`)** | `axiosClient.js` chỉ reject lỗi `429` mà không đọc `Retry-After` hay hiển thị đồng hồ đếm ngược thời gian chờ cho người dùng. | Trong `axiosClient.js` interceptor: khi `status === 429`, đọc header `retry-after` hoặc `error.details.retryAfterSeconds`, phát sự kiện `window.dispatchEvent(new CustomEvent('app:rate-limited', { detail }))` → `SystemStatusBanner` hiện đồng hồ đếm ngược trực tiếp (*"Bạn thao tác quá nhanh — vui lòng thử lại sau 45s"*). |
| **Chống trắng màn hình (Runtime Crash)** | `App.jsx` chưa có React `ErrorBoundary`. | Tạo **`ErrorBoundary.jsx`** bọc toàn bộ `<Routes>` — nếu có lỗi bất ngờ, hiển thị màn hình thân thiện chuẩn `DESIGN.md` kèm nút **"Tải lại trang"** và **"Về trang chủ"**. |
| **Loading Skeleton & Empty State đồng nhất** | `InterviewRoomPage`, `InterviewScorecardPage`, `CandidateDashboardPage`, `AdminDashboardPage` dùng 1 khối `h-96 animate-pulse` đơn điệu; bảng Users & Sample JDs trên `/admin` chưa có Empty State khi lọc/tìm kiếm không ra kết quả. | Tạo bộ **`PageSkeleton.jsx`** (khớp bố cục Split Room, Scorecard, Dashboard Grid, Admin Table) và bổ sung Empty State rõ ràng kèm nút "Xóa bộ lọc" khi tìm kiếm trên `/admin` không ra kết quả. |

---

## 2. Phân rã công việc theo từng tệp

| Bước | Tệp cần tạo / sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `client/src/hooks/useSpeechToText.js` | `frontend-specialist` | Thêm `isMountedRef`, hàm `teardownRecognition` gỡ sạch 4 event handler + gọi `.abort()` khi unmount, tự dừng mic trên `visibilitychange` kèm thông báo nhẹ. |
| **2** | `client/src/api/axiosClient.js`, `client/src/components/SystemStatusBanner.jsx`, `client/src/components/ErrorBoundary.jsx`, `client/src/App.jsx` | `frontend-specialist` | Phát sự kiện `app:rate-limited` (kèm `retryAfterSeconds`) từ `axiosClient.js`; dựng `SystemStatusBanner` (`offline`/`online` + đếm ngược `429`) và `ErrorBoundary` bọc toàn ứng dụng trong `App.jsx`. |
| **3** | `client/src/components/PageSkeleton.jsx`, `client/src/pages/InterviewRoomPage.jsx`, `client/src/pages/InterviewScorecardPage.jsx`, `client/src/pages/CandidateDashboardPage.jsx`, `client/src/pages/AdminDashboardPage.jsx` | `frontend-specialist` | Thay thế toàn bộ khối `h-96 animate-pulse` đơn điệu bằng Skeleton khớp bố cục thực tế và bổ sung Empty State rõ ràng cho bảng Users & Sample JDs trên `/admin`. |
| **4** | Kiểm thử & rà soát | `test-engineer` | Chạy `oxlint` (0 warnings, 0 errors) và `vite build` thành công. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] `useSpeechToText.js` gỡ sạch toàn bộ listener (`onstart/onresult/onerror/onend = null`), gọi `.abort()` khi unmount, và tự tắt mic khi chuyển tab.
- [x] `SystemStatusBanner` hiển thị chuẩn khi bật Offline (F12 → Network → Offline) và đếm ngược giây khi gặp `429 RATE_LIMIT_EXCEEDED`.
- [x] `ErrorBoundary` bọc toàn bộ `<Routes>` trong `App.jsx`.
- [x] `oxlint` (**0 warnings, 0 errors**) và `vite build` **PASS**.
