# Implementation Plan: CV Ingestion, PII Guardrails & Gap Analysis (`cv-ingestion-gap-analysis.md`)

## 1. Overview
- **Mục tiêu:** Hoàn thiện trọn gói **Tuần 2 — Ngày 8–10 (CV Ingestion & Gap Analysis)** cả Backend/AI Orchestration lẫn Frontend UX theo đúng [SPEC.md](docs/SPEC.md), [DB_SCHEMA.md](docs/DB_SCHEMA.md), [API_CONTRACT.md](docs/API_CONTRACT.md), [AI_ARCHITECTURE.md](docs/AI_ARCHITECTURE.md), [RUBRIC_CONFIG.md](docs/RUBRIC_CONFIG.md) và [DESIGN.md](DESIGN.md).
- **Trải nghiệm người dùng cốt lõi (UX-First):** Biến luồng *Tải CV → Kiểm tra & hiệu chỉnh nháp (Human-in-the-loop) → Chấm điểm CV–JD chống ảo giác → Đối chiếu v1 vs v2* thành một trải nghiệm mượt, không bao giờ làm mất công sức ứng viên khi rớt mạng/F5, không bị trừ oan Quota khi lỗi, và xử lý sạch 100% kịch bản biên thực tế (`EC-PDF-01..10`, `EC-QTA-01,02,04,05,08`, `CF-01..04`).
- **Project Type:** `WEB` (MERN Monorepo: `shared/` + `server/` + `client/`)
- **Nhánh làm việc dự kiến:** Tạo từ `dev` sau khi merge PR Gate 2:
  - `feature/ai-cv-ingestion-gap` (hoặc tách `feature/be-cv-gap-pipeline` & `feature/fe-cv-gap-ui`).

---

## 2. Success Criteria (Tiêu chí Nghiệm thu)

1. **PDF Ingestion & Multi-Branch Fallback (`FR-C03`, `EC-PDF-01..10`):**
   - Middleware `multer` chạy `memoryStorage()` (tuyệt đối không ghi tệp xuống đĩa), chặn `> 5MB` (`413 FILE_TOO_LARGE`).
   - Kiểm tra 5 byte đầu `%PDF-` (`400 INVALID_FILE_SIGNATURE`), chặn file 0 byte / hỏng / đặt mật khẩu (`422 PDF_CORRUPTED` / `PDF_ENCRYPTED`), chặn `> 5` trang (`400 PDF_PAGE_LIMIT_EXCEEDED`).
   - Tự động tính mật độ chữ (`< 150 ký tự/trang`) và tỷ lệ lỗi bảng mã tiếng Việt (`> 12%`) để rẽ nhánh sang **Multimodal Vision AI** (tối đa 3 trang đầu, in-memory buffer) với cờ `extractionMeta.method = "vision"`.
   - Hỗ trợ nhập văn bản trực tiếp (`300–20.000` ký tự) với `method = "pasted"`.
   - Từ chối tài liệu rác (`isValidCv === false` → `422 NOT_A_VALID_CV`), phát hiện tải trùng SHA-256 (`duplicateWarning`), tự dọn bản nháp `DRAFT` sau 24h (`expiresAt` TTL Index), bảo vệ chống spam bằng `dailyParseQuota = 15/ngày`.
2. **PII Masking & Prompt Injection Defense (`CF-03`, `EC-PDF-08`, `NFR-03`):**
   - Trích xuất cờ boolean `piiSignals` (`hasContactInfo`, `hasGithubLink`, `hasPortfolioLink`) **trước khi che mờ**.
   - Che mờ trong RAM SĐT VN (`+84/03x/05x/07x/08x/09x`), Email, CCCD 12 số, Địa chỉ nhà — **không che nhầm** `Java 21`, `React 19`, `03/2026`, `GPA 3.45/4.0`, link GitHub.
   - Bọc dữ liệu trong thẻ `<candidate_cv_data>...</candidate_cv_data>` (có escape thẻ đóng giả mạo) + bộ quét Heuristic ghi `injectionSuspected` vào `ai_telemetry_logs` (Zero-PII).
3. **LLM Structured Output + Zod 1-Shot Repair + Deterministic Scoring (`FR-C05`, `CF-01`, `CF-04`, `NFR-04`):**
   - 100% phản hồi LLM đi qua Zod validation; nếu sai schema lần 1 tự gửi 1 lượt Repair Call.
   - Điểm tổng thang 100 tính xác định 100% tại Node.js theo `system_configs.rubrics[targetLevel]`, chụp `rubricSnapshot` bất biến, khóa `JobWorkspace.isJdLocked = true`, cấp `versionNumber` nguyên tử (`v1, v2...`).
   - Atomic Quota Reserve–Commit–Refund (`EC-QTA-01`, `EC-QTA-02`, `EC-QTA-05` theo `Asia/Ho_Chi_Minh`).
