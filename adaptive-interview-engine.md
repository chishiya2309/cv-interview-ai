# Plan: Adaptive Mock Interview Engine (Week 2 — Days 11–13)

> **Branch:** `feature/adaptive-interview-engine`  
> **Specs:** `docs/SPEC.md` (`FR-C07..C10`, `CF-05`, `CF-06`, `EC-INT-01..09`), `docs/API_CONTRACT.md` (§4.5), `docs/AI_ARCHITECTURE.md` (§4–5), `docs/DB_SCHEMA.md`, `DESIGN.md`

---

## 1. Architecture & Core Invariants

1. **Finite State Machine (FSM):**
   - `CREATED` → `IN_PROGRESS` ⇄ `PROCESSING_TURN` → `SCORING` → `COMPLETED` | `ABANDONED` | `EXPIRED`.
   - **Single Active Session (`EC-INT-01`):** Enforced by MongoDB Partial Unique Index `{ userId: 1, partialFilterExpression: { isActive: true } }`.
   - **24h Auto-Expire (`EC-INT-07`):** On `GET /interviews/active` and `GET /interviews/:sessionId`, if `lastActivityAt` > 24h and session is active → auto-transition to `EXPIRED` (`isActive: false`) so the user can either score (`K >= 2`) or start a fresh session.
2. **Concurrency, Idempotency & Fault Recovery:**
   - **Idempotency-Key (`EC-INT-02`):** Required UUID v4 header on `POST /interviews/:sessionId/turns`; duplicate keys return cached turn result (`200 OK`) without re-calling LLM.
   - **Atomic Turn Lock + 90s Lease Timeout (`EC-INT-03..05`):** Single `findOneAndUpdate` checks `status: 'IN_PROGRESS'` (or `PROCESSING_TURN` with `lockedAt < now - 90s`) AND `currentTurnIndex === expectedTurnIndex`. Returns `409 TURN_IN_PROGRESS` or `409 STALE_SESSION_STATE` (with `details.latestSession`).
   - **LLM Failure Rollback (`EC-INT-06`):** If LLM/Zod fails after retry, rollback `status` to `IN_PROGRESS`, `lockedAt: null` — candidate answer is preserved on client.
3. **Hard DB Guardrails (No LLM Self-Counting):**
   - `followUpCount < 2` per topic (`MAIN` + up to 2 `FOLLOW_UP`s).
   - `hintCount < 1` per topic (`EC-INT-09`, action `HINT` gives a concise nudge without advancing topic).
   - `turns.length < 15` hard session cap.
   - **Rolling Summary (`FR-C09`):** From turn 3+, compress prior turns into `rollingSummary` to keep token usage bounded.
4. **Deterministic 3-Axis Scorecard (`FR-C10`, `CF-05`):**
   - Backend computes exact weighted `topicScore` and `totalScore` (0–100) from LLM 0–5 BARS axes (`technical`, `structure`, `practical`) × `activeConfig.rubrics[targetLevel].interviewWeights`.
   - Early exit (`POST /end`): `K < 2` → `ABANDONED` (no `EvaluationReport`); `K >= 2` → `COMPLETED` with `isPartial: K < N`, `includeInDefaultAvg: (K / N) >= 0.5`.
   - Quota (`dailyInterviewQuota`, 3/day): Atomic 2-step Reserve–Commit–Refund on `POST /interviews` only (turns & scoring never consume daily quota).

---

## 2. File Breakdown

### Shared (`shared/schemas/`)
- `interview.schema.js`: Zod schemas for `startInterviewSchema`, `submitTurnSchema` (`ANSWER` | `HINT` | `SKIP`, `inputMode: text | voice_edited`), `endInterviewSchema`, LLM outputs (`interviewPlanLlmSchema`, `interviewTurnLlmSchema`, `interviewScorecardLlmSchema`).
- Export from `shared/schemas/index.js`.

### Backend AI & Scoring (`server/src/ai/`)
- `scoring/interview.calculator.js`: Deterministic 3-axis weighted score calculator + `isPartial` / `includeInDefaultAvg` logic.
- `prompts/v1.0/interviewPlan.prompt.js`: Generates 5 CV+JD grounded technical topics + Question 1.
- `prompts/v1.0/interviewTurn.prompt.js`: Adaptive interviewer turn prompt (respecting hard DB `allowedActions` + `rollingSummary` + `<candidate_answer>` XML fence).
- `prompts/v1.0/interviewScorecard.prompt.js`: Per-topic 3-axis BARS evaluation (`technical`, `structure`, `practical`) + strengths, improvements, ideal outline.
- `orchestrators/interview.orchestrator.js`: Orchestrates `planAndStart`, `processTurn`, and `scoreSession` via `callLlmStructured` (with deterministic support in `mock.adapter.js`).

### Backend Module (`server/src/modules/interview/`)
- `interview.service.js`: `getActiveInterview`, `startInterview`, `getInterviewSession`, `submitInterviewTurn`, `endInterview`, `getInterviewScorecard`, `listWorkspaceInterviews`.
- `interview.controller.js` & `interview.routes.js` wired in `server/src/app.js` + `auth.service.js` (`activeInterview` in `GET /auth/me`).

### Frontend (`client/src/`)
- `api/interview.api.js`: Axios client for all 7 interview endpoints (with `Idempotency-Key` UUID v4 generator and 90s timeout).
- `hooks/useSpeechToText.js`: Web Speech API (`vi-VN`) hook with graceful fallback banner if browser unsupported + editable transcript (`inputMode: 'voice_edited'` per `CF-06`).
- `pages/InterviewRoomPage.jsx`: Split layout — left: live 5-topic progress stepper + controls (`Xin gợi ý`, `Bỏ qua`, `Kết thúc sớm`); right: chat transcript + mic/text answer box + `AiProcessingOverlay` / inline typing state.
- `pages/InterviewScorecardPage.jsx`: Immutable 3-axis Scorecard (overall score, `isPartial` badge, 3-axis BARS averages, expandable per-topic evidence, strengths, improvements, ideal answer outline).
- Wire into `App.jsx`, `WorkspaceDetailPage.jsx` ("Bắt đầu Phỏng vấn" button + interview history list), and `CvReportPage.jsx` ("Luyện phỏng vấn từ CV này" CTA).

---

## 3. Verification Plan
- **Unit tests (`server/src/tests/interview.unit.test.js`):** Deterministic 3-axis score math, `CF-05` partial rules (`K=1`, `K=2`, `K=3/5`), hard DB counter enforcement.
- **Integration tests (`server/src/tests/interview-engine.integration.test.js`):** Start session (quota reserve & single-active `409`), idempotent duplicate turn (`EC-INT-02`), stale `expectedTurnIndex` (`409 STALE_SESSION_STATE`), hint cap (`EC-INT-09`), early exit `ABANDONED` (`K < 2`) vs `COMPLETED` (`K >= 2`), full scorecard persistence.
- **Client checks:** `oxlint` (0 errors/warnings) + `vite build` PASS.
