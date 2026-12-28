# Kế hoạch Nâng cấp Phân hệ Phỏng vấn theo Bài giảng Kỹ năng Phỏng vấn (STAR & AI Mock Interview)

> **Mục tiêu:** Chuyển hóa các nguyên lý thực chiến từ 3 video bài giảng (*Khuôn khổ STAR, Phản hồi AI cụ thể theo từng lỗi diễn đạt, Bảng chuẩn bị phỏng vấn 5 câu, và Tự kiểm tra nhịp độ nói / từ đệm*) vào phân hệ Phỏng vấn hiện có, **giữ nguyên 5 chủ đề kỹ thuật CNTT & Rubric 3 trục**, **không mở rộng sang quay Webcam**, và **tương thích ngược 100%** với dữ liệu MongoDB & toàn bộ 15 suites test hiện hành.
>
> **Loại dự án (Project Type):** `WEB` (Full-stack MERN: React + Vite + Tailwind, Express + MongoDB, Shared Zod Schemas)
>
> **Nhánh dự kiến khi thực thi (`/create`):** `feat/interview-course-enhancements`

---

## 1. Đối chiếu Kiến thức Bài giảng với Hệ thống Hiện tại

| Nguyên lý từ bài giảng (Video 1–3) | Hệ thống hiện tại đã có | Điểm nâng cấp mang lại giá trị rõ rệt |
|---|---|---|
| **Vượt qua cảm giác trống rỗng đầu óc & tránh nói lan man bằng khung STAR** (Video 1 & 2) | `InterviewRoomPage.jsx` chỉ có ô `<textarea>` trống và 3 dòng mẹo chung | Thêm **Khung gợi nhớ STAR thu gọn** (S–T–A–R + động từ mạnh + gợi ý định lượng) ở cột trái và nút **Chèn nhanh khung S–T–A–R** vào ô soạn thảo |
| **Câu hỏi dự án gắn tình huống / áp lực thực tế** (Video 1 & 2) | `interviewInit.prompt.js` tạo 5 chủ đề kỹ thuật thuần, chưa nhấn mạnh bối cảnh tình huống/ràng buộc | Giữ nguyên 5 chủ đề kỹ thuật CNTT, nhưng yêu cầu 2–3 chủ đề dự án từ CV lồng **tình huống thực tế** (deadline gấp, sự cố production, phối hợp nhóm) để ứng viên triển khai theo STAR |
| **AI chỉ ra lỗi diễn đạt cụ thể** (*ngắn gọn hơn, tập trung đóng góp cá nhân, thêm kết quả đo lường*) (Video 2 & 3) | `interviewTurn.prompt.js` mới yêu cầu `briefFeedback` 1–2 câu chung chung | Tinh chỉnh prompt để `briefFeedback` nhận xét trực diện khâu STAR còn thiếu (đóng góp cá nhân *"tôi đã làm gì"*, độ súc tích, kết quả định lượng) và câu hỏi `FOLLOW_UP` đào sâu vào hành động cá nhân + kết quả |
| **Tự kiểm tra nhịp độ nói & từ đệm** (*"ừm", "à", "kiểu như"*, nói quá nhanh) (Video 3) | Đã có Web Speech API (`useSpeechToText`) với `elapsedSeconds`, nhưng chưa phân tích | Tính toán **Client-side (0 chi phí API)**: hiển thị **nhịp độ nói (WPM)** và **cảnh báo từ đệm** ngay trong phòng phỏng vấn khi ứng viên nhập bằng Micro |
| **Bảng chuẩn bị phỏng vấn 5 câu (STAR Prep Sheet)** để ôn nhanh 15–30 phút trước giờ G (Video 3) | `InterviewScorecardPage.jsx` mới có `idealAnswerOutline` dạng đoạn văn thuần | Thêm trường tùy chọn `starOutline` (`situation`, `task`, `action`, `result`) trên mỗi chủ đề và dựng **Bảng ôn tập STAR 5 cột** (`Chủ đề | S | T | A | R`) kèm nút Copy Markdown & tương thích In/Lưu PDF |

---

## 2. Tiêu chí Thành công (Success Criteria)

- **Tương thích ngược 100%:** Toàn bộ Scorecard cũ trong MongoDB (không có `starOutline`) vẫn hiển thị bình thường không lỗi UI hay lỗi Zod validation.
- **Định lượng diễn đạt giọng nói tức thì (0ms network):** Khi ứng viên bật Micro nói trong `InterviewRoomPage.jsx`, thanh chỉ số hiển thị đúng tốc độ nói (WPM) và đếm chính xác các từ đệm tiếng Việt/tiếng Anh.
- **Ôn tập trước phỏng vấn trong 15–30 phút:** `InterviewScorecardPage.jsx` hiển thị đầy đủ Bảng chuẩn bị STAR 5 cột cho các chủ đề đã trả lời, hỗ trợ Copy 1 chạm và In/Lưu PDF sạch sẽ.
- **Chất lượng kiểm thử:** 15/15 suites Backend Vitest PASS (kèm test mới cho `starOutline` và tương thích ngược), `oxlint` 0 lỗi/0 cảnh báo, `vite build` thành công.

