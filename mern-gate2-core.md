# Implementation Plan: Verification Gate 2 — Core MERN Skeleton (`mern-gate2-core.md`)

## 1. Overview
- **Mục tiêu:** Đạt **Cổng kiểm duyệt 2 (Verification Gate 2 — Cuối Tuần 1)** theo [SPEC.md](docs/SPEC.md): dựng khung hệ thống MERN tối thiểu chạy khép kín end-to-end gồm **Đăng ký, Đăng nhập JWT (Access + HttpOnly Refresh Cookie), Phân quyền RBAC (`candidate` / `admin` + chặn `guest` / `locked`), và Quản lý `JobWorkspace`**, kết nối thành công tới **MongoDB Atlas**.
- **Project Type:** `WEB` (Full-stack MERN Monorepo: `shared/` + `server/` + `client/`)
- **Nguồn chân lý bắt buộc:** [DB_SCHEMA.md](docs/DB_SCHEMA.md), [API_CONTRACT.md](docs/API_CONTRACT.md), [RUBRIC_CONFIG.md](docs/RUBRIC_CONFIG.md), [RULE.md](docs/RULE.md).
- **Nhánh làm việc dự kiến:** Tạo từ `dev` sau khi merge PR docs:
  - Thành viên A (Backend/Shared): `feature/be-core-auth-workspace`
  - Thành viên B (Frontend/MSW): `feature/fe-core-auth-workspace`

---

## 2. Success Criteria (Tiêu chí Nghiệm thu Gate 2)

1. **Kết nối MongoDB Atlas ổn định:** Server khởi động kết nối thành công tới MongoDB Atlas (Replica Set), tự động đồng bộ Indexes và seed sẵn tài liệu singleton `GLOBAL_CONFIG` (`system_configs`) + ít nhất 3 `sample_jds` + 1 tài khoản `admin` demo.
2. **Xác thực JWT & Quản lý phiên chuẩn bảo mật (`FR-G02`, `FR-G03`):**
   - `POST /api/v1/auth/register` tạo user `role: "candidate"`, băm mật khẩu `bcrypt (cost >= 10)`, chuẩn hóa email thường, trả Access Token (`15m`) + set HttpOnly Refresh Cookie (`7d`, lưu SHA-256 hash trong `refresh_tokens`).
   - `POST /api/v1/auth/login` giới hạn brute-force `5 lần sai / 15 phút` theo `(IP, email)` → `429 LOGIN_RATE_LIMITED`.
   - `POST /api/v1/auth/refresh` xoay vòng Refresh Token; `POST /api/v1/auth/logout` thu hồi token & xóa cookie.
   - `GET /api/v1/users/me` trả profile + live `quota` (reset `00:00 GMT+7`) + `activeInterview: null`.
3. **Phân quyền RBAC & Chống IDOR (`FR-G03`, `EC-QTA-07`, `NFR-02`):**
   - Khách chưa đăng nhập gọi `/api/v1/workspaces/*` → `401 UNAUTHORIZED`.
   - Tài khoản `candidate` gọi `/api/v1/admin/*` → `403 FORBIDDEN_ROLE`.
   - Tài khoản `status: "locked"` gọi route bảo vệ → `403 ACCOUNT_LOCKED` ngay lập tức (không chờ Access Token hết hạn).
   - Candidate A đọc/sửa/xóa `workspaceId` của Candidate B → `404 RESOURCE_NOT_FOUND`.
4. **JobWorkspace CRUD hoàn chỉnh (`FR-C01`, `CF-02`):**
   - Tạo Workspace (tự nhập hoặc nạp từ `GET /api/v1/sample-jds`), chặn giới hạn tối đa 20 Workspace → `409 WORKSPACE_LIMIT_REACHED`.
   - Khóa sửa `jdText`/`targetLevel` nếu `isJdLocked === true` → `409 JD_LOCKED_AFTER_ANALYSIS`; hỗ trợ `POST /workspaces/:id/clone`.
   - Xóa dây chuyền trong MongoDB Transaction (`DELETE /workspaces/:id`).
