# Kế hoạch hoàn thiện Phòng Phỏng vấn Giả lập: Phản hồi trực tiếp, Web Speech Song ngữ & Auto-Resume

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh mục tiêu:** `feature/interview-room-polish` (tách từ `feature/privacy-erasure-rubric-admin`)  
> **Phạm vi đã chốt:**
> 1. **Luồng phản hồi trực tiếp an toàn tuyệt đối (REST + Zod + Idempotency-Key):** Nâng cấp `<BitThinkingBubble />` hiển thị tiến trình từng bước kèm đồng hồ giây + hiệu ứng hiện chữ mượt (typewriter) cho câu hỏi mới nhất (tự tắt khi bật `prefers-reduced-motion`, có nút *Hiện ngay*) + cảnh báo mất mạng `offline/online` giữ nguyên câu trả lời để gửi lại 1-click.
> 2. **Web Speech API Song ngữ (`vi-VN` / `en-US`) + Text-to-Speech tùy chọn:** Chuyển nhanh ngôn ngữ nói `Tiếng Việt (vi-VN)` ↔ `English (en-US)`, tự nối lại mic khi Chrome tự ngắt giữa chừng, khung xem trước lời đang nói (`interim`) tách riêng khỏi `textarea` tránh nhảy con trỏ khi sửa, đồng hồ đếm thời gian nói, nút xóa nhanh đoạn vừa nói, và nút loa (tắt mặc định) cho phép nghe AI đọc câu hỏi.
> 3. **Cơ chế tự động khôi phục phiên (`Resume Session`) chống mất dữ liệu khi F5:** Tự động lưu nháp câu trả lời đang soạn vào `localStorage` theo từng `(sessionId, turnIndex)`, hiện banner xác nhận đã khôi phục phiên khi tải lại trình duyệt, dọn sạch bản nháp khi gửi thành công hoặc kết thúc phiên, và cảnh báo `beforeunload` nếu còn chữ chưa gửi.

---

## 1. Xử lý các tình huống thực tế & Edge Cases

| Tình huống thực tế | Giải pháp thiết kế |
| :--- | :--- |
| **Người dùng đang gõ/nói dở câu trả lời dài thì bấm nhầm F5 hoặc rớt mạng** | `useInterviewSession` tự động lưu bản nháp vào `localStorage` (`interview_draft_<sessionId>_t<turnIndex>`). Khi tải lại trang: Backend trả đúng trạng thái phiên (kèm tự mở khóa 90s nếu trước đó treo `PROCESSING_TURN`), Frontend tự khôi phục đúng đoạn chữ đang soạn dở và hiện banner *"Đã khôi phục phiên phỏng vấn tại Chủ đề X · Lượt Y"*. |
| **Rớt Wi-Fi đúng lúc bấm Gửi câu trả lời** | Lắng nghe sự kiện `window` `offline` / `online`: hiện banner cảnh báo mất kết nối, **không xóa nội dung trong ô nhập**, giữ nguyên `Idempotency-Key` của lượt đó để người dùng bấm **"Gửi lại"** an toàn khi có mạng mà không bị trùng lượt (`EC-INT-02`). |
| **Chrome tự ngắt Web Speech API khi ứng viên ngừng 3–5 giây để suy nghĩ** | Trong `useSpeechToText`, phân biệt rõ *"người dùng chủ động bấm Dừng"* (`shouldStayListeningRef = false`) vs *"trình duyệt tự ngắt `onend`"* (`shouldStayListeningRef = true`) → tự động khởi động lại mic mượt mà cho đến khi người dùng bấm Dừng hoặc bấm Gửi. |
| **Pha thuật ngữ IT tiếng Anh hoặc giọng địa phương khó nghe** | Cho phép chuyển nhanh `vi-VN` ↔ `en-US` ngay cạnh nút Micro; tách `interimText` ra thanh xem trước riêng để không làm giật con trỏ khi đang sửa tay; giữ nguyên nhãn `voice_edited` gửi kèm lên AI để prompt hiểu thoáng lỗi phiên âm (`CF-06`). |
| **Trình duyệt không hỗ trợ Web Speech (Firefox / Brave) hoặc từ chối quyền Micro** | Phát hiện ngay lúc khởi tạo, hiển thị thông báo thân thiện gọn gàng hướng dẫn chuyển sang gõ bàn phím hoặc bật quyền Micro — không bao giờ crash UI. |
| **Người dùng muốn nghe AI đọc câu hỏi như phỏng vấn thật (nhưng không gây phiền)** | Bổ sung hook `useTextToSpeech` dùng `window.speechSynthesis` (mặc định **TẮT**): có công tắc **Loa đọc câu hỏi** trên thanh tiêu đề và nút **Nghe lại** ngay trên từng bong bóng câu hỏi của AI; tự động `cancel()` khi người dùng bật Micro nói hoặc rời trang. |

---

## 2. Phân rã công việc theo từng tệp

| Bước | Tệp cần tạo / sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `client/src/hooks/useSpeechToText.js` | `frontend-specialist` | Hỗ trợ chọn ngôn ngữ `lang` (`vi-VN` / `en-US`), tự nối lại mic khi Chrome tự ngắt, đếm giây ghi âm `elapsedSeconds`, lưu `lastFinalChunk` để hỗ trợ hoàn tác nhanh, và xử lý lỗi quyền Micro/mạng rõ ràng. |
| **2** | `client/src/hooks/useTextToSpeech.js` | `frontend-specialist` | Hook nhẹ bọc `window.speechSynthesis` (chọn giọng `vi-VN` tốt nhất nếu có, nút đọc từng câu hỏi, tự dừng khi unmount hoặc khi bật Micro). |
| **3** | `client/src/hooks/useInterviewSession.js` | `frontend-specialist` | Bổ sung cờ `wasResumed` (hiển thị banner khôi phục khi F5/quay lại phiên đang dở), trạng thái mạng `isOnline`, và helper lưu/khôi phục/xóa bản nháp `localStorage` (`interview_draft_<sessionId>_t<turnIndex>`). |
| **4** | `client/src/components/AiProcessingOverlay.jsx` | `frontend-specialist` | Nâng cấp `<BitThinkingBubble />` hiển thị tiến trình 3 bước trực tiếp + đồng hồ đếm giây khi AI đang đánh giá lượt trả lời. |
| **5** | `client/src/pages/InterviewRoomPage.jsx` | `frontend-specialist` | Tích hợp: chọn ngôn ngữ `vi-VN`/`en-US`, khung `interimText` tách biệt, đồng hồ ghi âm, nút Loa đọc câu hỏi (tắt mặc định), hiệu ứng hiện chữ mượt (typewriter + nút *Hiện ngay*) cho câu hỏi mới, banner khôi phục phiên + cảnh báo offline + `beforeunload` guard. |
| **6** | Kiểm thử & rà soát | `test-engineer` | Chạy `oxlint` (0 warnings, 0 errors), `vite build`, và chạy lại `interview-engine.integration.test.js` xác nhận không ảnh hưởng API. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu

- [x] `oxlint` báo **0 warnings, 0 errors** trên toàn bộ 43 file client.
- [x] `vite build` thành công không lỗi.
- [x] `interview-engine.integration.test.js` **PASS 100%** (2/2).
- [ ] Kiểm thử trực tiếp trên `/interviews/:sessionId`: gõ dở → F5 khôi phục đúng chữ & phiên; bật Micro `vi-VN` và `en-US` → nói & sửa tay mượt; bật Loa nghe AI đọc câu hỏi; ngắt mạng thử gửi → thấy cảnh báo offline và không mất chữ.