4. **Human-in-the-loop UI, Gap Report & Version Comparison (`FR-C04`, `FR-C06`):**
   - Màn hình hiệu chỉnh 5 khối JSON có auto-save `localStorage` theo `cvId` (chống mất dữ liệu khi F5), hiện cảnh báo font/2 cột/Vision minh bạch.
   - Màn hình báo cáo CV–JD hiển thị điểm tổng, 5 tiêu chí BARS (kèm `evidence`), kỹ năng khớp/thiếu (Bắt buộc vs Điểm cộng), và tối đa 5 gợi ý viết lại XYZ/STAR làm nổi bật biến giữ chỗ `[X%]`, `[N người dùng]`.
   - Màn hình so sánh v1 vs v2 hiển thị chênh lệch điểm ($\Delta$), kỹ năng đã khắc phục / còn thiếu, và cảnh báo `rubricVersionMismatch` (`CF-04`).

---

## 3. Architectural & Tech Stack Decisions (Real-World Pragmatism)

| Hạng mục | Thư viện / Giải pháp chọn | Lý do thực tế (Senior Trade-off) |
| :--- | :--- | :--- |
| **Upload PDF** | `multer` (`memoryStorage()`) | Xử lý 100% trên RAM Buffer rồi hủy ngay (`FR-C02`), tránh lỗi mất file trên Render Cloud và loại bỏ rủi ro rò rỉ PII trên ổ đĩa. |
| **Đọc & Đếm trang PDF** | `pdf-parse` + `pdf-lib` | `pdf-lib` kiểm tra số trang, phát hiện PDF mã hóa/hỏng và **cắt tối đa 3 trang đầu thành in-memory PDF buffer** cực nhẹ, thuần JavaScript (0 native C++ dependency!). |
| **Nhánh Vision AI (Canva/Lỗi font)** | **Gemini 2.5 Flash Native PDF Multimodal (`@google/genai`)** | Thay vì cài `canvas`/`pdf2pic`/`poppler` (rất hay crash khi build trên Windows & Render Free Linux), ta cắt tối đa 3 trang đầu bằng `pdf-lib` rồi gửi trực tiếp inline `application/pdf` base64 cho Gemini 2.5 Flash — đọc chuẩn cả ảnh scan Canva lẫn font VNI/TCVN3 mà **0 lỗi cài đặt native binary**! |
| **LLM Gateway & Test Mode** | `@google/genai` + `MockLlmAdapter` (khi `NODE_ENV=test` hoặc `LLM_PROVIDER=mock`) | Cho phép chạy toàn bộ Integration Test & demo offline cực nhanh, đồng thời chỉ cần điền `GEMINI_API_KEY` trong `.env` là gọi Gemini 2.5 Flash thật. |
| **Frontend State & Auto-save** | Custom Hooks (`useWorkspaceDetail`, `useCvDraft`, `useCvCompare`) + `localStorage` draft buffer | Giữ component gọn < 200 dòng (`frontend-architecture`), bảo toàn 100% chỉnh sửa nháp khi ứng viên lỡ bấm F5 (`FR-C04`). |

---

## 4. Proposed File Structure

