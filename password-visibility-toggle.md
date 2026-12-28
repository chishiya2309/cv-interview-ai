# Password Visibility Toggle

## Overview
Thêm nút biểu tượng con mắt (ẩn/hiện mật khẩu) cho toàn bộ 7 ô nhập mật khẩu trên ứng dụng web để người dùng có thể kiểm tra ký tự đã nhập (tránh gõ nhầm, sai định dạng hoặc gõ nhầm bộ gõ tiếng Việt) bằng một component `PasswordInput` dùng chung, đồng nhất giao diện và đảm bảo accessibility.

## Project Type
**WEB** (React 19 + Vite + Tailwind CSS v4)

## Success Criteria
- [x] Component dùng chung `client/src/components/PasswordInput.jsx` hỗ trợ bật/tắt `type="password"` ↔ `type="text"` với icon `Eye` / `EyeSlash` từ `@phosphor-icons/react`.
- [x] Cả 7 ô mật khẩu trên 3 trang (`RegisterPage`, `LoginPage`, `ProfilePage`) đều sử dụng `PasswordInput` và giữ nguyên màu viền/focus theo ngữ cảnh (emerald, zinc, red).
- [x] Nút con mắt dùng `type="button"`, có `aria-label` tiếng Việt động (`Hiện mật khẩu` / `Ẩn mật khẩu`), `aria-pressed`, hoạt động tốt bằng chuột và bàn phím, không bị trùng icon mặc định trên Microsoft Edge (`::-ms-reveal`).
- [x] Chữ nhập dài trong ô mật khẩu không bị đè lên icon con mắt (`pr-10`).
- [x] `npm run lint` và `npm run build` trong `client/` pass không lỗi.

## Tech Stack
- **React 19**: Quản lý state cục bộ `showPassword` bên trong `PasswordInput` để mỗi ô mật khẩu bật/tắt độc lập.
- **Tailwind CSS v4**: Styling theo design tokens hiện có (`rounded-[2px]`, palette `#059669` / `#09090B` / `#DC2626`), thêm `[&::-ms-reveal]:hidden [&::-ms-clear]:hidden` tránh icon kép trên Edge.
- **@phosphor-icons/react** (đã cài sẵn `^2.1.7`): Dùng icon `Eye` và `EyeSlash` đồng bộ với bộ icon toàn app.

## File Structure
```text
client/src/
├── components/
│   └── PasswordInput.jsx      # [NEW] Reusable password input with eye toggle
└── pages/
    ├── RegisterPage.jsx       # [MODIFY] 1 password field (#reg-password)
    ├── LoginPage.jsx          # [MODIFY] 1 password field (#login-password)
    └── ProfilePage.jsx        # [MODIFY] 5 password fields (#cur-pwd, #new-pwd, #confirm-pwd, #purge-pwd, #del-pwd)
```

## Task Breakdown

### T1 — Tạo component dùng chung `PasswordInput`
- **Agent:** `frontend-specialist`
- **Skills:** `clean-code`, `frontend-design`, `tailwind-patterns`
- **Priority:** P1 (Blocker cho T2, T3, T4)
- **Dependencies:** None
- **INPUT:** Thiết kế input hiện tại từ `RegisterPage.jsx`, `LoginPage.jsx`, `ProfilePage.jsx` và bộ icon `@phosphor-icons/react`.
- **OUTPUT:** File mới `client/src/components/PasswordInput.jsx` nhận `className`, `wrapperClassName`, và các props chuẩn của `<input>` (`id`, `value`, `onChange`, `placeholder`, `autoComplete`, `required`, `disabled`, ...).
  - State nội bộ `const [visible, setVisible] = useState(false)`.
  - Wrapper `relative`, input tự động chèn `pr-10` và `[&::-ms-reveal]:hidden [&::-ms-clear]:hidden`.
  - Nút toggle `type="button"` đặt `absolute inset-y-0 right-0 flex items-center px-3 text-[#52525B] hover:text-[#09090B]`, hiển thị `<EyeSlash size={18} />` khi đang hiện mật khẩu và `<Eye size={18} />` khi đang ẩn.
  - Thuộc tính accessibility: `aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}`, `aria-pressed={visible}`.
- **VERIFY:** File tồn tại, export named `PasswordInput`, không lỗi cú pháp khi chạy `npm run lint`.
- **Rollback:** Xóa `client/src/components/PasswordInput.jsx`.

