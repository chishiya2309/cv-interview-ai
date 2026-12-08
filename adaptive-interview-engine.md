# Plan: Adaptive Mock Interview Engine (Week 2 — Days 11–13)

> **Status:** Planning Complete — Ready for `/create`  
> **Target Branch:** `feature/adaptive-interview-engine` (branched from `feature/ai-cv-ingestion-gap`)  
> **Confirmed Scope:** Full-stack Backend Engine + Frontend Interview Room (Text + Web Speech API `vi-VN`) + 3-Axis Scorecard + Inline Bit Thinking Indicator + Full Overlay on Init/Scoring  
> **Specs Referenced:** `docs/SPEC.md` (`FR-C07..C10`, `CF-05`, `CF-06`, `EC-INT-01..09`), `docs/API_CONTRACT.md` (§4.5), `docs/AI_ARCHITECTURE.md` (§4.3), `docs/DB_SCHEMA.md`, `DESIGN.md`

---

## 1. Finite State Machine (FSM) & Spec Alignment

To maintain 100% consistency with `InterviewSession.model.js` and `API_CONTRACT.md`, the conceptual states map cleanly to our canonical DB enum:

| Conceptual State | Canonical DB `status` | `isActive` | Meaning & Transition Rule |
| :--- | :--- | :---: | :--- |
| Init | `CREATED` | `true` | Temporary lock during `POST /interviews` while generating 5 topics + Q1. Deleted + Quota refunded on LLM failure. |
| `in_progress` | `IN_PROGRESS` | `true` | Waiting for candidate input (`ANSWER` / `HINT` / `SKIP`) or early termination. |
| `processing` | `PROCESSING_TURN` | `true` | Atomic lock (`lockedAt = now`) while LLM evaluates current turn. Auto-recovers if `lockedAt` > 90s (`EC-INT-05`). |
| Scoring | `SCORING` | `true` | Atomic lock while LLM generates 3-axis Scorecard (`TASK_3C`). Rolls back to `IN_PROGRESS` on LLM error. |
| `completed` | `COMPLETED` | `false` | Finished all 5 topics, hit 15-turn cap, or ended early with `K >= 2` (`isPartial: K < N`). Immutable `EvaluationReport` created. |
| `terminated_early` (`K < 2`) | `ABANDONED` | `false` | Ended early with `answeredTopicsCount < 2`. **No** `EvaluationReport` created (`CF-05`). |
| Timeout (> 24h) | `EXPIRED` | `false` | Auto-transitioned when `now - lastActivityAt > 24h` (`EC-INT-07`). User can still call `/end` to score if `K >= 2`. |

---

## 2. Core Invariants, Security & Real-World Edge Cases

1. **Single Active Session (`EC-INT-01`):** Enforced at DB layer via Partial Unique Index `{ userId: 1, partialFilterExpression: { isActive: true } }`. Duplicate `POST /interviews` returns `409 ACTIVE_INTERVIEW_EXISTS` with `details.activeSessionId`.
2. **Idempotent Turn Submission (`EC-INT-02`):** `POST /interviews/:sessionId/turns` requires `Idempotency-Key` (UUID v4). Before acquiring lock, Backend checks `turns.find(t => t.idempotencyKey === key)` — if found, returns cached turn response (`200 OK`) without calling LLM or mutating state.
3. **Atomic Lock + Optimistic Concurrency (`EC-INT-03..05`):**
   - Single `findOneAndUpdate` filter:
     - `_id: sessionId`, `userId`, `currentTurnIndex: expectedTurnIndex`
     - `$or: [{ status: 'IN_PROGRESS' }, { status: 'PROCESSING_TURN', lockedAt: { $lt: now - 90_000 } }]`
   - Update: `$set: { status: 'PROCESSING_TURN', lockedAt: now }`.
   - If `null`: fetch session to disambiguate `404 RESOURCE_NOT_FOUND` vs `409 SESSION_NOT_ACTIVE` vs `409 TURN_IN_PROGRESS` vs `409 STALE_SESSION_STATE` (returning `details.latestSession` for instant multi-tab resync).
4. **LLM Failure Rollback (`EC-INT-06`):** Wrap LLM call in `try/catch`; on failure, atomically restore `status: 'IN_PROGRESS', lockedAt: null`. Client keeps the candidate's typed/spoken answer intact for one-click retry.
5. **Hard DB Guardrails (Never Trust LLM Self-Counting):**
   - `followUpCount < 2` per topic (`MAIN` + max 2 `FOLLOW_UP`s = 3 questions max/topic).
   - `hintCount < 1` per topic (`EC-INT-09`). `action: "HINT"` returns a concise nudge without advancing topic or counting as an answer.
   - `turns.length < 15` hard session ceiling.
   - Backend computes exact `allowedActions` array and passes it to LLM; if LLM recommends a disallowed action, Backend deterministically overrides it (`FOLLOW_UP -> NEXT_TOPIC -> COMPLETE`).
