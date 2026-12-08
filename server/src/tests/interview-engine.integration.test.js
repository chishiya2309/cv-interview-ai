import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';

const SAMPLE_JD =
  'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT, Unit Testing (Jest) và Git workflow.';

const SAMPLE_CV_TEXT = `
NGUYỄN VĂN B — BACKEND INTERN
GitHub: https://github.com/nguyenvanb-dev
MỤC TIÊU: Sinh viên năm 4 CNTT định hướng Backend Node.js và MongoDB.
KỸ NĂNG: Node.js, Express.js, MongoDB, JavaScript, REST API, JWT, Git, Docker
DỰ ÁN: E-Commerce REST API — Xây dựng RESTful API xác thực JWT và tối ưu truy vấn MongoDB.
HỌC VẤN: Đại học CNTT — Kỹ thuật Phần mềm (GPA 3.5/4.0).
`;

describe('Week 2 Days 11-13 — Adaptive Interview Engine Integration Suite', () => {
  let mongod;
  let app;
  let token;
  let workspaceId;
  let analyzedCvId;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Interview Candidate',
      email: 'interview.candidate@example.com',
      password: 'Password123',
    });
    token = reg.body.data.accessToken;

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Backend Intern Node.js',
        targetLevel: 'Intern',
        jdText: SAMPLE_JD,
      });
    workspaceId = ws.body.data.id;

    const parsed = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({ pastedText: SAMPLE_CV_TEXT });
    analyzedCvId = parsed.body.data.cv.id;

    await request(app)
      .post(`/api/v1/cvs/${analyzedCvId}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmParsedData: true });
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('1. Starts interview, enforces single-active 409, handles HINT cap, Idempotency-Key, stale turn, and early exit ABANDONED (K < 2)', async () => {
    const startRes = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: analyzedCvId });

    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.data.session.id;
    expect(startRes.body.data.session.status).toBe('IN_PROGRESS');
    expect(startRes.body.data.session.interviewPlan).toHaveLength(5);
    expect(startRes.body.data.remainingQuota.remaining).toBe(2);

    // Single-active constraint (EC-INT-01)
    const dupStart = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: analyzedCvId });
    expect(dupStart.status).toBe(409);
    expect(dupStart.body.error.code).toBe('ACTIVE_INTERVIEW_EXISTS');

    // Hint #1 succeeds (EC-INT-09)
    const hint1 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ expectedTurnIndex: 0, action: 'HINT' });
    expect(hint1.status).toBe(200);
    expect(hint1.body.data.nextAction).toBe('HINT');
    expect(hint1.body.data.topicControls.canRequestHint).toBe(false);

    // Hint #2 on same topic rejected
    const hint2 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ expectedTurnIndex: 0, action: 'HINT' });
    expect(hint2.status).toBe(409);
    expect(hint2.body.error.code).toBe('HINT_LIMIT_REACHED');

    // Submit Turn 0 with Idempotency-Key
    const turn0Key = randomUUID();
    const ans0 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', turn0Key)
      .send({
        expectedTurnIndex: 0,
        action: 'ANSWER',
        answerText:
          'Em tách Access Token ngắn hạn 15 phút lưu trong RAM để gửi Bearer header và Refresh Token 7 ngày lưu trong HttpOnly cookie kèm hash DB để thu hồi an toàn.',
        inputMode: 'voice_edited',
      });
    expect(ans0.status).toBe(200);
    expect(ans0.body.data.currentTurnIndex).toBe(1);

    // Replay with exact same Idempotency-Key -> 200 idempotentReplay (EC-INT-02)
    const replay0 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', turn0Key)
      .send({
        expectedTurnIndex: 0,
        action: 'ANSWER',
        answerText: 'Duplicate payload',
      });
    expect(replay0.status).toBe(200);
    expect(replay0.body.data.idempotentReplay).toBe(true);

    // Stale expectedTurnIndex with NEW key -> 409 STALE_SESSION_STATE (EC-INT-04)
    const stale = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 0,
        action: 'SKIP',
      });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('STALE_SESSION_STATE');
    expect(stale.body.error.details.latestSession.currentTurnIndex).toBe(1);

    // End early with only K = 1 answered topic -> ABANDONED, no report (CF-05)
    const endEarly = await request(app)
      .post(`/api/v1/interviews/${sessionId}/end`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'USER_EARLY_EXIT' });
    expect(endEarly.status).toBe(200);
    expect(endEarly.body.data.sessionStatus).toBe('ABANDONED');
    expect(endEarly.body.data.reportId).toBeNull();
  });

  it('2. Updates Rolling Summary after 2 turns and generates immutable 3-axis Scorecard when K >= 2', async () => {
    const startRes = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: analyzedCvId });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.data.session.id;

    // Answer Topic 0 (detailed >= 60 chars -> mock advances to NEXT_TOPIC)
    const t0 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 0,
        action: 'ANSWER',
        answerText:
          'Trong dự án E-Commerce em dùng JWT Access Token 15 phút trên RAM và Refresh Token 7 ngày lưu HttpOnly cookie kết hợp rotation để phát hiện đánh cắp token.',
        inputMode: 'text',
      });
    expect(t0.status).toBe(200);
    expect(t0.body.data.currentTopicIndex).toBe(1);

    // Answer Topic 1 (turn 2 completed -> Rolling Summary compressed)
    const t1 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 1,
        action: 'ANSWER',
        answerText:
          'Em thiết kế compound index theo quy tắc ESR (Equality, Sort, Range) trên collection orders của MongoDB và kiểm tra bằng explain executionStats để giảm collection scan.',
        inputMode: 'text',
      });
    expect(t1.status).toBe(200);
    expect(t1.body.data.answeredTopicsCount).toBe(2);

    const sessionRes = await request(app)
      .get(`/api/v1/interviews/${sessionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body.data.session.rollingSummary.length).toBeGreaterThan(20);

    // End session with K = 2 >= 2 -> COMPLETED + Scorecard created (CF-05)
    const endRes = await request(app)
      .post(`/api/v1/interviews/${sessionId}/end`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'USER_EARLY_EXIT' });
    expect(endRes.status).toBe(200);
    expect(endRes.body.data.sessionStatus).toBe('COMPLETED');
    expect(endRes.body.data.isPartial).toBe(true);
    expect(endRes.body.data.reportId).toBeTruthy();

    // Fetch immutable 3-axis Scorecard
    const scRes = await request(app)
      .get(`/api/v1/interviews/${sessionId}/scorecard`)
      .set('Authorization', `Bearer ${token}`);
    expect(scRes.status).toBe(200);
    expect(scRes.body.data.reportType).toBe('INTERVIEW_SCORECARD');
    expect(scRes.body.data.totalScore).toBeGreaterThan(0);
    expect(scRes.body.data.interviewScorecard.topicEvaluations).toHaveLength(2);

    // Workspace interview history includes both sessions
    const listRes = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/interviews`)
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(2);
  });
});