```text
cv-interview-ai/
├── shared/
│   └── schemas/
│       └── cv.schema.js                    # Zod: pastedCv, parsedData (5 khối), cvParseOutput, cvAnalyzeOutput
├── server/
│   └── src/
│       ├── middlewares/
│       │   ├── upload.middleware.js        # multer memoryStorage (<= 5MB) + bắt LIMIT_FILE_SIZE -> 413
│       │   └── rateLimit.middleware.js     # Bổ sung aiRateLimiter (10 req/phút/userId)
│       ├── utils/
│       │   └── quota.service.js            # Atomic Reserve-Commit-Refund (dailyParseQuota, dailyCvQuota)
│       ├── ai/
│       │   ├── guardrails/
│       │   │   ├── pdf.processor.js        # %PDF- magic bytes, pageCount <= 5, density/Unicode check, 3-page PDF slice
│       │   │   ├── pii.masker.js           # extractPiiSignals() + maskPiiInRam() (VN phone, email, CCCD, address)
│       │   │   └── injection.guard.js      # wrapUntrustedXml() + detectPromptInjection()
│       │   ├── scoring/
│       │   │   └── rubric.calculator.js    # calculateCvScore() xác định 100% từ BARS 0..5 & weights
│       │   ├── prompts/
│       │   │   └── v1.0/
│       │   │       ├── cvParse.prompt.js   # Prompt bóc tách 5 khối + isValidCv + tái cấu trúc 2 cột
│       │   │       └── cvAnalyze.prompt.js # Prompt chấm BARS 0..5 Evidence-first + XYZ/STAR placeholders
│       │   ├── gateway/
│       │   │   ├── telemetry.logger.js     # Ghi bất đồng bộ Zero-PII vào ai_telemetry_logs
│       │   │   ├── gemini.adapter.js       # @google/genai Structured Outputs + inline PDF Vision
│       │   │   ├── mock.adapter.js         # Deterministic mock cho test & dev không cần API key
│       │   │   └── llm.gateway.js          # Timeout, Exp. Backoff (1s->3s), Zod validation & 1-shot Repair Loop
│       │   └── orchestrators/
│       │       └── cv.orchestrator.js      # parseAndValidateCv() & analyzeCvAgainstJd()
│       ├── modules/
│       │   └── cv/
│       │       ├── cv.service.js           # parseCv, getCvDetail, updateDraft, analyzeCv, compareCvs, deleteCv
│       │       ├── cv.controller.js
│       │       └── cv.routes.js            # /workspaces/:workspaceId/cvs/* & /cvs/*
│       └── tests/
│           ├── guardrails.unit.test.js     # Unit tests: 20+ case PII VN, PDF magic bytes/quality, Injection, Rubric calc
│           └── cv-pipeline.integration.test.js # Supertest: 6 API CV + EC-PDF-01..09 + Quota Race/Refund + Compare
└── client/
    └── src/
        ├── api/
        │   └── cv.api.js                   # parsePdf, parseText, getCv, updateDraft, analyzeCv, compareCvs, deleteCv
        ├── hooks/
        │   ├── useWorkspaceDetail.js
        │   └── useCvDraft.js               # Quản lý 5 khối + auto-save localStorage chống mất dữ liệu khi F5
        ├── components/
        │   ├── CvUploadModal.jsx           # Tab Tải PDF (drag-drop, check >5MB tức thì) / Tab Dán text + Retry giữ file
        │   ├── DuplicateCvDialog.jsx       # Hộp thoại EC-PDF-09: xem báo cáo cũ hay tiếp tục
        │   ├── QuotaBadge.jsx              # Hiển thị lượt còn lại + đồng hồ đếm ngược 00:00 (GMT+7)
        │   └── RewriteSuggestionCard.jsx   # Hiển thị trước/sau + highlight nổi bật biến giữ chỗ [X%], [N người dùng]
        └── pages/
            ├── WorkspaceDetailPage.jsx     # Trung tâm 1 Workspace: JD, danh sách CV v1/v2, nút Tải CV & So sánh
            ├── CvDraftEditorPage.jsx       # Màn hình Human-in-the-loop sửa 5 khối trước khi chấm
            ├── CvReportPage.jsx            # Báo cáo điểm tổng, 5 tiêu chí BARS + Evidence, Gap Map, Rewrite
            └── CvComparePage.jsx           # Đối chiếu v1 vs v2 + cảnh báo rubricVersionMismatch (CF-04)
```

---

## 5. Task Breakdown & Dependency Graph

```mermaid
flowchart LR
    T1["T-01: Shared CV Schemas & Server Deps"] --> T2["T-02: PDF Processor, PII Masker & Injection Guard"]
    T1 --> T3["T-03: LLM Gateway, Prompts v1.0 & Rubric Calc"]
    T2 --> T4["T-04: Atomic Quota Service & CV Module APIs"]
    T3 --> T4
    T4 --> T5["T-05: Unit Tests (Guardrails) & Integration Tests"]
    T1 --> T6["T-06: FE CV API, Hooks & Upload/Draft Components"]
    T6 --> T7["T-07: FE Workspace Detail, Report & Compare Pages"]
    T5 --> T8["T-08: Phase X Verification (Tests, Lint, Build, Security)"]
    T7 --> T8
```

### Detailed Tasks

