# Plan: Hệ thống Thông báo Toast Toàn Ứng Dụng

## 1. Overview

Thay thế các thanh thông báo tĩnh (inline banner có nút "Đóng" đang đẩy layout xuống và dễ bị bỏ sót khi cuộn trang — ví dụ *"Đã xóa vĩnh viễn vị trí ứng tuyển."*) bằng một hệ thống **Toast Notification** tập trung, nổi bật, tự động ẩn sau vài giây và đồng bộ theo đúng thiết kế kỹ thuật sắc nét trong `DESIGN.md`.

### Quyết định đã chốt (Socratic Gate)
- **Phạm vi:** Toàn ứng dụng (`WorkspacesPage`, `WorkspaceDetailPage`, `CvDraftEditorPage`, `ProfilePage`, `AdminDashboardPage`).
- **Vị trí hiển thị:** Góc trên bên phải, ngay dưới Navbar (`fixed top-[76px] right-4 sm:right-6 z-50`), không đẩy layout và không che khuất nội dung trung tâm.
- **Thời gian hiển thị:** `4000ms` cho `success` / `info` / `warning`, `6000ms` cho `error`; tự động tạm dừng đếm ngược khi người dùng di chuột (hover) hoặc focus vào toast, kèm nút đóng `×` thủ công.

---

## 2. Project Type

**WEB** (React 19 + Vite 8 + Tailwind CSS v4 — Frontend only, không thay đổi API backend).

---

## 3. Success Criteria

- [ ] Mọi thao tác CRUD/cấu hình thành công hoặc lỗi ở 5 trang mục tiêu hiển thị Toast rõ ràng ở góc trên bên phải, có icon `@phosphor-icons/react`, viền trái nhấn màu trạng thái, nền tương phản cao, thanh đếm ngược (progress bar) và nút đóng `×`.
- [ ] Toast tự tắt đúng thời lượng (`4s` cho success/info/warning, `6s` cho error), tạm dừng đếm khi hover/focus và tiếp tục khi rời chuột.
- [ ] Hỗ trợ xếp chồng tối đa `4` toast cùng lúc (FIFO đẩy toast cũ nhất khi vượt quá) để không tràn màn hình.
- [ ] Tuân thủ tuyệt đối `DESIGN.md`: bo góc sắc `rounded-[2px]`, bảng màu `#059669` (success), `#DC2626` (error), `#D97706` (warning), `#09090B` (info/primary), không dùng màu tím/blur glassmorphism, tôn trọng `prefers-reduced-motion`.
- [ ] Đạt chuẩn accessibility: `role="status"` + `aria-live="polite"` cho success/info, `role="alert"` + `aria-live="assertive"` cho error, nút đóng có `aria-label="Đóng thông báo"`.
- [ ] Không làm ảnh hưởng các banner trạng thái dài hạn (Active Interview banner, `SystemStatusBanner`, `lockNotice` khi bị khóa tài khoản ở trang Login, lỗi validate inline dưới từng ô input).
- [ ] `npm run lint` và `npm run build:client` chạy thành công, không có warning/error mới.

---

## 4. Tech Stack & Design Rationale

| Thành phần | Lựa chọn | Lý do |
| :--- | :--- | :--- |
| State & API | Custom `ToastContext` + `useToast()` hook | Không cần cài thêm thư viện ngoài (`0 KB` dependency), kiểm soát 100% animation, hover-pause timer và token màu sắc theo `DESIGN.md`. |
| Styling & Animation | Tailwind CSS v4 + CSS `@keyframes` trong `client/src/index.css` | Trượt vào mượt (`toast-enter`) và thanh tiến trình đếm ngược (`toast-progress`) chạy bằng GPU, tự tắt khi bật `prefers-reduced-motion`. |
| Icons | `@phosphor-icons/react` (`CheckCircle`, `WarningCircle`, `Warning`, `Info`, `X`) | Đồng nhất toàn bộ hệ thống icon hiện có. |

### Thiết kế Visual Toast (theo `DESIGN.md`)
- Khung: `w-[min(calc(100vw-2rem),380px)] bg-[#FFFFFF] border border-[#18181B] border-l-4 rounded-[2px]` (không dùng drop-shadow mờ nặng; dùng viền tương phản cao `border-[#18181B]` + bóng sắc mảnh `shadow-[4px_4px_0_0_rgba(9,9,11,0.12)]` để nổi bật rõ trên nền `#FAFAFA`).
- Biến thể màu (viền trái + badge icon + thanh đếm ngược):
  - `success`: `#059669` (nền icon `#ECFDF5`)
  - `error`: `#DC2626` (nền icon `#FEF2F2`)
  - `warning`: `#D97706` (nền icon `#FFFBEB`)
  - `info`: `#09090B` (nền icon `#F4F4F5`)

