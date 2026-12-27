import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { AiTelemetryLog } from '../models/AiTelemetryLog.model.js';

const GATE4_JD =
  'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT, Redis caching, Unit Testing và Git workflow.';

const SECRET_EMAIL = 'gate4.secret.candidate@private-mail.vn';
const SECRET_PHONE = '0987 654 321';
const SECRET_ADDRESS = '123 Đường Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh';

const GATE4_CV_TEXT = `
LÊ MINH KHÔI — BACKEND INTERN (NODE.JS / MONGODB)
Email: ${SECRET_EMAIL} | SĐT: ${SECRET_PHONE} | Địa chỉ: ${SECRET_ADDRESS}
GitHub: https://github.com/leminhkhoi-backend

MỤC TIÊU NGHỀ NGHIỆP
Sinh viên năm 4 chuyên ngành Kỹ thuật Phần mềm, có nền tảng vững về Node.js, Express.js và MongoDB, mong muốn tham gia xây dựng hệ thống backend chịu tải cao.

KỸ NĂNG KỸ THUẬT
Node.js, Express.js, MongoDB, JavaScript ES6+, RESTful API, JWT, Git, Docker

DỰ ÁN THỰC TẾ
SmartJob API — Backend Developer (Team 3 người)
- Xây dựng 25+ RESTful API với Express.js, xác thực JWT Access/Refresh Token và phân quyền RBAC.
- Thiết kế schema MongoDB và tạo compound index giúp rút ngắn thời gian truy vấn danh sách việc làm.

HỌC VẤN
Đại học Sư phạm Kỹ thuật TP.HCM — Kỹ thuật Phần mềm (2022 - 2026), GPA: 3.60/4.0
`;

