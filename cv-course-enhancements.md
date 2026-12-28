# Kế hoạch Nâng cấp Phân hệ CV theo Khóa học LinkedIn / ASEAN Ahead (Mô-đun 4)

> **Mục tiêu:** Chuyển hóa các kỹ thuật thực chiến từ tài liệu khóa học *ASEAN Ahead / LinkedIn — Mô-đun 4 (Chương 1 & Chương 2: Quy tắc quét 6 giây, Kỹ năng chuyển đổi, Công thức Hành động – Phạm vi – Kết quả)* vào ngay luồng phân tích CV hiện có, **giữ chặt phạm vi MVP** (không mở rộng sang Cover Letter / Portfolio) và **tương thích ngược 100%** với toàn bộ dữ liệu MongoDB & 55 bài test hiện hành.
>
> **Nhánh dự kiến khi thực thi (`/create`):** `feat/cv-course-enhancements`

---

## 1. Đối chiếu Kiến thức Khóa học với Hệ thống Hiện tại

| Nguyên lý từ khóa học (Chương 1 & 2) | Hệ thống hiện tại đã có | Điểm nâng cấp mang lại giá trị rõ rệt |
|---|---|---|
| **Quy tắc quét 6 giây & Eye-Tracking F-Pattern** (Trang 2–3) | Có tiêu chí `C5 (Structure & ATS)` chung | Bổ sung nhận xét trực diện về **vùng quét 6 giây** (1/3 đầu trang, cột trái), tự động kiểm tra độ dài (`pageCount > 1` với Intern/Fresher) và gợi ý **thứ tự sắp xếp mục CV theo cấp độ** (`Intern`: Học vấn + Dự án trước; `Junior`: Kinh nghiệm + Kỹ năng trước) |
| **Kỹ năng chuyển đổi (Transferable Skills)** (Trang 4) | Chấm `C2` & `C4` theo mức độ dự án/học thuật | Tinh chỉnh Prompt `Intern`/`Fresher` nhận diện rõ kỹ năng chuyển đổi từ đồ án môn học, CLB, Hackathon, làm việc nhóm và hướng dẫn diễn đạt sang ngôn ngữ tuyển dụng CNTT |
| **Xếp hạng kinh nghiệm nổi bật nhất cho JD** (Trang 9) | Có `matchedSkills` (từ khóa đơn lẻ) | Bổ sung `topHighlights` (Top 3 điểm sáng/thành tích đắt giá nhất khớp trực tiếp JD này) để ứng viên biết **cần đưa dòng nào lên trên cùng** |
| **Công thức Hành động – Phạm vi – Kết quả (`Action + Scope + Result`) & Trung thực phỏng vấn** (Trang 9–11) | Có `RewriteSuggestionCard` với `[X%]` | Nâng cấp prompt + thẻ UI hiển thị rõ **Trước (Câu chung chung) → Sau (Hành động + Phạm vi + Kết quả)** kèm gợi ý tư duy định lượng (quy mô, tần suất, thời gian) và nhắc nhở trung thực để tự tin trả lời vòng phỏng vấn giả lập |

---

## 2. Thiết kế Kỹ thuật (Tương thích ngược 100%)

### 2.1. Shared Zod Schema (`shared/schemas/cv.schema.js`)
- Giữ nguyên toàn bộ trường bắt buộc hiện có của `cvAnalyzeLlmOutputSchema`.
- Bổ sung 2 trường **tùy chọn có giá trị mặc định** (đảm bảo dữ liệu cũ trong MongoDB & mọi test cũ không bao giờ bị vỡ):
  - `topHighlights: z.array(z.string().trim().min(5).max(240)).max(3).default([])` — tối đa 3 điểm mạnh đắt giá nhất khớp JD để đặt ở vùng quét 6 giây.
  - `sixSecondScanTip: z.string().trim().max(500).default('')` — 1 nhận xét ngắn gọn, thực chiến về cách tối ưu bố cục 6 giây đầu tiên (thứ tự mục, độ dài, cách mở đầu gạch đầu dòng).

### 2.2. Backend AI Prompt, Orchestrator & Mock Adapter
1. **`server/src/ai/prompts/v1.0/cvAnalyze.prompt.js`:**
   - Cập nhật `CV_ANALYZE_JSON_SCHEMA` thêm `topHighlights` và `sixSecondScanTip`.
   - Tinh chỉnh `buildCvAnalyzeSystemPrompt(targetLevel)`:
     - **Transferable Skills (`C2` & `C4`):** Với `Intern`/`Fresher`, chủ động ghi nhận kỹ năng chuyển đổi từ đồ án, CLB, Hackathon (phối hợp nhóm, giải quyết sự cố, thiết kế hệ thống nhỏ) thay vì trừ điểm máy móc vì chưa có kinh nghiệm công ty.
     - **6-Second Scan (`C5` & `sixSecondScanTip`):** Đánh giá khả năng quét nhanh trong 6 giây theo mẫu chữ F, nhận xét thứ tự mục ưu tiên theo `targetLevel` và độ súc tích gạch đầu dòng.
     - **Action + Scope + Result (`rewriteSuggestions`):** Ép mỗi gợi ý viết lại tuân theo công thức **Hành động (đã làm gì) + Phạm vi (quy mô bao nhiêu) + Kết quả (thay đổi gì)**, gói gọn súc tích, dùng biến giữ chỗ `[X%]`, `[N người dùng]` khi thiếu số liệu gốc và nhắc ứng viên chỉ giữ thông tin thật có thể bảo vệ trong phỏng vấn.
     - **Top 3 điểm sáng (`topHighlights`):** Rút ra 2–3 điểm mạnh/dự án khớp JD nhất để ứng viên đẩy lên 1/3 đầu CV.
