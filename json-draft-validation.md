# Kế hoạch: Kiểm tra JSON tức thì & Việt hóa lỗi trên CV Draft Editor (TC_013)

## Overview
Hiện tại ở màn hình `/cvs/:id/draft` (tab **JSON nhanh**), `CvDraftEditorPage.jsx` chỉ kiểm tra JSON khi người dùng bấm nút **Kiểm tra & Áp dụng JSON** (hoặc **Lưu nháp**), không cảnh báo lỗi ngay khi gõ, không khóa nút áp dụng, và hiển thị nguyên văn thông báo lỗi tiếng Anh từ `JSON.parse()` / Zod.

Kế hoạch này bổ sung kiểm tra cú pháp JSON + lược đồ Zod **tức thì (realtime)** ngay khi người dùng chỉnh sửa, Việt hóa toàn bộ thông báo lỗi kèm vị trí dòng/cột dễ hiểu, và khóa các nút hành động khi JSON không hợp lệ để đáp ứng đầy đủ **TC_013**.

## Project Type
**WEB** (React 19 + Vite + Tailwind CSS v4 + Zod shared schema)

## Success Criteria
- [ ] Xóa 1 dấu ngoặc nhọn `}` (hoặc tạo bất kỳ lỗi cú pháp JSON nào) trong tab **JSON nhanh** → cảnh báo lỗi **tiếng Việt** kèm vị trí dòng/cột xuất hiện **ngay lập tức** (không cần bấm nút).
- [ ] Khi JSON đang lỗi cú pháp hoặc sai lược đồ Zod:
  - Nút **Kiểm tra & Áp dụng JSON** bị khóa (`disabled`) với giao diện rõ ràng.
  - Nút **Lưu nháp** và **Xác nhận & Phân tích** cũng bị khóa khi đang ở tab **JSON nhanh** có lỗi.
  - Viền `textarea` đổi màu đỏ báo lỗi (`border-[#DC2626]`) và gắn `aria-invalid="true"`.
- [ ] Lỗi lược đồ Zod (sai kiểu dữ liệu, thiếu tên dự án/công ty/trường, mảng vượt giới hạn...) được dịch sang **tiếng Việt** kèm tên trường dễ hiểu.
- [ ] Khi sửa lại JSON hợp lệ → cảnh báo tự biến mất ngay lập tức, các nút được mở khóa lại, chuyển về chế độ Biểu mẫu và bấm **Lưu nháp** hiển thị thông báo xanh *"Đã lưu bản nháp lên máy chủ (không tốn Quota)."* và không trừ Quota CV.
- [ ] `npm run lint` và `npm run build` trong `client/` đều pass không lỗi.

## Tech Stack
- **React 19 (`useMemo`)**: Tính toán kết quả validate JSON + Zod tức thì mỗi khi `rawJsonText` thay đổi (không cần thêm thư viện ngoài, độ trễ < 1ms với JSON CV kích thước vài KB).
- **Zod (`@cv-ai/shared/schemas/cv.schema.js`)**: Tái sử dụng trực tiếp `parsedCvDataSchema` để đồng bộ validation giữa client và server.
- **Pure JS utility (`client/src/utils/jsonDraftValidator.js`)**: Tách riêng logic parse, tính dòng/cột, và dịch lỗi JSON/Zod sang tiếng Việt để dễ bảo trì và kiểm thử đơn vị bằng Node.

## File Structure
```text
client/src/
├── utils/
│   └── jsonDraftValidator.js      # [NEW] Helper validate JSON + Zod & Việt hóa thông báo lỗi
└── pages/
    └── CvDraftEditorPage.jsx      # [MODIFY] Gắn realtime validation, disable buttons, UI error state
```

## Task Breakdown

