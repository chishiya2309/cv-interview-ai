# Kế hoạch: Chống Timeout AI với Retry + Provider Failover & UX Thử lại

## Overview
Khi người dùng tải lên hoặc nhấn **Xác nhận & Phân tích** cho CV v2, đôi khi kết nối tới proxy LLM chính (`openai_compatible` / `gpt.teamsoclo.site/v1`) bị treo vượt quá 60 giây. Hiện tại `server/src/ai/gateway/llm.gateway.js` đang ném lỗi `AI_TIMEOUT` ngay ở lần thử đầu tiên mà **không retry** và **không tự động chuyển sang provider dự phòng** (dù hệ thống đã cấu hình sẵn cả `openai_compatible` và `gemini`), khiến người dùng phải chờ 60s rồi nhận toast lỗi.

Kế hoạch này bổ sung cơ chế **Timeout Retry (1 lần)** + **Automatic Provider Failover (`openai_compatible` ↔ `gemini`)** trong `llm.gateway.js`, ghi nhận đầy đủ vào `AiTelemetryLog`, đồng thời nâng giới hạn chờ Axios và hiển thị nút **Thử lại ngay** trên UI.

## Project Type
**WEB (Full-stack: Node.js AI Gateway + React 19 Frontend)**

## Success Criteria
- [ ] Khi provider chính gặp `AI_TIMEOUT` (hết thời gian chờ mỗi lượt 40s), `llm.gateway.js` tự động:
  1. Nếu có provider dự phòng (có API key cấu hình sẵn): **failover ngay sang provider dự phòng** (VD: `openai_compatible` → `gemini` hoặc ngược lại) để tránh lặp lại kết nối đang bị nghẽn.
  2. Nếu không có provider dự phòng: **retry tối đa 1 lần** trên cùng provider sau delay ngắn (1s).
- [ ] Tổng ngân sách thời gian ở server cho `PDF_PARSE` và `CV_ANALYZE` nằm trong ~85–90s (mỗi lượt 40–45s), nhỏ hơn giới hạn Axios phía client (`120_000` ms) để client không cắt ngang khi server đang failover.
- [ ] `AiTelemetryLog` ghi chính xác `provider`, `model` thực tế đã xử lý thành công sau failover, cùng `retryCount` và `errorCode` (`504_TIMEOUT` nếu vẫn thất bại sau khi đã retry/failover).
- [ ] Phía Frontend:
  - `client/src/api/cv.api.js`: nâng `timeout` của `parseCvPdfApi`, `parseCvTextApi`, `analyzeCvApi` lên `120_000` ms.
  - `client/src/api/axiosClient.js`: phân biệt lỗi `ECONNABORTED` (Axios timeout) với lỗi mất mạng chung để báo thông điệp tiếng Việt chính xác.
  - `client/src/pages/CvDraftEditorPage.jsx` & `client/src/components/CvUploadModal.jsx`: hiển thị banner lỗi kèm nút **Thử lại ngay** khi gặp `AI_TIMEOUT` / `AI_PROVIDER_ERROR` mà không mất file PDF hay dữ liệu bản nháp.
- [ ] Unit tests trong `server/src/tests/resilience.unit.test.js` kiểm chứng đầy đủ case `AI_TIMEOUT` retry & provider failover; `client` lint + build pass.

## Tech Stack
- **Backend (`server`)**: `server/src/ai/gateway/llm.gateway.js`, `server/src/ai/orchestrators/cv.orchestrator.js`, Vitest unit tests.
- **Frontend (`client`)**: `client/src/api/cv.api.js`, `client/src/api/axiosClient.js`, `client/src/pages/CvDraftEditorPage.jsx`, `client/src/components/CvUploadModal.jsx`.

## File Structure
```text
server/src/
├── ai/
│   ├── gateway/
│   │   └── llm.gateway.js             # [MODIFY] Timeout retry (1x) + automatic secondary provider failover + telemetry
│   └── orchestrators/
│       └── cv.orchestrator.js         # [MODIFY] Per-attempt timeoutMs: 45_000 (fits 2 attempts within 120s client budget)
└── tests/
    └── resilience.unit.test.js        # [MODIFY] Add unit tests for AI_TIMEOUT retry & provider failover

client/src/
├── api/
│   ├── axiosClient.js                 # [MODIFY] Map ECONNABORTED to AI_TIMEOUT message in extractApiError
│   └── cv.api.js                      # [MODIFY] Bump parse/analyze Axios timeout to 120_000 ms
├── components/
│   └── CvUploadModal.jsx              # [MODIFY] Add inline "Thử lại ngay" button inside error banner on timeout
└── pages/
    └── CvDraftEditorPage.jsx          # [MODIFY] Add inline retry banner when analyze hits timeout/provider error
```

## Task Breakdown

| Task ID | Name | Agent | Skills | Priority | Dependencies |
|---------|------|-------|--------|----------|--------------|
| T1 | Bổ sung Timeout Retry + Secondary Provider Failover vào `llm.gateway.js` & `cv.orchestrator.js` | `backend-specialist` | `clean-code`, `nodejs-best-practices` | P1 | None |
| T2 | Nâng timeout Axios & thêm UX "Thử lại ngay" ở `client/` | `frontend-specialist` | `frontend-design`, `clean-code` | P1 | None |
| T3 | Thêm unit tests cho Timeout Retry & Provider Failover trong `resilience.unit.test.js` | `test-engineer` | `testing-patterns`, `verify-changes` | P2 | T1 |
| T4 | Chạy xác minh toàn bộ (Server Vitest + Client Lint & Build) | `frontend-specialist` | `lint-and-validate`, `verify-changes` | P2 | T1, T2, T3 |