### T2 — Tích hợp `PasswordInput` vào trang Đăng ký
- **Agent:** `frontend-specialist`
- **Skills:** `clean-code`, `frontend-design`
- **Priority:** P2 (Có thể chạy song song với T3, T4)
- **Dependencies:** T1
- **INPUT:** `client/src/pages/RegisterPage.jsx` (ô `#reg-password`).
- **OUTPUT:** Thay `<input id="reg-password" type="password" ... />` bằng `<PasswordInput id="reg-password" ... />`, giữ nguyên `autoComplete="new-password"`, validation Zod và thông báo lỗi.
- **VERIFY:** Mở `/register`, nhập mật khẩu, nhấn icon con mắt thấy chuyển rõ ký tự và nhấn lại thì ẩn; nhấn Enter vẫn submit form bình thường.
- **Rollback:** `git checkout -- client/src/pages/RegisterPage.jsx`.

### T3 — Tích hợp `PasswordInput` vào trang Đăng nhập
- **Agent:** `frontend-specialist`
- **Skills:** `clean-code`, `frontend-design`
- **Priority:** P2 (Có thể chạy song song với T2, T4)
- **Dependencies:** T1
- **INPUT:** `client/src/pages/LoginPage.jsx` (ô `#login-password`).
- **OUTPUT:** Thay `<input id="login-password" type="password" ... />` bằng `<PasswordInput id="login-password" ... />`, giữ nguyên `autoComplete="current-password"` và luồng đăng nhập.
- **VERIFY:** Mở `/login`, kiểm tra toggle ẩn/hiện mật khẩu và submit đăng nhập hoạt động bình thường.
- **Rollback:** `git checkout -- client/src/pages/LoginPage.jsx`.

### T4 — Tích hợp `PasswordInput` vào trang Hồ sơ cá nhân
- **Agent:** `frontend-specialist`
- **Skills:** `clean-code`, `frontend-design`
- **Priority:** P2 (Có thể chạy song song với T2, T3)
- **Dependencies:** T1
- **INPUT:** `client/src/pages/ProfilePage.jsx` với 5 ô mật khẩu:
  1. `#cur-pwd` (Mật khẩu hiện tại)
  2. `#new-pwd` (Mật khẩu mới)
  3. `#confirm-pwd` (Xác nhận mật khẩu mới)
  4. `#purge-pwd` (Xác nhận xóa dữ liệu riêng tư — focus `#09090B`)
  5. `#del-pwd` (Xác nhận xóa tài khoản — viền `#FCA5A5`, focus `#DC2626`)
- **OUTPUT:** Thay cả 5 thẻ `<input type="password">` bằng `<PasswordInput>`, truyền `wrapperClassName="mt-1"` và giữ đúng class màu viền/focus riêng của từng khu vực (đặc biệt Danger Zone màu đỏ).
- **VERIFY:** Mở `/profile`, kiểm tra từng ô mật khẩu bật/tắt độc lập, giữ đúng giao diện ở cả desktop và mobile.
- **Rollback:** `git checkout -- client/src/pages/ProfilePage.jsx`.

## Phase X: Verification

### 1. Static Analysis & Build (Client)
```powershell
Set-Location client; npm run lint; npm run build
```

### 2. UX & Accessibility Audit
```powershell
python .agents/skills/frontend-design/scripts/ux_audit.py client/src
```

### 3. Manual Runtime Verification
- Khởi chạy `npm run dev` trong `client/`.
- Kiểm tra trực tiếp trên trình duyệt (kể cả Edge/Chrome trên Windows):
  - [ ] `/register`: Nhấn con mắt hiện/ẩn mật khẩu, nhập chuỗi dài không đè icon, nhấn Enter vẫn submit.
  - [ ] `/login`: Nhấn con mắt hiện/ẩn mật khẩu, đăng nhập bình thường.
  - [ ] `/profile`: Cả 5 ô mật khẩu bật/tắt độc lập, viền đỏ ở mục Xóa tài khoản giữ nguyên.
  - [ ] Kiểm tra phím `Tab` + `Space`/`Enter` trên nút con mắt và không xuất hiện 2 icon con mắt trên Edge.

### 4. Rule Compliance Checklist
- [x] Không dùng mã màu tím/violet.
- [x] Tuân thủ Clean Code, không tạo abstraction thừa.
- [x] Đã xác nhận Socratic Gate với người dùng trước khi lập kế hoạch.

## ✅ PHASE X COMPLETE
- Lint (`oxlint`): ✅ Pass (0 warnings, 0 errors on 48 files)
- UX Audit (`ux_audit.py`): ✅ Pass on `PasswordInput.jsx`
- Accessibility (`accessibility_checker.py`): ✅ 0 issues on `PasswordInput.jsx`
- Build (`vite build`): ✅ Success (890ms)
- Manual Browser Test: ⏳ Ready for user review
- Date: 2026-12-28