| Task ID | Name | Agent | Skills | Priority | Dependencies |
|---------|------|-------|--------|----------|--------------|
| T1 | Tạo bộ kiểm tra & Việt hóa lỗi JSON/Zod | `frontend-specialist` | `clean-code` | P1 | None |
| T2 | Tích hợp realtime validation & khóa nút vào `CvDraftEditorPage` | `frontend-specialist` | `frontend-design`, `clean-code` | P1 | T1 |
| T3 | Kiểm thử unit cho các tình huống lỗi JSON/Zod tiếng Việt | `test-engineer` | `verify-changes` | P2 | T1 |
| T4 | Xác minh Lint, Build và luồng TC_013 trên trình duyệt | `frontend-specialist` | `lint-and-validate`, `verify-changes` | P2 | T2, T3 |

### Chi tiết từng Task (INPUT → OUTPUT → VERIFY)

- [x] **T1 — Tạo `client/src/utils/jsonDraftValidator.js`**
  - **INPUT:** Chuỗi `rawJsonText` từ ô nhập JSON và `parsedCvDataSchema` từ `@cv-ai/shared/schemas/cv.schema.js`.
  - **OUTPUT:** Export hàm `validateCvDraftJson(rawText)` trả về `{ valid: true, data }` hoặc `{ valid: false, errorType: 'syntax' | 'schema', message: string }`:
    - Bắt lỗi `JSON.parse()` và tách vị trí `line`/`column` (từ chuỗi `(line X column Y)` của V8 hoặc tự tính từ `at position N` trên chuỗi nguồn).
    - Ánh xạ các mẫu lỗi `JSON.parse` phổ biến sang tiếng Việt dễ đọc:
      - `Expected ',' or '}'` → *"Thiếu dấu phẩy `,` hoặc dấu ngoặc nhọn đóng `}` sau giá trị thuộc tính."*
      - `Expected ',' or ']'` → *"Thiếu dấu phẩy `,` hoặc dấu ngoặc vuông đóng `]` trong danh sách."*
      - `Expected property name or '}'` → *"Thiếu tên thuộc tính (đặt trong dấu ngoặc kép) hoặc thừa dấu phẩy trước `}`."*
      - `Expected ':' after property name` → *"Thiếu dấu hai chấm `:` sau tên thuộc tính."*
      - `Unterminated string` → *"Chuỗi ký tự chưa được đóng dấu ngoặc kép `"`."*
      - `Unexpected end of JSON input` → *"Nội dung JSON bị thiếu dấu đóng ngoặc `}` hoặc `]` ở cuối."*
      - `Unexpected token` / `is not valid JSON` → *"Ký tự không hợp lệ trong cú pháp JSON."*
      - Fallback mặc định tiếng Việt nếu gặp biến thể trình duyệt khác (không bao giờ lộ raw tiếng Anh).
    - Ánh xạ lỗi Zod (`safeParse`) sang tiếng Việt dễ đọc (giữ nguyên các message tiếng Việt đã khai báo trong `cv.schema.js`, dịch các lỗi mặc định như `invalid_type`, `too_small`, `too_big`, đồng thời đổi tên trường `summary`, `skills`, `projects`, `experiences`, `education`, `name`, `school`, `company`, `highlights`, `techStack` sang tiếng Việt).
  - **VERIFY:** Chạy script Node kiểm tra với các chuỗi JSON lỗi (thiếu `}`, thiếu `,`, thừa `,`, sai kiểu `skills: "Redis"`, tên dự án rỗng) — tất cả đều trả `valid: false` với chuỗi `message` hoàn toàn tiếng Việt kèm dòng/cột (nếu lỗi cú pháp).

- [x] **T2 — Cập nhật `client/src/pages/CvDraftEditorPage.jsx`**
  - **INPUT:** `client/src/pages/CvDraftEditorPage.jsx` và `validateCvDraftJson` từ T1.
  - **OUTPUT:**
    - Dùng `useMemo(() => (editorMode === 'json' ? validateCvDraftJson(rawJsonText) : null), [editorMode, rawJsonText])` để kiểm tra tức thì mỗi khi gõ.
    - Xác định `activeJsonError = editorMode === 'json' && jsonValidation && !jsonValidation.valid ? jsonValidation.message : null` và `hasJsonError = Boolean(activeJsonError)`.
    - Hiển thị banner lỗi màu đỏ ngay lập tức khi `activeJsonError` tồn tại (`role="alert"`), đổi viền `textarea` sang đỏ (`border-[#DC2626]`) và thêm `aria-invalid={hasJsonError}`.
    - Khóa nút **Kiểm tra & Áp dụng JSON** (`disabled={hasJsonError}`) với style `disabled:cursor-not-allowed disabled:opacity-50`.
    - Khóa nút **Lưu nháp** (`disabled={isSaving || isAnalyzing || hasJsonError}`) và **Xác nhận & Phân tích** (`disabled={isAnalyzing || remainingCvQuota <= 0 || hasJsonError}`) khi đang ở tab JSON có lỗi.
    - Khi đang ở tab JSON hợp lệ và bấm **Lưu nháp** / **Xác nhận & Phân tích**, đảm bảo dữ liệu hợp lệ mới nhất được áp dụng đồng bộ trước khi gọi API (tránh gửi `parsedData` cũ).
    - Nút chuyển về **Biểu mẫu trực quan** giữ cơ chế chặn chuyển tab nếu JSON đang lỗi (banner lỗi đã hiện sẵn).
  - **VERIFY:** Mở `/cvs/:id/draft` → chuyển tab **JSON nhanh** → xóa 1 dấu `}` → thấy cảnh báo tiếng Việt kèm dòng/cột hiện ngay, 3 nút bị khóa; gõ lại `}` → cảnh báo biến mất, các nút mở lại; chuyển về Biểu mẫu & bấm **Lưu nháp** → toast xanh và Quota không đổi.

- [x] **T3 — Kiểm thử đơn vị cho `jsonDraftValidator.js`**
  - **INPUT:** `client/src/utils/jsonDraftValidator.js`.
  - **OUTPUT:** Chạy kiểm thử nhanh bằng Node (`node --input-type=module`) cho tối thiểu 8 case: JSON hợp lệ, thiếu `}`, thiếu `]`, thiếu `,`, thừa dấu phẩy cuối, chuỗi chưa đóng `"`, sai kiểu `skills` (string thay vì array), `projects[0].name` rỗng.
  - **VERIFY:** Tất cả 8/8 assertions pass, không có chuỗi lỗi tiếng Anh nào lọt ra ngoài.

- [x] **T4 — Verification & Build**
  - **INPUT:** Toàn bộ thay đổi trong `client/`.
  - **OUTPUT:** Kết quả lint, build và kiểm thử thủ công theo TC_013.
  - **VERIFY:** Chạy `npm run lint` và `npm run build` trong `client/` đều exit code 0.

## Phase X: Verification Checklist
- [x] `npm --prefix client run lint` pass không lỗi/cảnh báo mới (0 warnings, 0 errors)
- [x] `npm --prefix client run build` thành công (`vite build` 937ms)
- [x] Kiểm thử unit `validateCvDraftJson` với đầy đủ case lỗi cú pháp & Zod (10/10 pass, 100% tiếng Việt)
- [ ] Xác minh thực tế TC_013 trên trình duyệt:
  - [ ] Step 1: Thêm kỹ năng `Redis` & sửa mô tả dự án ở biểu mẫu
  - [ ] Step 2: Sang tab **JSON nhanh**, xóa 1 dấu `}` → hiển thị cảnh báo tiếng Việt ngay lập tức kèm dòng/cột & khóa nút **Kiểm tra & Áp dụng JSON** (cùng **Lưu nháp**, **Xác nhận & Phân tích**)
  - [ ] Step 3: Sửa lại JSON hợp lệ → cảnh báo mất, quay về biểu mẫu & bấm **Lưu nháp** → toast xanh *"Đã lưu bản nháp lên máy chủ (không tốn Quota)."* và Quota CV trên Header không bị trừ