---

## 3. Tech Stack & Ràng buộc Thiết kế

- **Shared Validation:** Zod (`shared/schemas/interview.schema.js`) — mọi trường mới bắt buộc dùng `.optional().nullable().default(null)`.
- **Backend AI & Scoring:** Express + `llm.gateway.js` + `interview.calculator.js` + `mock.adapter.js` — giữ nguyên công thức tính điểm xác định 3 trục BARS (`technical`, `structure`, `practical`) và hard DB guardrails.
- **Frontend UI:** React + Tailwind CSS tuân thủ `DESIGN.md` (`#FAFAFA` / `#FFFFFF` / `#09090B` / `#059669`, bo góc `2px`, không dùng màu tím/violet).
- **Speech Metrics:** Thuần JavaScript phía Client (`client/src/utils/speechMetrics.js`) — không thêm dependency bên thứ 3, không gọi LLM tốn token.

---

## 4. Thiết kế Kỹ thuật & Cấu trúc Tệp Ảnh hưởng

```text
shared/
└── schemas/
    └── interview.schema.js               # Thêm starOutlineSchema (optional/nullable/default null)

server/src/
├── ai/
│   ├── prompts/v1.0/
│   │   ├── interviewInit.prompt.js       # Lồng tình huống thực tế/áp lực vào 2–3 chủ đề dự án CV
│   │   ├── interviewTurn.prompt.js       # briefFeedback & FOLLOW_UP bám sát lỗi diễn đạt STAR
│   │   └── interviewScorecard.prompt.js  # Thêm starOutline vào JSON Schema & nhấn mạnh STAR ở trục structure
│   ├── scoring/
│   │   └── interview.calculator.js       # Map starOutline vào topicEvaluations (fallback null)
│   └── gateway/
│       └── mock.adapter.js               # Cập nhật mock INTERVIEW_SCORE trả về starOutline mẫu
└── tests/
    └── interview.unit.test.js            # Bổ sung test schema/calculator có và không có starOutline

client/src/
├── utils/
│   └── speechMetrics.js                  # [MỚI] Tính WPM & phát hiện từ đệm (vi-VN / en-US)
└── pages/
    ├── InterviewRoomPage.jsx             # Khung gợi nhớ STAR thu gọn, chèn nhanh S-T-A-R, thanh WPM & từ đệm
    └── InterviewScorecardPage.jsx        # Hiển thị STAR từng chủ đề + Bảng ôn tập STAR 5 cột (Copy/PDF)
```

---

## 5. Phân rã Tác vụ (Task Breakdown)