| ID | Task Name | Agent & Skills | Priority | Dependencies | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **T-01** | Cài dependencies Backend (`multer`, `pdf-parse`, `pdf-lib`, `@google/genai`) & viết `shared/schemas/cv.schema.js` | `backend-specialist` (`clean-code`, `api-patterns`) | P0 | None | **IN:** `AI_ARCHITECTURE.md` §4.1–4.2 & `API_CONTRACT.md` §4.4.<br>**OUT:** `shared/schemas/cv.schema.js`, cập nhật `shared/schemas/index.js` & `server/package.json`.<br>**VERIFY:** `npm install` sạch; Zod schema validate chính xác cả 5 khối `parsedData` lẫn 2 output LLM. |
| **T-02** | Xây dựng 3 lớp Guardrails: `pdf.processor.js`, `pii.masker.js`, `injection.guard.js` | `security-auditor` + `backend-specialist` (`vulnerability-scanner`) | P0 | T-01 | **IN:** `SPEC.md` §4.1 (`EC-PDF-01..08`, `CF-03`) & `AI_ARCHITECTURE.md` §2–3.<br>**OUT:** `pdf.processor.js` (`%PDF-`, ≤5 trang, mật độ chữ `<150`, lỗi Unicode `>12%`, cắt ≤3 trang Vision), `pii.masker.js` (trích `piiSignals` + che PII VN không che nhầm `Java 21`/`03/2026`), `injection.guard.js` (XML wrap + escape + heuristic).<br>**VERIFY:** Pass 100% unit tests trong T-05. |
| **T-03** | Xây dựng LLM Gateway, Gemini Adapter, Mock Adapter, Prompts `v1.0`, Zero-PII Telemetry & `rubric.calculator.js` | `backend-specialist` (`nodejs-best-practices`, `architecture`) | P0 | T-01 | **IN:** `AI_ARCHITECTURE.md` §3–5 & `RUBRIC_CONFIG.md`.<br>**OUT:** `llm.gateway.js` (timeout, retry `1s→3s`, Zod 1-shot Repair), `gemini.adapter.js`, `mock.adapter.js`, `telemetry.logger.js`, `prompts/v1.0/{cvParse,cvAnalyze}.prompt.js`, `rubric.calculator.js`, `cv.orchestrator.js`.<br>**VERIFY:** Tính điểm xác định khớp công thức `RUBRIC_CONFIG.md` đến 0.1; không ghi PII vào `ai_telemetry_logs`. |
| **T-04** | Xây dựng `quota.service.js`, `upload.middleware.js`, `aiRateLimiter` & 6 API của `modules/cv/*` | `backend-specialist` (`api-patterns`, `database-design`) | P0 | T-02, T-03 | **IN:** `API_CONTRACT.md` §4.4 & `DB_SCHEMA.md` §2.4, §3.1.<br>**OUT:** `POST /workspaces/:id/cvs/parse`, `GET /cvs/:cvId`, `PATCH /cvs/:cvId/draft`, `POST /cvs/:cvId/analyze`, `GET /workspaces/:id/cvs/compare`, `DELETE /cvs/:cvId`.<br>**VERIFY:** Đủ 6 endpoint đúng Envelope, Reserve–Commit–Refund nguyên tử, khóa JD Workspace khi có CV `ANALYZED` đầu tiên, chống IDOR `404`. |
| **T-05** | Viết Unit Tests Guardrails & Integration Tests CV Pipeline (`Vitest` + `Supertest`) | `test-engineer` (`testing-patterns`, `webapp-testing`) | P0 | T-04 | **IN:** Toàn bộ `EC-PDF-01..09`, `CF-01..04`, `EC-QTA-01,02,04`.<br>**OUT:** `guardrails.unit.test.js` (20+ case PII VN, Injection, PDF, Rubric) & `cv-pipeline.integration.test.js`.<br>**VERIFY:** `npm run test:server` pass 100% (cả Gate 2 cũ + CV Pipeline mới). |
| **T-06** | Xây dựng Frontend CV API, Hooks (`useWorkspaceDetail`, `useCvDraft` auto-save) & Components (`CvUploadModal`, `DuplicateCvDialog`, `QuotaBadge`, `RewriteSuggestionCard`) | `frontend-specialist` (`frontend-architecture`, `frontend-design`) | P1 | T-01 | **IN:** `DESIGN.md` & `API_CONTRACT.md` §4.4.<br>**OUT:** `cv.api.js`, 2 custom hooks, 4 UI components tuân thủ sharp `2px`, Emerald `#059669`, Phosphor icons, chặn file `>5MB` ngay ở client, giữ file để Retry khi lỗi mạng. |
| **T-07** | Xây dựng 4 màn hình cốt lõi & nối Route từ `WorkspacesPage`: `WorkspaceDetailPage`, `CvDraftEditorPage` (HITL), `CvReportPage`, `CvComparePage` | `frontend-specialist` (`frontend-design`, `web-design-guidelines`) | P1 | T-06 | **IN:** `SPEC.md` (`FR-C03`–`FR-C06`).<br>**OUT:** 4 pages đầy đủ trạng thái Loading Skeleton / Empty / Error, form sửa 5 khối JSON có auto-save `localStorage`, bảng so sánh v1 vs v2 kèm cảnh báo `rubricVersionMismatch`.<br>**VERIFY:** `npm run lint:client` (0 errors, 0 warnings) & `npm run build:client` pass. |
| **T-08** | Phase X Verification (Tests, Security Scan, Lint, Build, MSW sync) | `test-engineer` + `security-auditor` (`verify-changes`, `vulnerability-scanner`) | P0 | T-05, T-07 | **IN:** Toàn bộ repo.<br>**OUT:** Báo cáo kiểm chứng đầy đủ & cập nhật `[x]` trong Phase X.<br>**VERIFY:** `npm run test:server`, `npm run lint:client`, `npm run build:client`, `security_scan.py` đều đạt chuẩn. |