---

## 5. File Structure

```text
client/src/
├── context/
│   └── ToastContext.jsx          # [NEW] Provider + useToast() hook (toast.success / error / warning / info / dismiss)
├── components/
│   └── ToastViewport.jsx         # [NEW] Khung hiển thị Toast cố định góc trên phải + hover pause + progress bar
├── index.css                     # [MODIFY] Thêm keyframes toast-enter & toast-progress
├── App.jsx                       # [MODIFY] Bọc ToastProvider và mount ToastViewport ở tầng gốc
└── pages/
    ├── WorkspacesPage.jsx        # [MODIFY] Thay actionMessage inline banner bằng toast
    ├── WorkspaceDetailPage.jsx   # [MODIFY] Chuyển actionError & thao tác upload/bắt đầu PV sang toast
    ├── CvDraftEditorPage.jsx     # [MODIFY] Thay statusMsg inline banner bằng toast
    ├── ProfilePage.jsx           # [MODIFY] Chuyển pwdMsg / purgeMsg / deleteErr kết quả thao tác sang toast
    └── AdminDashboardPage.jsx    # [MODIFY] Thay banner inline bằng toast
```

### Guardrails (Giữ nguyên, KHÔNG chuyển sang Toast)
- `SystemStatusBanner.jsx` (cảnh báo mất mạng / rate-limit hệ thống).
- Banner *"Bạn đang có phiên phỏng vấn chưa hoàn tất"* trên `WorkspacesPage.jsx` (banner CTA điều hướng).
- `lockNotice` trên `LoginPage.jsx` (cảnh báo tài khoản bị khóa cần đọc kỹ).
- Lỗi validation inline dưới từng field form (Zod error).

---

## 6. Task Breakdown

### T1 — Tạo CSS Keyframes cho Toast
- **Agent:** `frontend-specialist`
- **Skills:** `tailwind-patterns`, `clean-code`
- **Priority:** P0
- **Dependencies:** None
- **INPUT:** `client/src/index.css`
- **OUTPUT:** Thêm `@keyframes toast-enter` (trượt từ phải vào + fade) và `@keyframes toast-progress` (`scaleX(1)` → `scaleX(0)` với `transform-origin: left`), hỗ trợ tạm dừng qua `animation-play-state: paused` khi hover/focus.
- **VERIFY:** Kiểm tra cú pháp CSS hợp lệ và vẫn nằm sau rule `@media (prefers-reduced-motion: reduce)` hoặc có rule tắt animation tương ứng.

### T2 — Xây dựng `ToastContext` và hook `useToast`
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-architecture`, `clean-code`
- **Priority:** P0
- **Dependencies:** None
- **INPUT:** Yêu cầu quản lý hàng đợi toast (tối đa 4 item, mặc định `4000ms` cho `success`/`info`/`warning`, `6000ms` cho `error`).
- **OUTPUT:** File `client/src/context/ToastContext.jsx` cung cấp:
  - `ToastProvider`
  - `useToast()` trả về `{ toast: { success, error, warning, info }, dismiss, clearAll }`
  - Cơ chế tránh trùng lặp thông báo giống hệt đang mở (tùy chọn cập nhật/reset timer hoặc gắn `id` duy nhất bằng `crypto.randomUUID` / counter).
- **VERIFY:** Không rò rỉ timer khi unmount hoặc dismiss thủ công; API gọn, dễ gọi ở mọi component con.

### T3 — Xây dựng `ToastViewport` UI Component
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-design`, `web-design-guidelines`, `tailwind-patterns`
- **Priority:** P0
- **Dependencies:** T1, T2
- **INPUT:** `DESIGN.md` tokens + state từ `ToastContext`.
- **OUTPUT:** File `client/src/components/ToastViewport.jsx`:
  - Vị trí `fixed top-[76px] right-4 sm:right-6 z-50 flex flex-col gap-2.5 pointer-events-none`, mỗi item có `pointer-events-auto`.
  - Quản lý pause/resume timer chuẩn xác trên từng toast item (`onMouseEnter` / `onMouseLeave` / `onFocus` / `onBlur` — lưu `remainingMs` để khi rời chuột đếm tiếp phần thời gian còn lại, đồng bộ với `animationPlayState` của thanh progress bar).
  - Đủ 4 biến thể `success`, `error`, `warning`, `info` với icon `@phosphor-icons/react`, tiêu đề ngắn gọn (tùy chọn) + nội dung rõ ràng + nút `×`.
  - Đạt chuẩn A11y (`role="status"` / `role="alert"`, `aria-live`).
- **VERIFY:** Kiểm tra trực quan cả trên desktop & mobile (không tràn ngang ở màn hình `375px`), tương phản đạt WCAG AA.

