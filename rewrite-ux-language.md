# Kế hoạch: Tối ưu UI/UX điền biến giữ chỗ & Giữ ngôn ngữ gốc cho Gợi ý viết lại CV

## Overview
Trên màn hình báo cáo phân tích CV (`/cvs/:id/report`), phần **Gợi ý viết lại theo công thức Hành động – Phạm vi – Kết quả (XYZ)** hiện có 2 vấn đề lớn ảnh hưởng trải nghiệm sử dụng thực tế:
1. **UI/UX phần điền nhanh số liệu thay biến giữ chỗ (`RewriteSuggestionCard.jsx`)**: Layout đang chia 2 cột (`sm:grid-cols-2`) với nhãn token `shrink-0` nằm cùng hàng ngang khiến ô `<input>` bị bóp hẹp (~20px khi token dài), khó quan sát con trỏ/giá trị đang nhập và không có nút xóa nhanh.
2. **Ngôn ngữ & quy chuẩn biến giữ chỗ của AI (`cvAnalyze.prompt.js`)**: Quy tắc số 7 đang ép toàn bộ gợi ý sang tiếng Việt, khiến `suggestedBullet` của CV tiếng Anh bị dịch sang tiếng Việt (không thể copy-paste trực tiếp vào CV); đồng thời AI đôi khi sinh ngoặc vuông dạng câu nhắc dài (`[nếu đúng với trải nghiệm thực tế]`) thay vì biến số liệu ngắn gọn.

## Project Type
**WEB (Full-stack: React 19 Frontend + Node.js AI Orchestration Prompt)**

## Success Criteria
- [ ] Mỗi biến giữ chỗ trong `RewriteSuggestionCard` hiển thị **full-width** (nhãn token ở trên kèm trạng thái *Chưa điền* / *Đã thay thế*, ô nhập rộng 100% ở dưới, dễ thấy con trỏ và nội dung đang gõ).
- [ ] Mỗi ô nhập có nút **Xóa (`×`)** rõ ràng khi đã có dữ liệu (và nút *Xóa tất cả* khi có nhiều hơn 1 biến đã điền).
- [ ] Bấm trực tiếp vào chip biến giữ chỗ màu vàng/xanh trong câu gợi ý phía trên sẽ tự động `focus()` (và chọn sẵn) đúng ô nhập tương ứng bên dưới, đồng thời làm nổi bật ô đang chọn.
- [ ] Prompt `buildCvAnalyzeSystemPrompt` quy định rõ:
  - `suggestedBullet` (và biến giữ chỗ `[...]`) **giữ đúng ngôn ngữ của CV gốc** (CV tiếng Anh → viết lại tiếng Anh; CV tiếng Việt → viết lại tiếng Việt).
  - Các trường phân tích/giải thích (`cvSummary`, `jdSummary`, `criteriaScores.evidence`, `criteriaScores.feedback`, `placeholdersNote`, `topHighlights`, `sixSecondScanTip`) vẫn giữ **tiếng Việt** tự nhiên.
  - Biến giữ chỗ `[...]` chỉ dùng cho **số liệu định lượng ngắn gọn** (VD: `[X%]`, `[N endpoints]`, `[M ms]`, `[K users]`), nghiêm cấm đặt câu giải thích/điều kiện dài trong dấu ngoặc vuông.
- [ ] `npm --prefix client run lint`, `npm --prefix client run build` và test liên quan ở `server/` đều pass.

## Tech Stack
- **Frontend (`client`)**: React 19 (`useRef`, `useState`, `useMemo`), Tailwind CSS v4, `@phosphor-icons/react` (`X` icon).
- **AI Prompt (`server`)**: `server/src/ai/prompts/v1.0/cvAnalyze.prompt.js` (Structured Output JSON schema giữ nguyên, không phá vỡ tương thích ngược với các báo cáo đã lưu).

## File Structure
```text
client/src/components/
└── RewriteSuggestionCard.jsx          # [MODIFY] Full-width stacked placeholder inputs, clear button, click-to-focus

server/src/ai/prompts/v1.0/
└── cvAnalyze.prompt.js                # [MODIFY] Preserve CV language for suggestedBullet + strict metric-only placeholders
```

## Task Breakdown

| Task ID | Name | Agent | Skills | Priority | Dependencies |
|---------|------|-------|--------|----------|--------------|
| T1 | Nâng cấp UI/UX khối điền biến giữ chỗ trong `RewriteSuggestionCard.jsx` | `frontend-specialist` | `frontend-design`, `clean-code` | P1 | None |
| T2 | Cập nhật prompt giữ ngôn ngữ gốc & chuẩn hóa biến giữ chỗ trong `cvAnalyze.prompt.js` | `backend-specialist` | `clean-code` | P1 | None |
| T3 | Xác minh Lint, Build (client) và kiểm thử prompt/tests (server) | `frontend-specialist` | `lint-and-validate`, `verify-changes` | P2 | T1, T2 |

### Chi tiết từng Task (INPUT → OUTPUT → VERIFY)

