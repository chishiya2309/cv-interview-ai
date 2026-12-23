# Kế hoạch Cổng kiểm duyệt 3 (Verification Gate 3)

> **Trạng thái:** Đã hoàn tất lập kế hoạch — Sẵn sàng chạy `/create`  
> **Nhánh triển khai:** Tiếp tục ngay trên nhánh `feature/fe-cv-hitl-polish` (sau khi commit sạch phần Frontend vừa làm)  
> **Mục tiêu nghiệm thu:**
> 1. Toàn bộ API lõi chạy thông suốt từ đầu đến cuối qua **Postman Collection v2.1** (chỉ cần Import 1 lần và bấm **Run Collection**).
> 2. **100% phản hồi từ LLM** bắt buộc đi qua tầng kiểm chứng **Zod** trước khi được phép ghi vào MongoDB (chứng minh bằng cả kiểm tra tĩnh lẫn kiểm thử tự động thực thi).

---

## 1. Phạm vi kiểm chứng của Cổng kiểm duyệt 3

### 1.1. Bộ Postman Collection v2.1 sẵn sàng chạy tự động (`docs/postman/`)
- **`docs/postman/cv-interview-ai.postman_collection.json`** — Gồm **7 thư mục** bám sát 100% `API_CONTRACT.md`:
  1. **01. Health & Reference:** `GET /health`, `GET /sample-jds`, `GET /rubrics/active`.
  2. **02. Auth & Profile:** `POST /auth/register`, `POST /auth/login`, `GET /users/me`, `PATCH /users/me/password`.
  3. **03. Job Workspaces:** `POST /workspaces`, `GET /workspaces`, `GET /workspaces/:id`, `PATCH /workspaces/:id`, `POST /workspaces/:id/clone`.
  4. **04. CV Ingestion & Gap Analysis:** `POST /workspaces/:id/cvs/parse` (dán văn bản & mẫu upload PDF), `PATCH /cvs/:cvId/draft`, `POST /cvs/:cvId/analyze`, `GET /cvs/:cvId`, `GET /workspaces/:id/compare`.
  5. **05. Adaptive Mock Interview:** `POST /interviews`, `GET /interviews/active`, `GET /interviews/:id`, `POST /interviews/:id/turns` (`HINT` + `ANSWER` kèm Pre-request Script tự sinh `Idempotency-Key` UUID v4), `POST /interviews/:id/end`, `GET /interviews/:id/scorecard`.
  6. **06. Admin Zero-PII & Governance:** `POST /auth/login` (Admin), `GET /admin/observability?range=7d`, `GET /admin/users`, `GET /admin/config`, `GET /admin/sample-jds`.
  7. **07. Cleanup (Tùy chọn):** `DELETE /workspaces/:id` (dọn dữ liệu test nếu muốn).
- **`docs/postman/cv-interview-ai.local.postman_environment.json`** — Khai báo sẵn `baseUrl = http://localhost:5000/api/v1`, tài khoản Admin mẫu và các biến tự động bắt từ response (`accessToken`, `adminAccessToken`, `workspaceId`, `cvId`, `cvIdV2`, `sessionId`).
- **Tích hợp sẵn Postman Test Scripts (`pm.test`):** Mỗi request tự kiểm tra mã HTTP (`200`/`201`), cấu trúc chuẩn `{ success: true, data }`, và tự lưu ID/token cho request kế tiếp.

### 1.2. Kiểm chứng 100% LLM → Zod → MongoDB (`server/src/tests/gate3.verification.test.js`)
- **Kiểm tra tĩnh kiến trúc (Static Architectural Audit):**
  - Quét toàn bộ thư mục `server/src/` xác nhận **không có bất kỳ service/controller nào** gọi trực tiếp `callOpenAiCompatibleStructured`, `callGeminiStructured`, hoặc `callMockStructured` ngoài duy nhất `llm.gateway.js`.
  - Xác nhận `generateStructuredOutput` **bắt buộc** nhận `zodSchema` hợp lệ (nếu thiếu `zodSchema` → ném lỗi ngay trước khi gọi LLM).
- **Kiểm chứng thực thi chặn dữ liệu lỗi (Runtime Zero-Corrupt-Write Test):**
  - Giả lập LLM trả về JSON sai lược đồ / thiếu trường / sai kiểu ở cả 2 lần (lần đầu + Repair Loop) → chứng minh `generateStructuredOutput` từ chối bằng `502 AI_PROVIDER_ERROR`, ghi đúng `errorCode: 'ZOD_VALIDATION_ERROR'` vào `ai_telemetry_logs`, và **0 bản ghi hỏng** được ghi vào `cv_versions` / `evaluation_reports` / `interview_sessions`.
- **Kiểm chứng luồng E2E toàn bộ API lõi (End-to-End Core API Gate):**
  - Chạy nối tiếp toàn bộ chuỗi `Health → Auth → Reference → Workspace → CV Parse/Draft/Analyze → Interview Start/Hint/Turn/End/Scorecard → Admin Observability` trên cùng 1 phiên kiểm thử, khẳng định mọi phản hồi AI đều có `zodFirstPassSuccess` được ghi nhận trong `ai_telemetry_logs`.

---

## 2. Phân rã công việc

| Bước | Tệp cần tạo / sửa | Phụ trách | Nội dung |
| :--- | :--- | :--- | :--- |
| **1** | `server/src/ai/gateway/llm.gateway.js` | `backend-specialist` | Bổ sung chốt chặn cứng: từ chối ngay nếu caller gọi `generateStructuredOutput` mà không truyền `zodSchema` có hàm `.safeParse`. |
| **2** | `docs/postman/cv-interview-ai.postman_collection.json`, `docs/postman/cv-interview-ai.local.postman_environment.json`, `docs/postman/README.md` | `backend-specialist` | Tạo trọn bộ Postman Collection v2.1 + Environment + hướng dẫn Import & Run Collection bằng tiếng Việt. |
| **3** | `server/src/tests/gate3.verification.test.js` | `test-engineer` | Viết bộ kiểm duyệt tự động Gate 3 (Static LLM→Zod audit + Zero-Corrupt-Write test + E2E Core API flow). |
| **4** | Kiểm thử toàn diện & Commit | `test-engineer` | Chạy toàn bộ Vitest (tất cả 9 suites), `oxlint`, `vite build`, và commit sạch theo `docs/RULE.md`. |

---

## Giai đoạn X: Danh sách kiểm tra nghiệm thu Gate 3

- [x] `llm.gateway.js` cưỡng chế bắt buộc `zodSchema` cho 100% lệnh gọi LLM.
- [x] Bộ Postman Collection v2.1 + Environment hợp lệ chuẩn JSON, Import & Run được ngay trên Postman.
- [x] `gate3.verification.test.js` (4/4 PASS) + toàn bộ 8 test suites hiện có đều **PASS 100%** (tổng 35/35 tests).
- [x] `oxlint` (0 warnings, 0 errors trên 40 files) và `vite build` **PASS**.
- [x] Commit sạch theo quy tắc `docs/RULE.md`.