describe('Verification Gate 4 — Full Closed-Loop Local E2E Journey (11 Steps)', () => {
  let mongod;
  let app;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('Completes unbroken 11-step journey: Register -> Workspace -> Parse CV (PII masked) -> HITL Edit -> Analyze -> Interview (Hint + 2 Topics + Rolling Summary + Idempotency) -> End -> 3-Axis Scorecard -> Dashboard 3 Pipelines -> Admin Zero-PII Observability', async () => {
    // 1. Register new candidate account
    const regRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Lê Minh Khôi (Gate 4)',
      email: 'gate4.e2e@example.com',
      password: 'Password123!',
    });
    expect(regRes.status).toBe(201);
    const token = regRes.body.data.accessToken;
    expect(token).toBeTruthy();

    const meInitial = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meInitial.status).toBe(200);
    expect(meInitial.body.data.quota.cvAnalyze.limit).toBe(5);
    expect(meInitial.body.data.quota.cvAnalyze.used).toBe(0);
    expect(meInitial.body.data.quota.interview.limit).toBe(3);
    expect(meInitial.body.data.quota.interview.used).toBe(0);

    // 2. Create Job Workspace
    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Backend Intern (Node.js / MongoDB) — Gate 4',
        targetLevel: 'Intern',
        jdText: GATE4_JD,
      });
    expect(wsRes.status).toBe(201);
    const workspaceId = wsRes.body.data.id;

    // 3. Parse CV (with PII present -> must be masked & NOT consume dailyCvQuota)
    const parseRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({ pastedText: GATE4_CV_TEXT });
    expect(parseRes.status).toBe(201);
    const cvId = parseRes.body.data.cv.id;
    expect(parseRes.body.data.cv.status).toBe('DRAFT');
    expect(parseRes.body.data.cv.piiSignals.hasContactInfo).toBe(true);
    expect(parseRes.body.data.cv.piiSignals.hasGithubLink).toBe(true);

    // Ensure parsed JSON does not leak raw PII
    const parsedJsonStr = JSON.stringify(parseRes.body.data.cv.parsedData);
    expect(parsedJsonStr).not.toContain(SECRET_EMAIL);
    expect(parsedJsonStr).not.toContain(SECRET_PHONE);

    // 4. Human-in-the-loop (HITL) Draft Edit
    const currentParsed = parseRes.body.data.cv.parsedData;
    const updatedSkills = Array.from(new Set([...(currentParsed.skills || []), 'Redis', 'Jest']));
    const draftEditRes = await request(app)
      .patch(`/api/v1/cvs/${cvId}/draft`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        parsedData: {
          ...currentParsed,
          skills: updatedSkills,
          summary: `${currentParsed.summary} Đã bổ sung Redis và Jest qua bước HITL.`,
        },
      });
    expect(draftEditRes.status).toBe(200);
    expect(draftEditRes.body.data.cv.parsedData.skills).toContain('Redis');

    // 5. Confirm & Analyze CV -> deterministic score, JD locked, quota consumed (0 -> 1)
    const analyzeRes = await request(app)
      .post(`/api/v1/cvs/${cvId}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmParsedData: true });
    expect(analyzeRes.status).toBe(200);
    const cvReport = analyzeRes.body.data.report;
    expect(cvReport.totalScore).toBeGreaterThan(0);
    expect(cvReport.totalScore).toBeLessThanOrEqual(100);
    expect(cvReport.cvAnalysis.criteriaScores).toHaveLength(5);
    expect(Array.isArray(cvReport.cvAnalysis.matchedSkills)).toBe(true);
    expect(Array.isArray(cvReport.cvAnalysis.rewriteSuggestions)).toBe(true);

    const wsAfterAnalyze = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(wsAfterAnalyze.status).toBe(200);
    expect(wsAfterAnalyze.body.data.isJdLocked).toBe(true);

    const meAfterAnalyze = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meAfterAnalyze.body.data.quota.cvAnalyze.used).toBe(1);

    // 6. Start Adaptive Interview Session from analyzed CV v1
    const startIvRes = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: cvId });
    expect(startIvRes.status).toBe(201);
    const sessionId = startIvRes.body.data.session.id;
    expect(startIvRes.body.data.session.status).toBe('IN_PROGRESS');
    expect(startIvRes.body.data.session.interviewPlan).toHaveLength(5);
    expect(startIvRes.body.data.remainingQuota.remaining).toBe(2);

    // 7a. Turn 0: Request 1 HINT (must succeed and disable further hints for Topic 0)
    const hintRes = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ expectedTurnIndex: 0, action: 'HINT' });
    expect(hintRes.status).toBe(200);
    expect(hintRes.body.data.nextAction).toBe('HINT');
    expect(hintRes.body.data.topicControls.canRequestHint).toBe(false);

    // 7b. Turn 0: Submit ANSWER with Idempotency-Key + verify replay returns same response
    const turn0Key = randomUUID();
    const ans0Res = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', turn0Key)
      .send({
        expectedTurnIndex: 0,
        action: 'ANSWER',
        answerText:
          'Trong SmartJob API, em tách Access Token 15 phút lưu trên memory và Refresh Token 7 ngày lưu trong HttpOnly cookie kèm token rotation trong MongoDB để thu hồi phiên ngay khi phát hiện bất thường.',
        inputMode: 'text',
      });
    expect(ans0Res.status).toBe(200);
    expect(ans0Res.body.data.currentTurnIndex).toBe(1);

    const replay0Res = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', turn0Key)
      .send({
        expectedTurnIndex: 0,
        action: 'ANSWER',
        answerText: 'Duplicate click payload',
      });
    expect(replay0Res.status).toBe(200);
    expect(replay0Res.body.data.idempotentReplay).toBe(true);

    // 7c. Turn 1: Submit ANSWER for Topic 1 -> triggers Rolling Summary after 2 turns
    const ans1Res = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 1,
        action: 'ANSWER',
        answerText:
          'Em áp dụng quy tắc ESR (Equality, Sort, Range) để thiết kế compound index cho collection jobs trên MongoDB, đồng thời đo bằng explain("executionStats") để tránh COLLSCAN và kết hợp Redis cache cho trang chủ.',
        inputMode: 'text',
      });
    expect(ans1Res.status).toBe(200);
    expect(ans1Res.body.data.answeredTopicsCount).toBeGreaterThanOrEqual(2);

    const sessionSnap = await request(app)
      .get(`/api/v1/interviews/${sessionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(sessionSnap.status).toBe(200);
    expect(sessionSnap.body.data.session.rollingSummary.length).toBeGreaterThan(20);

    // 8. End interview early (with K >= 2 answered topics -> COMPLETED + Scorecard generated)
    const endRes = await request(app)
      .post(`/api/v1/interviews/${sessionId}/end`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'USER_EARLY_EXIT' });
    expect(endRes.status).toBe(200);
    expect(endRes.body.data.sessionStatus).toBe('COMPLETED');
    expect(endRes.body.data.reportId).toBeTruthy();

    // 9. Fetch immutable 3-axis Scorecard
    const scorecardRes = await request(app)
      .get(`/api/v1/interviews/${sessionId}/scorecard`)
      .set('Authorization', `Bearer ${token}`);
    expect(scorecardRes.status).toBe(200);
    const scorecard = scorecardRes.body.data;
    expect(scorecard.reportType).toBe('INTERVIEW_SCORECARD');
    expect(scorecard.totalScore).toBeGreaterThan(0);
    expect(scorecard.interviewScorecard.topicEvaluations.length).toBeGreaterThanOrEqual(2);
    for (const topic of scorecard.interviewScorecard.topicEvaluations) {
      expect(topic.axes.technical.score).toBeGreaterThanOrEqual(0);
      expect(topic.axes.structure.score).toBeGreaterThanOrEqual(0);
      expect(topic.axes.practical.score).toBeGreaterThanOrEqual(0);
      expect(topic.idealAnswerOutline).toBeTruthy();
    }

    // 10. Candidate Dashboard Overview — all 3 MongoDB Aggregation Pipelines populated
    const dashRes = await request(app)
      .get('/api/v1/dashboard/overview?includePartial=true')
      .set('Authorization', `Bearer ${token}`);
    expect(dashRes.status).toBe(200);
    const dash = dashRes.body.data;
    expect(dash.summary.totalWorkspaces).toBe(1);
    expect(dash.summary.totalCvAnalyzed).toBe(1);
    expect(dash.summary.totalInterviewsCompleted).toBe(1);
    expect(dash.cvProgression).toHaveLength(1);
    expect(dash.cvProgression[0].versions[0].totalScore).toBe(cvReport.totalScore);
    expect(dash.interviewProgression).toHaveLength(1);
    expect(dash.interviewProgression[0].totalScore).toBe(scorecard.totalScore);
    expect(dash.weakTopics.length).toBeGreaterThanOrEqual(1);

    // 11. Admin Observability — Telemetry recorded & strictly Zero-PII
    const adminLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
    });
    expect(adminLoginRes.status).toBe(200);
    const adminToken = adminLoginRes.body.data.accessToken;

    const obsRes = await request(app)
      .get('/api/v1/admin/observability?range=24h')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(obsRes.status).toBe(200);
    expect(obsRes.body.data.zodReliability.totalStructuredCalls).toBeGreaterThanOrEqual(6);

    const obsJsonStr = JSON.stringify(obsRes.body.data);
    expect(obsJsonStr).not.toContain(SECRET_EMAIL);
    expect(obsJsonStr).not.toContain(SECRET_PHONE);
    expect(obsJsonStr).not.toContain(SECRET_ADDRESS);

    const telemetryDocs = await AiTelemetryLog.find({}).lean();
    const telemetryStr = JSON.stringify(telemetryDocs);
    expect(telemetryStr).not.toContain(SECRET_EMAIL);
    expect(telemetryStr).not.toContain(SECRET_PHONE);
    expect(telemetryStr).not.toContain(SECRET_ADDRESS);
  });
});
