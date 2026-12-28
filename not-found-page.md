# Plan: Trang 404 & Trạng Thái Không Tìm Thấy Thân Thiện (Bit Mascot)

## 1. Overview

Thay thế các khung báo lỗi đỏ đơn điệu (như *"Không tìm thấy Job Workspace."* trên `WorkspaceDetailPage`) và cơ chế redirect im lặng `<Route path="*" element={<Navigate to="/" replace />} />` bằng một trải nghiệm **404 / Không tìm thấy tài nguyên** thân thiện, rõ ràng, có hướng dẫn điều hướng thông minh và bám sát bản sắc kỹ thuật của **CV-Interview AI** (`DESIGN.md` + linh vật robot terminal **Bit**).

### Quyết định đã chốt (Socratic Gate)
- **Phạm vi:** Áp dụng toàn bộ — tạo component tái sử dụng `NotFoundState` + trang `NotFoundPage` cho cả **URL sai (`route *`)** lẫn các màn hình không tìm thấy tài nguyên (`WorkspaceDetailPage`, `CvDraftEditorPage`, `CvReportPage`, `CvComparePage`, `InterviewRoomPage`, `InterviewScorecardPage`).
- **Phong cách minh họa:** **Mascot "Bit"** (robot terminal `#0A0A0A` + màn hình mắt xanh ngọc `#059669`) phiên bản quét tìm hồ sơ với hiệu ứng nhẹ nhàng, đặt trong khung chẩn đoán sắc nét `rounded-[2px]`, hiển thị mã `404` monospace, đường dẫn đang truy cập và các lối thoát rõ ràng theo vai trò người dùng.

---

## 2. Project Type

**WEB** (React 19 + Vite 8 + Tailwind CSS v4 — Frontend only, không thay đổi API backend).

---

## 3. Success Criteria

- [ ] Truy cập bất kỳ đường dẫn không tồn tại nào (ví dụ `/abc-xyz`) hiển thị trang `NotFoundPage` có Mascot Bit, thông điệp tiếng Việt tự nhiên, đường dẫn hiện tại và CTA điều hướng đúng vai trò (`Workspaces` + `Tiến độ` cho Candidate, `Admin Console` cho Admin, `Trang chủ` + `Đăng nhập` cho Guest).
- [ ] Truy cập tài nguyên không tồn tại / đã bị xóa (ví dụ `/workspaces/6b3260563c6d6251b11efe23`, CV draft/report, phiên phỏng vấn, scorecard) hiển thị `NotFoundState` với thông điệp cụ thể theo loại tài nguyên, gợi ý nguyên nhân ngắn gọn (đã bị xóa vĩnh viễn hoặc sai liên kết), nút điều hướng chính về danh sách + nút `Quay lại trang trước` + nút `Thử lại` (khi có `onRetry`).
- [ ] Tuân thủ tuyệt đối `DESIGN.md`: `rounded-[2px]`, bảng màu `#FAFAFA` / `#FFFFFF` / `#09090B` / `#52525B` / `#059669`, font `Be Vietnam Pro` + `JetBrains Mono`, icon `@phosphor-icons/react`, không dùng màu tím/blur glassmorphism, tôn trọng `prefers-reduced-motion`.
- [ ] Responsive tốt trên desktop và mobile (`375px`), bố cục cân đối trong `min-h-[calc(100dvh-64px)]` (không tạo thanh cuộn thừa ở màn hình desktop chuẩn).
- [ ] `npm run lint --workspace=client` đạt 0 warnings/0 errors và `npm run build:client` thành công.

---

## 4. Tech Stack & Design Spec