### Chi tiết từng Task (INPUT → OUTPUT → VERIFY)

- [x] **T1 — Cập nhật `llm.gateway.js` và `cv.orchestrator.js`**
  - **INPUT:** `server/src/ai/gateway/llm.gateway.js` (hiện chỉ có `resolveActiveProvider()` trả về 1 provider và không retry `AI_TIMEOUT`) và `cv.orchestrator.js` (`timeoutMs: 60_000`).
  - **OUTPUT:**
    - Thêm `resolveProviderChain()` trả về danh sách có thứ tự `[primary, fallback?]` dựa trên `env.LLM_PROVIDER` và các API key đã cấu hình (`OPENAI_COMPAT_API_KEY`, `GEMINI_API_KEY`). Nếu đang chạy `mock` hoặc chỉ có 1 key thì mảng có 1 phần tử.
    - Cập nhật `invokeProviderWithTimeout(params, timeoutMs, providerTarget)` để gọi đúng `providerTarget` (`openai_compatible` | `gemini` | `mock`).
    - Trong `callWithRetry`:
      - Nếu gặp `AI_TIMEOUT`:
        - Nếu còn provider dự phòng chưa thử trong `providerChain` → tăng `retryCount += 1`, chuyển ngay sang provider dự phòng và gọi lại (không chờ backoff dài).
        - Nếu không có provider dự phòng và chưa retry timeout lần nào (`timeoutRetries < 1`) → tăng `retryCount += 1`, chờ delay ngắn (`1000ms` hoặc `10ms` khi test) rồi retry 1 lần trên cùng provider.
      - Nếu gặp lỗi retryable (`429`/`5xx`) và đã hết lượt retry trên provider chính nhưng vẫn còn provider dự phòng → chuyển sang provider dự phòng thay vì bỏ cuộc ngay.
    - Đảm bảo `recordAiTelemetry` luôn ghi đúng `lastProvider`, `lastModel`, `retryCount`, và `errorCode` (`504_TIMEOUT` khi cuối cùng vẫn timeout).
    - Trong `cv.orchestrator.js`: đặt `timeoutMs: 45_000` cho `PDF_PARSE` và `CV_ANALYZE` (đủ nhanh để phát hiện socket treo trong 45s và còn dư thời gian cho lượt retry/failover trong ngân sách 120s của client).
  - **VERIFY:** Chạy `npx vitest run src/tests/resilience.unit.test.js` trong `server/` — toàn bộ test cũ & test mới đều pass.

- [x] **T2 — Cập nhật `axiosClient.js`, `cv.api.js`, `CvUploadModal.jsx`, `CvDraftEditorPage.jsx`**
  - **INPUT:** 4 file frontend đang dùng timeout 90s và chỉ hiện toast lỗi khi `CV_ANALYZE` timeout.
  - **OUTPUT:**
    - `cv.api.js`: nâng `timeout` lên `120_000` cho `parseCvPdfApi`, `parseCvTextApi`, `analyzeCvApi`.
    - `axiosClient.js`: trong `extractApiError`, nếu `err?.code === 'ECONNABORTED'` → trả về `{ code: 'AI_TIMEOUT', message: 'Hệ thống AI phản hồi quá thời gian cho phép. Dữ liệu của bạn vẫn được giữ nguyên, vui lòng thử lại.' }`.
    - `CvUploadModal.jsx`: thêm nút **Thử lại ngay** ngay trong khung lỗi khi `['AI_TIMEOUT', 'AI_PROVIDER_ERROR', 'NETWORK_ERROR'].includes(error.code)`.
    - `CvDraftEditorPage.jsx`: lưu state `analyzeError` khi `handleConfirmAnalyze` lỗi và hiển thị banner cảnh báo gọn ngay đầu trang kèm nút **Thử lại phân tích ngay** (giữ nguyên toàn bộ dữ liệu nháp đang chỉnh).
  - **VERIFY:** `npm --prefix client run lint && npm --prefix client run build` pass với 0 warnings, 0 errors.

- [x] **T3 — Thêm unit tests trong `server/src/tests/resilience.unit.test.js`**
  - **INPUT:** `server/src/tests/resilience.unit.test.js`.
  - **OUTPUT:** Bổ sung 3 test case:
    1. `AI_TIMEOUT` lần 1 → tự động retry 1 lần và thành công ở lần 2 (`retryCount === 1`).
    2. `AI_TIMEOUT` cả 2 lần → ném đúng `AppError(504, 'AI_TIMEOUT')` và ghi telemetry `504_TIMEOUT`.
    3. Provider chính timeout → tự động failover sang provider dự phòng và trả về kết quả thành công từ provider dự phòng.
  - **VERIFY:** Chạy `npx vitest run src/tests/resilience.unit.test.js` pass 100%.

- [x] **T4 — Final Verification**
  - **INPUT:** Toàn bộ thay đổi tại `server/` và `client/`.
  - **OUTPUT:** Xác nhận toàn bộ unit tests, lint và build đều xanh.
  - **VERIFY:** Chạy `npm --prefix server run test -- src/tests/resilience.unit.test.js` và `npm --prefix client run lint && npm --prefix client run build`.

## Phase X: Verification Checklist
- [x] `server` unit tests (`resilience.unit.test.js`) pass 100% (7/7 passed)
- [x] `npm --prefix client run lint` pass (0 warnings, 0 errors)
- [x] `npm --prefix client run build` thành công (`vite build` 846ms)
- [x] Sửa lỗi crash trang `/workspaces/:id/compare` (`newlyMatchedSkills` vs `newlyMatched`) cho TC_015
- [ ] Kiểm tra thực tế: upload `1-cv-1col-standard-v2.pdf`, phân tích, và mở `/workspaces/:id/compare` (TC_015)