5. **Frontend tối thiểu chạy thông suốt với Backend thật (và có MSW mode dự phòng):**
   - Trang Landing mẫu tĩnh (`FR-G01`, 0 call DB/LLM), trang Đăng ký / Đăng nhập, Axios interceptor tự refresh `401 TOKEN_EXPIRED` và auto-logout `403 ACCOUNT_LOCKED`, trang danh sách & tạo/sửa/xóa `JobWorkspace`.

---

## 3. Tech Stack & Architectural Rationale

| Tầng | Công nghệ chọn | Lý do & Trade-off |
| :--- | :--- | :--- |
| **Module System** | **ESM (`"type": "module"`)** đồng bộ ở `shared/`, `server/`, `client/` | Cho phép `server/` và `client/` import trực tiếp `shared/schemas/*.js` không cần bước build/transpile trung gian. *(Cần đổi `server/package.json` từ `commonjs` → `module`.)* |
| **Backend** | Express.js 5 (hoặc 4.21 LTS), Mongoose 8, `zod`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit` | Khớp 100% SRS MERN Stack; `zod` làm nguồn chân lý kiểm chứng input; `helmet` + CORS whitelist + sanitize chống NoSQL Injection (`NFR-02`). |
| **Database** | MongoDB Atlas (M0 Free Replica Set, tách 2 DB `cv_interview_dev` & `cv_interview_prod`) | Hỗ trợ sẵn Multi-Document Transaction cho Cascading Hard Delete ngay từ môi trường dev (`DB_SCHEMA.md` §3.4). |
| **Frontend** | React 19 + Vite 8 + `react-router-dom` + `axios` + `msw` (dev mock) + Tailwind CSS v4 | Đã khởi tạo sẵn Vite 8 + React 19; dùng Axios interceptor quản lý Access Token trong RAM (không lưu `localStorage` chống XSS). |
| **Testing** | `vitest` / `jest` + `supertest` | Tự động kiểm thử Auth, RBAC, IDOR và Workspace CRUD trước khi qua Gate 2. |

---

## 4. Proposed File Structure (Gate 2 Scope)

```text
cv-interview-ai/
├── .env.example                            # Khai báo đầy đủ biến môi trường mẫu (không chứa secret thật)
├── shared/
│   ├── package.json                        # { "name": "@cv-ai/shared", "type": "module" }
│   └── schemas/
│       ├── auth.schema.js                  # Zod: register, login, changePassword
│       ├── workspace.schema.js             # Zod: createWorkspace, updateWorkspace, cloneWorkspace
│       └── common.schema.js                # Zod: objectId, targetLevelEnum, pagination
├── server/
│   ├── package.json                        # Đổi sang "type": "module", thêm express/mongoose/zod/jwt/bcrypt...
│   └── src/
│       ├── server.js                       # Entrypoint: connectDB -> seed -> listen
│       ├── app.js                          # Express app: helmet, cors, cookieParser, json, routes, errorHandler
│       ├── config/
│       │   ├── env.js                      # Validate process.env bằng Zod ngay lúc khởi động (Fail-fast)
│       │   └── db.js                       # Kết nối MongoDB Atlas + graceful shutdown
│       ├── utils/
│       │   ├── AppError.js                 # Chuẩn lỗi gắn HTTP status + error.code + details
│       │   ├── response.js                 # sendSuccess() / sendError() chuẩn Envelope (ADR-02)
│       │   ├── token.js                    # signAccessToken, generateRefreshToken, sha256Hash
│       │   └── dateKey.js                  # getVietnamDateKey() & getVietnamResetIso() (GMT+7)
│       ├── middlewares/
│       │   ├── requestId.middleware.js     # Gắn req.requestId & X-Request-Id
│       │   ├── validate.middleware.js      # Kiểm chứng body/query/params bằng Zod -> 400 VALIDATION_ERROR
│       │   ├── auth.middleware.js          # requireAuth (verify Bearer JWT) + requireActiveAccount (EC-QTA-07)
│       │   ├── rbac.middleware.js          # requireRole("candidate" | "admin") -> 403 FORBIDDEN_ROLE
│       │   ├── rateLimit.middleware.js     # loginLimiter (5/15m), generalLimiter (60/m)
│       │   └── error.middleware.js         # Global error handler (Zod, Mongoose E11000, AppError -> Envelope)
│       ├── models/
│       │   ├── User.model.js
│       │   ├── RefreshToken.model.js       # TTL Index expiresAt
│       │   ├── SystemConfig.model.js       # Singleton _id: "GLOBAL_CONFIG"
│       │   ├── SampleJd.model.js
│       │   ├── JobWorkspace.model.js
│       │   ├── DailyQuotaUsage.model.js    # Unique (userId, dateKey) + TTL 90d
│       │   └── (Stub/Full models cho CVVersion, InterviewSession, EvaluationReport, AiTelemetryLog để Cascade Delete sẵn sàng)
│       ├── seeds/
│       │   └── seedInitialData.js          # Idempotent seed: GLOBAL_CONFIG, 4 Sample JDs CNTT, 1 Admin account
│       ├── modules/
│       │   ├── auth/
│       │   │   ├── auth.controller.js
│       │   │   ├── auth.service.js
│       │   │   └── auth.routes.js          # /api/v1/auth/*
│       │   ├── user/
│       │   │   ├── user.controller.js
│       │   │   ├── user.service.js
│       │   │   └── user.routes.js          # /api/v1/users/me*
│       │   ├── reference/
│       │   │   └── reference.routes.js     # GET /api/v1/sample-jds, GET /api/v1/rubrics/active
│       │   ├── workspace/
│       │   │   ├── workspace.controller.js
│       │   │   ├── workspace.service.js
│       │   │   └── workspace.routes.js     # /api/v1/workspaces/*
│       │   └── admin/
│       │       └── admin.routes.js         # Route tối thiểu GET /api/v1/admin/health để test RBAC 403 ở Gate 2
│       └── tests/
│           └── gate2.integration.test.js   # Supertest: Auth, Brute-force, RBAC, IDOR, Workspace CRUD
└── client/
    └── src/
        ├── api/
        │   ├── axiosClient.js              # Bearer in-memory + Auto-refresh 401 + Auto-logout 403 ACCOUNT_LOCKED
        │   ├── auth.api.js
        │   └── workspace.api.js
        ├── store/
        │   └── authContext.jsx             # Lưu user, accessToken (RAM), quota, activeInterview
        ├── mocks/
        │   ├── browser.js                  # MSW worker (bật khi VITE_ENABLE_MSW=true)
        │   └── handlers/                   # auth.handlers.js, workspace.handlers.js
        ├── pages/
        │   ├── LandingPage.jsx             # Trang giới thiệu + Báo cáo mẫu tĩnh (FR-G01)
        │   ├── LoginPage.jsx
        │   ├── RegisterPage.jsx
        │   └── WorkspacesPage.jsx          # Danh sách + Modal tạo/sửa/nhân bản/xóa JobWorkspace
        └── components/
            └── ProtectedRoute.jsx          # Chặn Guest & điều hướng theo role (candidate/admin)