### Thiết kế giao diện `NotFoundState` (bám sát `DESIGN.md` & tinh thần CV-Interview AI)
- **Bố cục bất đối xứng kỹ thuật (Asymmetric Diagnostic Layout — 12 cột trên desktop, xếp dọc trên mobile):**
  - **Cột trái (5 cột):** Khung sân khấu nhỏ nền `#FAFAFA` có lưới chấm kỹ thuật (subtle dot grid `#E4E4E7`), **Mascot Bit phiên bản 404** (cầm kính lúp / màn hình hiển thị `? ?` hoặc `404` bằng `#059669`, ăng-ten nhấp nháy nhẹ) kèm tag trạng thái monospace `BIT_SCAN · 0 RESULTS`.
  - **Cột phải (7 cột):**
    - Badge trạng thái `HTTP 404 · KHÔNG TÌM THẤY` (hoặc tùy chỉnh theo tài nguyên: `WORKSPACE 404`, `CV 404`, `INTERVIEW 404`).
    - Tiêu đề rõ ràng, thân thiện bằng tiếng Việt (ví dụ: *"Bit không tìm thấy vị trí ứng tuyển này"* / *"Trang bạn tìm không tồn tại"*).
    - Mô tả ngắn 1–2 câu giải thích nguyên nhân dễ hiểu (liên kết có thể bị gõ nhầm, hoặc dữ liệu đã được bạn xóa vĩnh viễn trước đó).
    - Khối `PATH` nhỏ gọn dạng monospace hiển thị `location.pathname` đang truy cập (chống tràn bằng `truncate`).
    - Nhóm hành động rõ ràng:
      - **Primary CTA (`#059669`):** Điều hướng chính theo ngữ cảnh (vd: *"Về danh sách Workspaces"*, *"Về trang chủ"*).
      - **Secondary CTA (`border-[#09090B]`):** *"Quay lại trang trước"* (`navigate(-1)`), hoặc *"Thử lại"* (`onRetry`) khi là lỗi tải tài nguyên.
    - Hàng link nhanh (Quick Links) nhỏ gọn bên dưới: `Workspaces` · `Tiến độ` · `Hồ sơ` (tự động ẩn/đổi theo trạng thái đăng nhập từ `useAuth()`).

---

## 5. File Structure

```text
client/src/
├── components/
│   └── NotFoundState.jsx         # [NEW] Component 404/NotFound tái sử dụng kèm SearchingBitMascot
├── pages/
│   ├── NotFoundPage.jsx          # [NEW] Trang 404 toàn cục cho route "*"
│   ├── WorkspaceDetailPage.jsx   # [MODIFY] Thay khung lỗi đỏ bằng NotFoundState
│   ├── CvDraftEditorPage.jsx     # [MODIFY] Thay khung lỗi đỏ bằng NotFoundState
│   ├── CvReportPage.jsx          # [MODIFY] Thay khung lỗi đỏ bằng NotFoundState
│   ├── CvComparePage.jsx         # [MODIFY] Thay khung lỗi đỏ bằng NotFoundState (nếu có lỗi tải)
│   ├── InterviewRoomPage.jsx     # [MODIFY] Thay khung lỗi đỏ bằng NotFoundState
│   └── InterviewScorecardPage.jsx# [MODIFY] Thay khung lỗi đỏ bằng NotFoundState
├── App.jsx                       # [MODIFY] Đổi Route "*" sang <NotFoundPage />
└── index.css                     # [MODIFY] Thêm animation nhẹ cho SearchingBitMascot (nếu cần)
```

---

## 6. Task Breakdown