| ID | Tác vụ | Agent & Skill gợi ý | Phụ thuộc | INPUT → OUTPUT → VERIFY |
|---|---|---|---|---|
| **T1** | Tạo nhánh `feat/interview-course-enhancements` và thêm `starOutlineSchema` (optional, default `null`) vào `shared/schemas/interview.schema.js` | `backend-specialist` (`@clean-code`) | — | **IN:** `topicEvaluationLlmSchema` hiện tại → **OUT:** Schema chấp nhận cả payload có và không có `starOutline: { situation, task, action, result }` → **VERIFY:** Unit test parse thành công cả 2 dạng payload |
| **T2** | Nâng cấp 3 System Prompt (`interviewInit`, `interviewTurn`, `interviewScorecard`), `interview.calculator.js` và `mock.adapter.js` | `backend-specialist` (`@clean-code`, `@api-patterns`) | T1 | **IN:** 3 file prompt v1.0, calculator, mock adapter → **OUT:** Prompt tích hợp STAR (tình huống dự án, phản hồi đóng góp cá nhân/định lượng, `starOutline` 4 phần), calculator map `starOutline` an toàn, mock trả `starOutline` chuẩn → **VERIFY:** Chạy `vitest` cho `interview.unit.test.js` & `interview-engine.integration.test.js` PASS |
| **T3** | Tạo helper `client/src/utils/speechMetrics.js` phân tích tốc độ nói (WPM) & từ đệm (`ừm`, `ờ`, `à`, `kiểu như`, `thì là`, `um`, `uh`, `like`) | `frontend-specialist` (`@clean-code`) | — | **IN:** `(text, elapsedSeconds)` → **OUT:** `{ wordCount, wpm, paceStatus, fillerCount, fillerBreakdown }` → **VERIFY:** Hàm xử lý đúng chuỗi rỗng, `elapsedSeconds = 0`, văn bản tiếng Việt có dấu và song ngữ |
| **T4** | Nâng cấp `client/src/pages/InterviewRoomPage.jsx`: Khung gợi nhớ STAR thu gọn + nút chèn khung S–T–A–R + Thanh chỉ số WPM & từ đệm khi dùng Micro | `frontend-specialist` (`@frontend-design`, `@tailwind-patterns`) | T3 | **IN:** `InterviewRoomPage.jsx` + `speechMetrics.js` → **OUT:** Khung STAR thu gọn cột trái, nút chèn mẫu S–T–A–R ở composer, thanh báo WPM & từ đệm khi `usedVoice` bật (chuẩn `DESIGN.md`, bo `2px`, không màu tím) → **VERIFY:** `npm run build` & kiểm tra UI trên trình duyệt không lỗi console |
| **T5** | Nâng cấp `client/src/pages/InterviewScorecardPage.jsx`: Hiển thị dàn ý STAR 4 phần + Bảng ôn tập STAR 5 cột (`Interview Prep Sheet`) kèm Copy Markdown & In PDF | `frontend-specialist` (`@frontend-design`, `@tailwind-patterns`) | T1, T2 | **IN:** `InterviewScorecardPage.jsx` → **OUT:** Khối STAR 4 ô (fallback về `idealAnswerOutline` nếu báo cáo cũ không có `starOutline`) + Bảng tổng hợp 5 cột (`Chủ đề | S | T | A | R`) có nút Copy Markdown và in PDF gọn đẹp → **VERIFY:** Kiểm tra hiển thị cả báo cáo mới (có `starOutline`) và báo cáo cũ (không có `starOutline`) |
| **T6** | Bổ sung unit/integration test tương thích ngược cho `starOutline` và chạy toàn bộ bộ kiểm thử dự án | `test-engineer` (`@testing-patterns`, `@verify-changes`) | T2, T4, T5 | **IN:** `server/src/tests/interview.unit.test.js` → **OUT:** Test case xác nhận schema & calculator tương thích ngược 100% + toàn bộ 15 suites PASS → **VERIFY:** Xem Phase X bên dưới |

---

## 6. Rủi ro & Chiến lược Hoàn tác (Rollback)

- **Rủi ro LLM bỏ sót `starOutline` khi chạy model thật:** Đã có lớp bảo vệ `.optional().nullable().default(null)` ở Zod và fallback về `idealAnswerOutline` ở Frontend nên tuyệt đối không làm hỏng luồng chấm Scorecard.
- **Rủi ro tính sai WPM khi người dùng dừng mic lâu rồi nói tiếp:** Chỉ hiển thị chỉ số WPM khi `elapsedSeconds >= 5` và `wordCount >= 10` để tránh con số ảo gây nhiễu.
- **Rollback:** Thực hiện trên nhánh riêng `feat/interview-course-enhancements`, không thay đổi migration hay cấu trúc collection MongoDB, có thể revert sạch từng commit.

---

## 7. Phase X: Danh sách Kiểm tra Cuối cùng (Verification Checklist)

- [x] `shared/schemas/interview.schema.js` xác thực thành công cả payload Scorecard có và không có `starOutline`.
- [x] `interviewInit.prompt.js`, `interviewTurn.prompt.js`, `interviewScorecard.prompt.js` tích hợp đầy đủ nguyên lý STAR, phản hồi cụ thể (đóng góp cá nhân, ngắn gọn, định lượng) và giữ nguyên lớp chống Prompt Injection.
- [x] `InterviewRoomPage.jsx` hiển thị Khung gợi nhớ STAR thu gọn, nút chèn mẫu S–T–A–R và thanh chỉ số WPM + từ đệm khi dùng Micro.
- [x] `InterviewScorecardPage.jsx` hiển thị Bảng ôn tập STAR 5 cột (Copy Markdown + In PDF) và hoạt động mượt trên cả báo cáo cũ chưa có `starOutline`.
- [x] Tuân thủ `DESIGN.md`: không có mã màu tím/violet, giữ bo góc `2px` và bảng màu `#FAFAFA` / `#FFFFFF` / `#09090B` / `#059669`.
- [x] Backend Vitest: toàn bộ **15/15 suites PASS** (`56/56 tests`, `npm test --workspace=server`).
- [x] Lint & Build: `npm run lint:client` (`oxlint`) 0 lỗi/0 cảnh báo và Frontend `vite build` PASS.

## ✅ PHASE X COMPLETE
- Tests: ✅ 15/15 suites PASS (56/56 tests)
- Lint: ✅ `oxlint` client 0 errors / 0 warnings
- Build: ✅ `vite build` PASS
- Date: 2026-12-28