6. **Rolling Summary Cadence (`FR-C09`):**
   - Triggered every 2 turns (when `completedTurnsCount >= 2` and `completedTurnsCount % 2 === 0`, and continuously updated thereafter).
   - Prompt sends: `contextSnapshot` (compact CV+JD summary) + `rollingSummary` (<= 250 words) + only the last 2 raw turns → keeps input tokens bounded and latency fast on `claude-haiku-4-5`.
7. **Security (`vulnerability-scanner`):**
   - Strict IDOR protection (`userId` ownership check on all `:sessionId` / `:workspaceId` routes, returning `404` on mismatch).
   - Wrap candidate answers in `<candidate_answer>...</candidate_answer>` XML fences + `sanitizeUserInput` injection guard before LLM calls.
   - Mask any accidental PII in candidate answers before sending to LLM; Zero-PII telemetry logging (`ai_telemetry_logs`).
   - Apply `aiRateLimiter` (`10 req/min`) to `POST /interviews`, `/turns`, `/end`.
   - Quota (`dailyInterviewQuota`, 3/day): Reserve–Commit–Refund **only** on `POST /interviews` (turns & scoring never deduct daily quota).
8. **Deterministic 3-Axis Scorecard (`FR-C10`, `CF-05`):**
   - LLM outputs only `evidence` + integer `0..5` per axis (`technical`, `structure`, `practical`), `strengths`, `improvements`, `idealAnswerOutline`, and `overallFeedback`.
   - Backend `interview.calculator.js` computes:
     - `topicScore = round1((tech/5)*wTech + (struct/5)*wStruct + (prac/5)*wPrac)`
     - `axisAverages` across `K` answered topics
     - `totalScore = round1(avg(topicScores))`
     - `completionRatio = round2(K / N)`, `isPartial = K < N`, `includeInDefaultAvg = (K / N) >= 0.5`.

---

## 3. Task Breakdown & Agent Assignments

### Phase 1: Shared Contracts (`backend-specialist`)
| Task | Files | Details |
| :--- | :--- | :--- |
| 1.1 | `shared/schemas/interview.schema.js` | Zod schemas: `TOPIC_TAGS` (12 enum values), `startInterviewSchema`, `submitTurnSchema` (`ANSWER`/`HINT`/`SKIP`, `inputMode`), `endInterviewSchema`, `interviewInitLlmSchema`, `interviewTurnLlmSchema`, `interviewScorecardLlmSchema`. |
| 1.2 | `shared/schemas/index.js` | Re-export all interview schemas. |

### Phase 2: AI Prompts, Calculator & Orchestrator (`backend-specialist`)
| Task | Files | Details |
| :--- | :--- | :--- |
| 2.1 | `server/src/ai/scoring/interview.calculator.js` | Pure deterministic 3-axis weighted score calculator + `CF-05` partial/avg flags. |
| 2.2 | `server/src/ai/prompts/v1.0/interviewInit.prompt.js` | `TASK_3A`: CV+JD+Gap Analysis → 5 anchored topics (12 standardized `topicTag`s) + natural Vietnamese opening Q1. |
| 2.3 | `server/src/ai/prompts/v1.0/interviewTurn.prompt.js` | `TASK_3B`: Adaptive turn prompt with `allowedActions`, `rollingSummary` cadence, STT-tolerance (`CF-06`), `<candidate_answer>` XML fence. |
| 2.4 | `server/src/ai/prompts/v1.0/interviewScorecard.prompt.js` | `TASK_3C`: Per-topic 3-axis BARS evaluation (`evidence` before `score`) over full raw `turns[]`. |
| 2.5 | `server/src/ai/orchestrators/interview.orchestrator.js` | `generateInterviewInit`, `evaluateInterviewTurn`, `generateInterviewScorecard` via `callLlmStructured` (`timeoutMs: 60_000`). |
| 2.6 | `server/src/ai/gateway/mock.adapter.js` | Add deterministic mock handlers for `INTERVIEW_INIT`, `INTERVIEW_TURN`, and `INTERVIEW_SCORE` for offline dev & integration tests. |

### Phase 3: Backend Interview Module & API (`backend-specialist`)
| Task | Files | Details |
| :--- | :--- | :--- |
| 3.1 | `server/src/modules/interview/interview.service.js` | Implement all 7 use cases: `getActiveInterview` (with 24h auto-expire), `startInterview` (quota reserve/refund), `getInterviewSession` (auto-unlock 90s lease), `submitInterviewTurn` (idempotency + atomic lock + rolling summary + hard DB counters + auto-complete scoring), `endInterview` (`K < 2 -> ABANDONED`, `K >= 2 -> COMPLETED`), `getInterviewScorecard`, `listWorkspaceInterviews`. |
| 3.2 | `server/src/modules/interview/interview.controller.js` | Parse/validate requests & `Idempotency-Key` header, return standardized `{ success, data }` envelopes. |
| 3.3 | `server/src/modules/interview/interview.routes.js` | Mount 7 REST endpoints per `API_CONTRACT.md` §4.5 with `authenticate`, `requireRole('candidate')`, `aiRateLimiter`. |
| 3.4 | `server/src/app.js`, `server/src/modules/auth/auth.service.js`, `server/src/modules/workspace/workspace.service.js` | Wire `/api/v1/interviews` & `/api/v1/workspaces/:workspaceId/interviews`; populate `activeInterview` in `GET /auth/me` and `interviewCount` in workspace list/detail. |