### T1 — Tạo `NotFoundState.jsx` kèm linh vật `SearchingBitMascot`
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-design`, `tailwind-patterns`, `web-design-guidelines`, `clean-code`
- **Priority:** P0
- **Dependencies:** None
- **INPUT:** `DESIGN.md`, SVG phong cách của `RunningBitMascot` trong `AiProcessingOverlay.jsx`.
- **OUTPUT:** `client/src/components/NotFoundState.jsx` nhận props linh hoạt:
  - `code` (mặc định `'404'`)
  - `badge` (mặc định `'HTTP 404 · KHÔNG TÌM THẤY'`)
  - `title` (mặc định `'Bit không tìm thấy trang này'`)
  - `description` (mô tả thân thiện, có thể nhận thêm `detail` từ lỗi API)
  - `primaryAction` (`{ label, to }`)
  - `onRetry` (optional callback)
  - `showBackButton` (mặc định `true`)
  - `showQuickLinks` (mặc định `true`, tự nhận diện `user?.role` qua `useAuth()`).
- **VERIFY:** Không có lỗi lint/a11y, hỗ trợ `prefers-reduced-motion`, hiển thị đẹp ở cả `375px` và `1280px`.

### T2 — Tạo `NotFoundPage.jsx` và gắn vào `App.jsx`
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-architecture`, `clean-code`
- **Priority:** P0
- **Dependencies:** T1
- **INPUT:** `client/src/App.jsx`
- **OUTPUT:**
  - `client/src/pages/NotFoundPage.jsx` dùng `NotFoundState` với CTA chính thông minh theo `user`:
    - Candidate → *"Về Không gian ứng tuyển"* (`/workspaces`)
    - Admin → *"Về Admin Console"* (`/admin`)
    - Guest → *"Về trang chủ"* (`/`)
  - Cập nhật `<Route path="*" element={<NotFoundPage />} />` trong `client/src/App.jsx`.
- **VERIFY:** Truy cập `/duong-dan-khong-ton-tai` hiển thị `NotFoundPage` thay vì redirect im lặng về `/`.

### T3 — Tích hợp `NotFoundState` vào `WorkspaceDetailPage.jsx` & các trang CV
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-architecture`, `clean-code`
- **Priority:** P1
- **Dependencies:** T1
- **INPUT:** `WorkspaceDetailPage.jsx`, `CvDraftEditorPage.jsx`, `CvReportPage.jsx`, `CvComparePage.jsx`
- **OUTPUT:** Thay các khung báo lỗi đỏ thô khi không tìm thấy Workspace / bản nháp CV / báo cáo CV bằng `NotFoundState` với ngữ cảnh rõ ràng (`badge`, `title`, `description`, `primaryAction` về `/workspaces` hoặc Workspace cha, và `onRetry={reload}` nếu có).
- **VERIFY:** Truy cập `/workspaces/6b3260563c6d6251b11efe23` (ID đã xóa hoặc sai) hiển thị màn hình 404 thân thiện với Mascot Bit thay vì khung viền đỏ trống.

### T4 — Tích hợp `NotFoundState` vào các trang Phỏng vấn
- **Agent:** `frontend-specialist`
- **Skills:** `frontend-architecture`, `clean-code`
- **Priority:** P1
- **Dependencies:** T1
- **INPUT:** `InterviewRoomPage.jsx`, `InterviewScorecardPage.jsx`
- **OUTPUT:** Thay khối báo lỗi không tìm thấy phiên phỏng vấn / Scorecard bằng `NotFoundState` (CTA về `/workspaces` + nút `Quay lại`).
- **VERIFY:** Truy cập `/interviews/id-khong-ton-tai` hoặc `/interviews/id-khong-ton-tai/scorecard` hiển thị `NotFoundState` nhất quán.

---

## 7. Phase X: Final Verification Checklist

- [x] **Lint:** `npm run lint --workspace=client` — 0 warnings, 0 errors (53 files).
- [x] **Build:** `npm run build:client` — build production thành công (`772ms`).
- [ ] **Manual UX Check:**
  - [ ] Truy cập URL không tồn tại (`/abc`) khi đã đăng nhập và khi chưa đăng nhập → CTA chính hiển thị đúng vai trò.
  - [ ] Truy cập `/workspaces/6b3260563c6d6251b11efe23` → hiển thị Mascot Bit + nút *"Về danh sách Workspaces"* + nút *"Thử lại"*.
  - [ ] Kiểm tra trên mobile (`375px`) → không tràn ngang, nút bấm rõ ràng.
- [x] **Design Compliance:** Đúng bảng màu `DESIGN.md`, `rounded-[2px]`, không có màu tím, chỉ dùng `@phosphor-icons/react` + custom SVG Bit mascot.

## ✅ PHASE X COMPLETE
- Lint: ✅ Pass (0 warnings, 0 errors)
- Build: ✅ Success (`vite build` client)
- Date: 2026-12-28