2. **`server/src/ai/orchestrators/cv.orchestrator.js`:** Lưu kèm `topHighlights` và `sixSecondScanTip` vào `EvaluationReport.cvAnalysis`.
3. **`server/src/ai/gateway/mock.adapter.js`:** Cập nhật phản hồi mock `CV_ANALYZE` trả về `topHighlights` và `sixSecondScanTip` mẫu chuẩn để toàn bộ test tự động kiểm chứng luôn 2 trường mới.

### 2.3. Frontend UI (`DESIGN.md` Compliant — `#FAFAFA` / `#FFFFFF` / `#09090B` / `#059669`, bo góc `2px`)
1. **`client/src/pages/CvReportPage.jsx`:**
   - Thêm khối **"Góc nhìn HR 6 giây & Điểm sáng cần đẩy lên đầu"** (chỉ hiện các phần có dữ liệu, vẫn hoạt động mượt trên báo cáo cũ chưa có `topHighlights`):
     - Hiển thị Top 3 điểm sáng (`topHighlights`) khớp JD.
     - Hiển thị lời khuyên quét 6 giây từ AI (`sixSecondScanTip`).
     - Hiển thị **Gợi ý thứ tự bố cục chuẩn theo cấp độ** (`Intern`: Tiêu đề → Học vấn → Dự án nổi bật → Kỹ năng; `Fresher`: Tiêu đề → Kỹ năng → Dự án → Kinh nghiệm/Thực tập → Học vấn; `Junior`: Tiêu đề → Tóm tắt → Kinh nghiệm → Kỹ năng → Dự án → Học vấn) kèm kiểm tra nhanh độ dài trang (`cv.extractionMeta.pageCount > 1` với `Intern`/`Fresher` → cảnh báo nên rút gọn về 1 trang).
2. **`client/src/components/RewriteSuggestionCard.jsx`:**
   - Nâng cấp nhãn so sánh trực quan **Trước (Câu gốc chung chung)** → **Sau (Công thức Hành động + Phạm vi + Kết quả)**.
   - Thêm 1 dòng hướng dẫn tư duy định lượng ngắn gọn ngay cạnh các ô nhập biến giữ chỗ `[X%]` (*"Tư duy định lượng: bao nhiêu người/API, mất bao lâu, giảm từ mấy ms xuống mấy ms — chỉ điền số liệu thật bạn tự tin giải thích khi phỏng vấn."*).

---

## 3. Phân rã Tác vụ & Thứ tự Thực thi (Khi chạy `/create`)

| Bước | Nội dung | Tệp ảnh hưởng | Tiêu chí hoàn thành |
|---|---|---|---|
| **1** | Tạo nhánh `feat/cv-course-enhancements` và cập nhật Zod schema (`topHighlights`, `sixSecondScanTip` có `.default`) | `shared/schemas/cv.schema.js` | Tương thích ngược 100% với payload cũ và mới |
| **2** | Nâng cấp System Prompt `CV_ANALYZE`, `cv.orchestrator.js` và `mock.adapter.js` | `server/src/ai/prompts/v1.0/cvAnalyze.prompt.js`, `server/src/ai/orchestrators/cv.orchestrator.js`, `server/src/ai/gateway/mock.adapter.js` | Prompt phản ánh đúng 4 nguyên lý khóa học, không phá vỡ JSON Schema hay chống Prompt Injection |
| **3** | Nâng cấp UI `CvReportPage.jsx` (khối Quét 6 giây + Thứ tự mục theo cấp độ + cảnh báo 1 trang) & `RewriteSuggestionCard.jsx` (Trước → Sau Action–Scope–Result) | `client/src/pages/CvReportPage.jsx`, `client/src/components/RewriteSuggestionCard.jsx` | Chuẩn `DESIGN.md`, hoạt động sạch trên cả báo cáo cũ lẫn báo cáo mới |
| **4** | Thêm test tương thích ngược & chạy lại toàn bộ 15 suites Backend Vitest + `oxlint` + `vite build` | `server/src/tests/cv-pipeline.integration.test.js` | 15/15 suites PASS (≥ 55 tests), `oxlint` 0 lỗi/0 cảnh báo, `vite build` PASS |

---

## 4. Danh sách Kiểm tra Cuối cùng (Phase X Checklist)

- [ ] `shared/schemas/cv.schema.js` xác thực thành công cả payload có và không có `topHighlights` / `sixSecondScanTip`.
- [ ] `cvAnalyze.prompt.js` tích hợp đầy đủ: Transferable Skills (`Intern`/`Fresher`), Quét 6 giây (`C5`), Top 3 điểm sáng (`topHighlights`), và công thức `Hành động + Phạm vi + Kết quả` không bịa số liệu.
- [ ] `CvReportPage.jsx` hiển thị khối **Góc nhìn HR 6 giây & Điểm sáng**, gợi ý thứ tự mục theo `targetLevel`, cảnh báo khi `pageCount > 1` ở mức `Intern`/`Fresher`, không bị vỡ trên báo cáo cũ.
- [ ] `RewriteSuggestionCard.jsx` hiển thị rõ **Trước → Sau (Hành động + Phạm vi + Kết quả)** cùng nhắc nhở trung thực khi điền `[X%]`.
- [ ] Toàn bộ **15 suites Backend Vitest** PASS 100%, `oxlint` 0 warnings/0 errors, `vite build` PASS.