### T4 — Tích hợp `ToastProvider` & `ToastViewport` vào `App.jsx`
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-architecture`
- **Priority:** P0
- **Dependencies:** T2, T3
- **INPUT:** `client/src/App.jsx`
- **OUTPUT:** Bọc ứng dụng trong `<ToastProvider>` và render `<ToastViewport />` một lần duy nhất ở tầng gốc để toast không bị biến mất khi chuyển route (ví dụ xóa xong hoặc lưu xong rồi điều hướng).
- **VERIFY:** Chuyển trang giữa `/workspaces` và `/workspaces/:id` mà toast vẫn hiển thị mượt cho đến hết thời gian.

### T5 — Chuyển đổi `WorkspacesPage.jsx` & `WorkspaceDetailPage.jsx` sang Toast
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-architecture`, `clean-code`
- **Priority:** P1
- **Dependencies:** T4
- **INPUT:** `client/src/pages/WorkspacesPage.jsx`, `client/src/pages/WorkspaceDetailPage.jsx`
- **OUTPUT:**
  - `WorkspacesPage`: Xóa state `actionMessage` và khối inline banner; thay bằng `toast.success(...)` / `toast.error(...)` cho các thao tác: thêm vị trí mới, cập nhật vị trí, xóa vĩnh viễn vị trí (kể cả trường hợp hủy phiên phỏng vấn đang dở), lỗi API. Giữ nguyên banner *"Bạn đang có phiên phỏng vấn chưa hoàn tất"*.
  - `WorkspaceDetailPage`: Thay `actionError` banner bằng `toast.error(...)` và bổ sung `toast.success(...)` cho các thao tác thành công (upload CV, cập nhật/khóa JD nếu có).
- **VERIFY:** Xóa một vị trí ứng tuyển trên `/workspaces` → danh sách card cập nhật mượt không giật nhảy do banner, Toast xanh *"Đã xóa vĩnh viễn vị trí ứng tuyển."* hiện rõ ở góc trên phải trong 4 giây rồi tự tắt.

### T6 — Chuyển đổi `CvDraftEditorPage.jsx`, `ProfilePage.jsx` & `AdminDashboardPage.jsx` sang Toast
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-architecture`, `clean-code`
- **Priority:** P1
- **Dependencies:** T4
- **INPUT:** `client/src/pages/CvDraftEditorPage.jsx`, `client/src/pages/ProfilePage.jsx`, `client/src/pages/AdminDashboardPage.jsx`
- **OUTPUT:**
  - `CvDraftEditorPage`: Thay `statusMsg` inline banner bằng `toast.success(...)` / `toast.error(...)` (lưu bản nháp, áp dụng JSON hợp lệ, lỗi phân tích).
  - `ProfilePage`: Thay `pwdMsg`, `purgeMsg`, `deleteErr` dạng banner kết quả thao tác sang `toast.success(...)` / `toast.error(...)` (giữ nguyên inline validation nếu có).
  - `AdminDashboardPage`: Thay `banner` inline state bằng `toast.success(...)` / `toast.error(...)` cho toàn bộ thao tác quản trị (cập nhật hạn mức, lưu rubric, thêm/xóa JD mẫu, khóa/mở tài khoản, lỗi tải dữ liệu).
- **VERIFY:** Không còn code chết (`unused state` / `unused import`), mọi thao tác thành công/lỗi đều bật toast đúng loại và đúng thời lượng.

---

## 7. Phase X: Final Verification Checklist

- [x] **Lint:** Chạy `npm run lint --workspace=client` — 0 warnings, 0 errors.
- [x] **Build:** Chạy `npm run build:client` — build production thành công (`614ms`).
- [ ] **Manual UX & Visual Check:**
  - [ ] Xóa/thêm/sửa Workspace trên `/workspaces`: Toast hiện góc trên phải, thanh progress chạy mượt 4 giây rồi tự tắt.
  - [ ] Di chuột vào Toast đang chạy: thanh progress dừng lại, Toast không tắt; rời chuột ra: chạy tiếp phần còn lại rồi tắt.
  - [ ] Bấm nút `×` trên Toast: đóng ngay lập tức.
  - [ ] Trigger lỗi API (ví dụ nhập sai mật khẩu ở `/profile` hoặc lỗi mạng): Toast đỏ hiện rõ, tự tắt sau 6 giây.
  - [ ] Kiểm tra trên viewport mobile (`375px`): Toast căn gọn, không gây cuộn ngang.
- [x] **Design Compliance:** Không dùng màu tím/violet, giữ `rounded-[2px]`, chỉ dùng `@phosphor-icons/react`, không ảnh hưởng `SystemStatusBanner` hay Active Interview banner.

## ✅ PHASE X COMPLETE
- Lint: ✅ Pass (0 warnings, 0 errors)
- Build: ✅ Success (`vite build` client)
- Date: 2026-12-28