```

---

## 5. Task Breakdown & Dependency Graph

```mermaid
flowchart LR
    T1["T-01: Env & Shared Zod Schemas"] --> T2["T-02: Express Core & Middlewares"]
    T1 --> T3["T-03: MongoDB Atlas & Mongoose Models + Seed"]
    T2 --> T4["T-04: Auth & Users/Me Module"]
    T3 --> T4
    T4 --> T5["T-05: Reference & JobWorkspace Module"]
    T5 --> T6["T-06: Backend Gate 2 Integration Tests"]
    T1 --> T7["T-07: FE Routing, Axios Interceptor & MSW"]
    T7 --> T8["T-08: FE Landing, Auth & Workspace Pages"]
    T6 --> T9["T-09: E2E Integration Verification (Gate 2)"]
    T8 --> T9
```

### Detailed Tasks

| ID | Task Name | Agent & Skills | Priority | Dependencies | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **T-01** | Khởi tạo `.env.example`, ESM cho `server/` & `shared/schemas/` | `backend-specialist` (`clean-code`, `nodejs-best-practices`) | P0 | None | **IN:** `API_CONTRACT.md` §4.1–4.3.<br>**OUT:** `.env.example`, `shared/schemas/{common,auth,workspace}.schema.js`, cập nhật `server/package.json` (`type: module` + deps).<br>**VERIFY:** `npm install` thành công không lỗi, import Zod schema từ `server/` và `client/` hoạt động. |
| **T-02** | Dựng khung Express App, Envelope Response & Security Middlewares | `backend-specialist` + `security-auditor` (`api-patterns`, `vulnerability-scanner`) | P0 | T-01 | **IN:** `API_CONTRACT.md` §2–3.<br>**OUT:** `app.js`, `config/env.js`, `utils/{AppError,response,token,dateKey}.js`, `middlewares/{requestId,validate,auth,rbac,rateLimit,error}.js`.<br>**VERIFY:** `GET /api/v1/health` trả `200` chuẩn Envelope có `X-Request-Id`; request sai schema trả `400 VALIDATION_ERROR`. |
| **T-03** | Thiết lập MongoDB Atlas, Mongoose Models, Indexes & Seed Script | `database-architect` (`database-design`) | P0 | T-01 | **IN:** `DB_SCHEMA.md` §2 & `RUBRIC_CONFIG.md`.<br>**OUT:** `config/db.js`, các Mongoose Models (đủ Indexes & TTL Indexes), `seeds/seedInitialData.js` (idempotent).<br>**VERIFY:** Kết nối thành công MongoDB Atlas; chạy seed 2 lần không sinh bản ghi trùng; kiểm tra trên Atlas thấy `GLOBAL_CONFIG` và `sample_jds`. |
| **T-04** | Xây dựng phân hệ Auth JWT & `GET /users/me` | `backend-specialist` + `security-auditor` (`nodejs-best-practices`, `api-patterns`) | P0 | T-02, T-03 | **IN:** `API_CONTRACT.md` §4.1.<br>**OUT:** `modules/auth/*`, `modules/user/*` (register, login + brute-force 5/15m, refresh rotation, logout, `GET /users/me`, `PATCH /users/me/password`), route kiểm tra `GET /api/v1/admin/health`.<br>**VERIFY:** Register → Login (có cookie `HttpOnly`) → Refresh → Logout; `candidate` gọi `/admin/health` nhận `403 FORBIDDEN_ROLE`; user `locked` bị chặn `403 ACCOUNT_LOCKED`. |
| **T-05** | Xây dựng phân hệ Reference (`/sample-jds`, `/rubrics/active`) & `JobWorkspace` CRUD | `backend-specialist` (`api-patterns`, `database-design`) | P0 | T-04 | **IN:** `API_CONTRACT.md` §4.2–4.3.<br>**OUT:** `modules/reference/*`, `modules/workspace/*` (`GET/POST/PATCH/DELETE`, `POST /:id/clone`, chặn trần 20 Workspace, chặn `409 JD_LOCKED_AFTER_ANALYSIS`, chống IDOR `404`, Transaction Cascade Delete).<br>**VERIFY:** Đủ 6 endpoint Workspace + 2 endpoint Reference trả đúng schema & mã lỗi theo `API_CONTRACT.md`. |
| **T-06** | Viết Automated Integration Tests cho Gate 2 (`Supertest`) | `test-engineer` (`testing-patterns`, `verify-changes`) | P0 | T-05 | **IN:** Toàn bộ API Gate 2.<br>**OUT:** `server/src/tests/gate2.integration.test.js` phủ Auth, Brute-force, RBAC (`401`/`403`), IDOR (`404`), Workspace limit (`409`) và JD Lock (`409`).<br>**VERIFY:** `npm test` trong `server/` pass 100%. |
| **T-07** | Dựng nền tảng Frontend: Router, AuthContext (RAM token), Axios Interceptor & MSW | `frontend-specialist` (`frontend-architecture`, `nextjs-react-expert`) | P1 | T-01 | **IN:** `API_CONTRACT.md` §2–4.3.<br>**OUT:** `axiosClient.js` (auto-refresh `401`, auto-logout `403 ACCOUNT_LOCKED`), `authContext.jsx`, `ProtectedRoute.jsx`, `mocks/` (MSW handlers cho Auth & Workspace).<br>**VERIFY:** Build Vite sạch (`npm run build`), bật `VITE_ENABLE_MSW=true` giả lập đăng nhập & tạo Workspace không cần BE. |
| **T-08** | Xây dựng UI Gate 2: Landing mẫu tĩnh, Login/Register & JobWorkspace Dashboard | `frontend-specialist` (`frontend-design`, `tailwind-patterns`) | P1 | T-07 | **IN:** `SPEC.md` (`FR-G01`, `FR-G02`, `FR-C01`).<br>**OUT:** `LandingPage.jsx` (static JSON sample report), `LoginPage.jsx`, `RegisterPage.jsx`, `WorkspacesPage.jsx` (CRUD + nạp nhanh từ JD mẫu + hiển thị Quota trên Navbar).<br>**VERIFY:** `npm run lint` và `npm run build` trong `client/` pass không lỗi. |
| **T-09** | Tích hợp End-to-End FE ↔ BE ↔ MongoDB Atlas (Nghiệm thu Gate 2) | `test-engineer` + `backend-specialist` + `frontend-specialist` (`verify-changes`) | P0 | T-06, T-08 | **IN:** Server chạy cổng `5000`, Client chạy cổng `5173` (tắt MSW).<br>**OUT:** Báo cáo kiểm chứng toàn luồng: Guest xem Landing → Register → Login → Reload trang (tự Refresh từ HttpOnly cookie) → Tạo Workspace từ JD mẫu → Sửa/Clone/Xóa Workspace.<br>**VERIFY:** Toàn bộ checklist Phase X đạt `[x]`. |

---

## 6. Rollback & Risk Mitigation

| Rủi ro | Biện pháp phòng ngừa / Khôi phục |
| :--- | :--- |
| **Cookie `HttpOnly` không gửi được giữa `localhost:5173` và `localhost:5000`** | Cấu hình `cors({ origin: CLIENT_ORIGIN, credentials: true })` ở Express, `withCredentials: true` ở Axios, và dùng `SameSite=Lax; Secure=false` khi `NODE_ENV=development` (chỉ bật `SameSite=None; Secure=true` ở production HTTPS). |
| **Lỗi ESM import chéo `shared/` trên Windows** | Khai báo npm workspaces ở `package.json` gốc (`"workspaces": ["shared", "server", "client"]`) để import gọn bằng `@cv-ai/shared/schemas/...` thay vì đường dẫn tương đối `../../../shared/...`. |
| **Lộ `MONGODB_URI` hoặc JWT secret lên Git** | `.gitignore` đã chặn `.env`; bắt buộc kiểm tra `git status` & chạy `security_scan.py` trước khi commit. |

---

## 7. Phase X: Final Verification Checklist (Gate 2 Sign-off)

- [x] **P0 — Lint & Build:** `client` chạy `npm run lint` (0 errors, 0 warnings) & `npm run build` (521ms) pass; `server` khởi động sạch.
- [x] **P0 — Security Scan:** `security_scan.py` xác nhận 0 dangerous code patterns; `helmet`, CORS credentials whitelist, `bcrypt` cost 10, `HttpOnly` cookie, NoSQL sanitizer & IDOR `{ _id, userId }` (`404`) đã cài đặt.
- [x] **P0 — Integration Tests:** `gate2.integration.test.js` (7/7 tests: Health Envelope, Guest `401`, Register/Duplicate `409`, Refresh Rotation/Logout, Brute-force `429`, Workspace CRUD + IDOR `404` + JD Lock `409` + Clone + Cascade Delete, RBAC `403` + Immediate Lock `EC-QTA-07`) **PASS 100%**.
- [ ] **P1 — Runtime E2E (MongoDB Atlas):** Copy `.env.example` → `.env`, điền `MONGODB_URI` Atlas của bạn rồi chạy `npm run dev:server` + `npm run dev:client`.
- [ ] **P1 — Git Hygiene:** Commit nhánh `feature/core-mern-gate2` theo chuẩn [RULE.md](docs/RULE.md).
