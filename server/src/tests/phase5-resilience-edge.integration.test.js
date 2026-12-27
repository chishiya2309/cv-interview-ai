import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { InterviewSession } from '../models/InterviewSession.model.js';
import { generateStructuredOutput } from '../ai/gateway/llm.gateway.js';
import { z } from 'zod';

const SAMPLE_JD =
  'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT và Git workflow.';

const SAMPLE_CV = `
NGUYEN VAN RESILIENCE — BACKEND INTERN (NODE.JS / MONGODB)
GitHub: https://github.com/resilience-dev
MỤC TIÊU NGHỀ NGHIỆP: Sinh viên năm 4 chuyên ngành Kỹ thuật Phần mềm định hướng xây dựng hệ thống Backend Node.js chịu tải cao.
KỸ NĂNG: Node.js, Express.js, MongoDB, JavaScript ES6+, REST API, JWT, Redis, Git, Docker
DỰ ÁN: Order API — Xây dựng 25+ RESTful API xác thực JWT Access/Refresh Token, tối ưu compound index MongoDB và viết integration test.
HỌC VẤN: Đại học CNTT — Kỹ thuật Phần mềm (2022 - 2026), GPA 3.55/4.0.
`;

describe('Phase 5 — Test Suite 4: System Resilience (5x Spam Submit, Disconnect Resume, 429 Backoff)', () => {
  let mongod;
  let app;
  let token;
  let workspaceId;
  let cvId;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Resilience Tester',
      email: 'phase5.resilience@example.com',
      password: 'Password123!',
    });
    token = reg.body.data.accessToken;

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Resilience WS', targetLevel: 'Intern', jdText: SAMPLE_JD });
    workspaceId = ws.body.data.id;

    const parsed = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({ pastedText: SAMPLE_CV });
    cvId = parsed.body.data.cv.id;

    await request(app)
      .post(`/api/v1/cvs/${cvId}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmParsedData: true });
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('1. Rapid 5x concurrent submit on same turn: atomic PROCESSING_TURN lock & Idempotency-Key prevent duplicate turns', async () => {
    const startRes = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: cvId });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.data.session.id;

    // Fire 5 concurrent submissions with distinct keys on expectedTurnIndex = 0
    const burst = Array.from({ length: 5 }, (_, idx) =>
      request(app)
        .post(`/api/v1/interviews/${sessionId}/turns`)
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', randomUUID())
        .send({
          expectedTurnIndex: 0,
          action: 'ANSWER',
          answerText: `Spam attempt #${idx + 1}: Em dùng JWT Access Token 15 phút lưu RAM và Refresh Token 7 ngày lưu trong HttpOnly cookie kèm rotation.`,
          inputMode: 'text',
        })
    );

    const results = await Promise.all(burst);
    const successes = results.filter((r) => r.status === 200);
    const rejectedConflicts = results.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(rejectedConflicts).toHaveLength(4);

    // Verify DB only recorded exactly 1 user answer turn
    const doc = await InterviewSession.findById(sessionId).lean();
    expect(doc.currentTurnIndex).toBe(1);
    expect(doc.status).toBe('IN_PROGRESS');

    // Cleanly end this session so next test can start fresh
    await request(app)
      .post(`/api/v1/interviews/${sessionId}/end`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'USER_EARLY_EXIT' });
  });

  it('2. Network disconnect at Question 3 & reconnect: Resume Session restores exact turn, history, and Rolling Summary', async () => {
    const startRes = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: cvId });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.data.session.id;

    // Complete Turn 0 & Turn 1 (arriving at Turn 2 = Question 3)
    const t0 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 0,
        action: 'ANSWER',
        answerText:
          'Em triển khai JWT với Access Token 15 phút và Refresh Token HttpOnly cookie có rotation hash lưu trong MongoDB để chống đánh cắp phiên.',
        inputMode: 'text',
      });
    expect(t0.status).toBe(200);

    const t1 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 1,
        action: 'ANSWER',
        answerText:
          'Em tạo compound index theo quy tắc ESR trên MongoDB và dùng explain executionStats kiểm chứng giảm từ COLLSCAN sang IXSCAN.',
        inputMode: 'text',
      });
    expect(t1.status).toBe(200);
    expect(t1.body.data.currentTurnIndex).toBe(2);

    // Simulate client disconnect & browser reload -> fetch active session via GET /interviews/:id
    const resumed = await request(app)
      .get(`/api/v1/interviews/${sessionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(resumed.status).toBe(200);
    expect(resumed.body.data.session.currentTurnIndex).toBe(2);
    expect(resumed.body.data.session.rollingSummary.length).toBeGreaterThan(20);
    expect(resumed.body.data.session.turns.length).toBeGreaterThanOrEqual(2);

    // Continue answering Question 3 (expectedTurnIndex: 2) seamlessly after reconnect
    const t2 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 2,
        action: 'ANSWER',
        answerText:
          'Khi viết unit và integration test cho Express API, em dùng Vitest kết hợp Supertest và MongoMemoryServer để cô lập dữ liệu hoàn toàn.',
        inputMode: 'text',
      });
    expect(t2.status).toBe(200);
    expect(t2.body.data.currentTurnIndex).toBe(3);

    await request(app)
      .post(`/api/v1/interviews/${sessionId}/end`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'USER_EARLY_EXIT' });
  });

  it('3. Simulated LLM 429 Too Many Requests: triggers Exponential Backoff retries and recovers automatically', async () => {
    let attempts = 0;
    const sleepDelays = [];
    const flaky429Provider = async () => {
      attempts += 1;
      if (attempts <= 2) {
        const err = new Error('Provider rate limit exceeded');
        err.status = 429;
        throw err;
      }
      return {
        provider: 'mock',
        model: 'claude-haiku-4-5',
        rawText: JSON.stringify({ status: 'recovered', score: 4 }),
        promptTokens: 120,
        completionTokens: 35,
      };
    };

    const result = await generateStructuredOutput({
      taskType: 'CV_ANALYZE',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      jsonSchema: { type: 'object' },
      zodSchema: z.object({ status: z.string(), score: z.number() }),
      providerFn: flaky429Provider,
      sleepFn: async (ms) => {
        sleepDelays.push(ms);
      },
    });

    expect(attempts).toBe(3);
    expect(sleepDelays).toHaveLength(2);
    expect(sleepDelays[1]).toBeGreaterThan(sleepDelays[0]);
    expect(result.status).toBe('recovered');
  });
});