### Phase 4: Frontend Interview Room, Web Speech API & Scorecard (`frontend-specialist`)
| Task | Files | Details |
| :--- | :--- | :--- |
| 4.1 | `client/src/api/interview.api.js` | Axios calls for all 7 endpoints (`timeout: 90_000` for AI routes, auto UUID v4 `Idempotency-Key` per turn attempt). |
| 4.2 | `client/src/hooks/useSpeechToText.js` | Web Speech API (`vi-VN`, continuous/interim transcript) with clean unsupported-browser detection, mic permission error handling, and editable draft merging (`inputMode: 'voice_edited'`). |
| 4.3 | `client/src/hooks/useInterviewSession.js` | State machine hook: load/resume session, handle `ANSWER`/`HINT`/`SKIP`/`END`, preserve answer on `AI_TIMEOUT`/`502` retry, resync on `409 STALE_SESSION_STATE`, keep stable `Idempotency-Key` across retries of the same answer. |
| 4.4 | `client/src/components/AiProcessingOverlay.jsx` | Extend with `mode="interview_init"` & `mode="interview_score"` + export compact inline `<BitThinkingBubble />` for per-turn chat waiting. |
| 4.5 | `client/src/pages/InterviewRoomPage.jsx` | Split layout (`DESIGN.md` compliant): Left panel (5-topic stepper, follow-up/hint indicators, turn counter `X/15`, `Kết thúc sớm` with clear `CF-05` modal explaining `K < 2` vs `K >= 2`); Right panel (accessible chat feed with `aria-live="polite"`, inline `<BitThinkingBubble />`, composer with text + Web Speech mic toggle + `Xin gợi ý (1/chủ đề)` + `Bỏ qua` + `Ctrl+Enter` send). |
| 4.6 | `client/src/pages/InterviewScorecardPage.jsx` | Immutable 3-axis Scorecard: deterministic total score (`0..100`), `isPartial` / `includeInDefaultAvg` badge, 3-axis BARS progress bars (`Kỹ thuật`, `Cấu trúc`, `Thực tiễn`), expandable per-topic cards (evidence, strengths, improvements, ideal answer outline), overall feedback. |
| 4.7 | `client/src/App.jsx`, `client/src/pages/WorkspaceDetailPage.jsx`, `client/src/pages/CvReportPage.jsx`, `client/src/pages/WorkspacesPage.jsx` | Register `/interviews/:sessionId` and `/interviews/:sessionId/scorecard` routes; add "Luyện phỏng vấn từ CV này" CTA on `CvReportPage` & `WorkspaceDetailPage`, interview history list in `WorkspaceDetailPage`, and active-session resume banner on `WorkspacesPage`. |

### Phase 5: Automated Testing (`test-engineer`)
| Task | Files | Details |
| :--- | :--- | :--- |
| 5.1 | `server/src/tests/interview.unit.test.js` | Unit tests for `interview.calculator.js` (weighted math per Intern/Fresher/Junior, `K=1/2/3/5` partial flags) and hard DB action override guardrails. |
| 5.2 | `server/src/tests/interview-engine.integration.test.js` | Integration tests: start session + quota deduct + single-active `409`; `Idempotency-Key` duplicate (`EC-INT-02`); `409 STALE_SESSION_STATE`; `HINT` cap (`EC-INT-09`); `SKIP` & topic progression; Rolling Summary update every 2 turns; early exit `ABANDONED` (`K < 2`) vs `COMPLETED` (`K >= 2`) + Scorecard persistence. |

---

## Phase X: Verification Checklist

- [x] **Unit & Integration Tests:** `interview.unit.test.js` + `interview-engine.integration.test.js` + existing CV & Gate 2 tests PASS.
- [x] **Static Analysis & Build:** `oxlint` (0 errors, 0 warnings) + `vite build` PASS.
- [x] **Security Audit:** Run `security_scan.py` (0 dangerous patterns), verify IDOR `404`, `Idempotency-Key` enforcement, XML `<candidate_answer>` fencing, and Zero-PII telemetry.
- [x] **Design & Accessibility Check (`web-design-guidelines`):** No purple/violet, no emojis in UI chrome, sharp `2px` radius, Vietnamese-first copy, keyboard support (`Ctrl+Enter`, `Esc`), graceful Web Speech fallback on unsupported browsers.
- [ ] **Manual E2E Smoke Test:** Start interview from analyzed CV (`v1`) → answer with text & mic → test `Xin gợi ý` → test `Bỏ qua` → complete / end early → verify Scorecard persisted in MongoDB Atlas.