---

## 6. Real-World Edge Cases & Mitigation Matrix

| Tình huống thực tế | Cách xử lý cụ thể trong Implementation |
| :--- | :--- |
| **Ứng viên đổi tên ảnh `.jpg`/`.docx` thành `cv.pdf`** | Kiểm tra 5 byte đầu Buffer (`%PDF-`) trước khi đưa vào `pdf-lib`/`pdf-parse` → trả `400 INVALID_FILE_SIGNATURE` + nút chuyển nhanh sang tab *"Dán văn bản CV"*. |
| **CV Canva không có text hoặc PDF tiếng Việt lỗi font VNI/TCVN3** | Nếu `charsPerPage < 150` hoặc tỷ lệ ký tự lỗi `> 12%`, cắt tối đa 3 trang đầu bằng `pdf-lib` gửi thẳng Gemini Vision → gắn `extractionMethod: "vision"` và cảnh báo minh bạch trên màn hình HITL. |
| **Ứng viên sửa 5 khối JSON gần xong thì lỡ bấm F5** | `useCvDraft` tự động lưu bản nháp vào `localStorage` theo `cv_draft_${cvId}` sau mỗi thay đổi (debounce 500ms) và tự xóa khi bấm *"Xác nhận & Phân tích"* thành công. |
| **Tranh chấp Quota khi còn đúng 1 lượt hoặc lỗi LLM giữa chừng** | `quota.service.js` chạy `updateOne(upsert)` → `findOneAndUpdate({ used: { $lt: limit } }, { $inc: 1 })` → nếu LLM/Zod lỗi sau retry thì tự động `$inc: -1` (Refund) và báo rõ cho người dùng. |
| **Bỏ rơi bản nháp DRAFT không bấm phân tích** | MongoDB TTL Index `expiresAt: now + 24h` tự dọn sạch; khi bấm phân tích thành công gán `expiresAt: null` để lưu vĩnh viễn. |
| **Thiếu `GEMINI_API_KEY` khi dev/demo local** | Nếu `LLM_PROVIDER=mock` (hoặc chưa cấu hình key trong test), `llm.gateway.js` tự dùng `MockLlmAdapter` trả dữ liệu hợp lệ qua đúng Zod schema để không block việc test luồng. |

---

## 7. Phase X: Final Verification Checklist

- [x] **P0 — Unit Tests Guardrails:** `guardrails.unit.test.js` (6 suites: VN PII Masking bảo toàn `Java 21`, `React 19`, `03/2026`, `GPA`, GitHub URL; PDF `%PDF-` / `>5` trang / Vision fallback; Prompt Injection EN+VI+XML escape; Rubric calculator) **PASS 100%**.
- [x] **P0 — Integration Tests (`Supertest`):** `cv-pipeline.integration.test.js` + `gate2.integration.test.js` (**17/17 tests PASS**): 6 API CV, `EC-PDF-01/04/07`, Quota Reserve–Commit–Refund (`EC-QTA-02`), JD Lock (`CF-02`), Compare `v1` vs `v2` + `rubricVersionMismatch` (`CF-04`), Zero-PII `ai_telemetry_logs` (`NFR-03`).
- [x] **P0 — Frontend Lint & Build:** `npm run lint:client` (**0 errors, 0 warnings** trên 30 files) & `npm run build:client` (**PASS** 628ms).
- [x] **P0 — Security Scan:** `security_scan.py` xác nhận **0 dangerous code patterns** trên 96 files (không có secret lộ trong mã nguồn).
- [ ] **P1 — Git Hygiene:** Commit nhánh `feature/ai-cv-ingestion-gap` tách theo scope `feat(shared)`, `feat(ai)`, `feat(be)`, `feat(fe)` theo [RULE.md](docs/RULE.md).