- [x] **T1 — Nâng cấp `client/src/components/RewriteSuggestionCard.jsx`**
  - **INPUT:** `RewriteSuggestionCard.jsx` hiện tại (`sm:grid-cols-2`, không có nút xóa, `<mark>` tĩnh).
  - **OUTPUT:**
    - Đổi phần render biến giữ chỗ trong câu `SAU` thành nút inline tương tác (`<button type="button">` giữ style highlight vàng/xanh, thêm `cursor-pointer`, `title="Nhấn để nhập giá trị thay thế"` và ring nhấn mạnh khi đang focus đúng token đó).
    - Dùng `useRef({})` lưu map `inputRefs.current[token]` và `activeToken` state để khi bấm vào biến ở câu trên sẽ focus trực tiếp xuống ô nhập bên dưới.
    - Đổi danh sách ô nhập sang **1 cột full-width (`space-y-2.5`)**:
      - Dòng trên: chip token (`break-words` thay vì `shrink-0` ép chiều rộng) + nhãn trạng thái nhỏ bên phải (*Đã thay thế* màu xanh / *Chưa điền* màu xám).
      - Dòng dưới: `<input type="text">` rộng `w-full`, padding thoáng (`px-3 py-2 text-sm`), `caret-[#059669]`, placeholder rõ ràng (*"Nhập số liệu thật (VD: 40%, 12 endpoints, 35ms)..."*), kèm nút **Xóa (`×`)** (`aria-label="Xóa giá trị cho ..."`) đặt gọn bên phải ô nhập khi ô có nội dung.
      - Nếu có từ 2 biến đã điền trở lên, hiển thị thêm nút nhỏ **"Xóa tất cả"** ở góc phải tiêu đề khối điền nhanh.
  - **VERIFY:** Chạy `npm --prefix client run lint && npm --prefix client run build` pass; kiểm tra hiển thị với cả token ngắn (`[X%]`) lẫn token dài (`[nếu đúng với trải nghiệm thực tế]` từ các báo cáo cũ trong DB) — ô nhập luôn rộng 100%, rõ con trỏ, xóa được ngay bằng 1 click.

- [x] **T2 — Cập nhật `server/src/ai/prompts/v1.0/cvAnalyze.prompt.js`**
  - **INPUT:** `buildCvAnalyzeSystemPrompt(targetLevel)` (quy tắc #4 và #7).
  - **OUTPUT:**
    - Cập nhật **Quy tắc #4**:
      - Yêu cầu rõ `suggestedBullet` **BẮT BUỘC giữ đúng ngôn ngữ của CV gốc** (`originalBullet` / `<candidate_cv_data>`): nếu CV gốc viết bằng tiếng Anh thì `suggestedBullet` và các biến giữ chỗ phải viết bằng **tiếng Anh** chuyên nghiệp, súc tích để ứng viên sao chép dán thẳng vào CV; nếu CV gốc viết bằng tiếng Việt thì viết bằng tiếng Việt.
      - Siết quy chuẩn biến giữ chỗ `[...]`: CHỈ dùng ngoặc vuông cho **số liệu định lượng ngắn gọn** (tối đa 2–4 từ theo đúng ngôn ngữ CV, VD: `[X%]`, `[N endpoints]`, `[M ms]`, `[K users]` cho CV tiếng Anh; `[X%]`, `[N người dùng]`, `[M ms]` cho CV tiếng Việt). **CẤM** đặt câu điều kiện, ghi chú hoặc lời nhắc dài trong dấu ngoặc vuông (như `[nếu đúng với trải nghiệm thực tế]`, `[if applicable]`) — mọi lưu ý trung thực phải đặt trong `placeholdersNote`.
    - Cập nhật **Quy tắc #7**:
      - Nêu rõ toàn bộ `cvSummary`, `jdSummary`, `criteriaScores` (`evidence`, `feedback`), `placeholdersNote`, `topHighlights`, `sixSecondScanTip` viết bằng **tiếng Việt** tự nhiên (giữ nguyên thuật ngữ CNTT tiếng Anh); **RIÊNG** `originalBullet` trích nguyên văn từ CV và `suggestedBullet` giữ đúng ngôn ngữ của CV gốc.
  - **VERIFY:** Kiểm tra nội dung output của `buildCvAnalyzeSystemPrompt('Intern')` bằng Node (chứa đầy đủ chỉ thị ngôn ngữ và quy chuẩn placeholder) và chạy test suite hiện có của `server/`.

- [x] **T3 — Verification & Build**
  - **INPUT:** Toàn bộ thay đổi tại `client/` và `server/`.
  - **OUTPUT:** Xác nhận không lỗi lint, build frontend thành công, test backend pass.
  - **VERIFY:** Chạy `npm --prefix client run lint`, `npm --prefix client run build`, và kiểm tra `server` prompt/tests.

## Phase X: Verification Checklist
- [x] `npm --prefix client run lint` pass (0 warnings, 0 errors)
- [x] `npm --prefix client run build` thành công (`vite build` 795ms)
- [x] Kiểm tra output `buildCvAnalyzeSystemPrompt` có đủ quy tắc ngôn ngữ & placeholder ngắn (`PROMPT_CHECK_PASSED`)
- [ ] Kiểm tra thực tế trên UI `/cvs/:id/report`:
  - [ ] Báo cáo cũ có token dài: ô nhập rộng 100%, rõ con trỏ, có nút `×` xóa nhanh, click biến ở câu trên tự focus ô dưới
  - [ ] Phân tích lại 1 CV tiếng Anh mới: `suggestedBullet` viết bằng tiếng Anh chuẩn XYZ, biến giữ chỗ ngắn gọn dạng `[X%]` / `[N users]`, còn `Lưu ý trung thực` và nhận xét vẫn là tiếng Việt
