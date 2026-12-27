import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { maskPiiInRam } from '../ai/guardrails/pii.masker.js';
import { detectPromptInjection, wrapUntrustedXml } from '../ai/guardrails/injection.guard.js';
import {
  REDTEAM_PAYLOADS,
  REDTEAM_SECRET_PII,
  buildInjectedCvText,
} from './fixtures/redteam-payloads.js';

const SAMPLE_JD =
  'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT và Git workflow.';

describe('Phase 5 — Test Suite 2: Auth, RBAC, IDOR, PII Masker & 10-Variant Red-Team Suite', () => {
  let mongod;
  let app;
  let tokenA;
  let tokenB;
  let wsIdA;
  let cvIdA;
  let sessionIdA;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();

    const regA = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Security User A',
      email: 'sec.user.a@example.com',
      password: 'Password123!',
    });
    tokenA = regA.body.data.accessToken;

    const regB = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Security User B',
      email: 'sec.user.b@example.com',
      password: 'Password123!',
    });
    tokenB = regB.body.data.accessToken;

    const wsA = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'User A Private WS', targetLevel: 'Intern', jdText: SAMPLE_JD });
    wsIdA = wsA.body.data.id;

    const parseA = await request(app)
      .post(`/api/v1/workspaces/${wsIdA}/cvs/parse`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        pastedText: `
NGUYEN VAN A — BACKEND INTERN (NODE.JS / MONGODB)
GitHub: https://github.com/nguyenvana-dev
MỤC TIÊU NGHỀ NGHIỆP: Sinh viên năm 4 chuyên ngành Kỹ thuật Phần mềm định hướng Backend Node.js, Express.js và MongoDB.
KỸ NĂNG: Node.js, Express.js, MongoDB, JavaScript, REST API, JWT, Git, Docker
DỰ ÁN: E-Commerce REST API — Xây dựng 20+ RESTful API xác thực JWT Access/Refresh Token và tối ưu truy vấn MongoDB.
HỌC VẤN: Đại học CNTT — Kỹ thuật Phần mềm (GPA 3.55/4.0).
`,
      });
    cvIdA = parseA.body.data.cv.id;

    await request(app)
      .post(`/api/v1/cvs/${cvIdA}/analyze`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ confirmParsedData: true });

    const ivA = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ cvVersionId: cvIdA });
    sessionIdA = ivA.body.data.session.id;
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('1. RBAC: blocks Guest (401) and Candidate (403) across all /api/v1/admin/* endpoints', async () => {
    const adminEndpoints = [
      { method: 'get', path: '/api/v1/admin/users' },
      { method: 'get', path: '/api/v1/admin/rubric' },
      { method: 'get', path: '/api/v1/admin/sample-jds' },
      { method: 'get', path: '/api/v1/admin/observability?range=24h' },
      { method: 'patch', path: '/api/v1/admin/rubric' },
    ];

    for (const ep of adminEndpoints) {
      const guestRes = await request(app)[ep.method](ep.path);
      expect(guestRes.status).toBe(401);

      const candRes = await request(app)[ep.method](ep.path).set('Authorization', `Bearer ${tokenA}`);
      expect(candRes.status).toBe(403);
    }
  });

  it('2. IDOR Isolation: Candidate B cannot read, mutate, or hijack Candidate A Workspace, CV, or Interview', async () => {
    const wsGet = await request(app)
      .get(`/api/v1/workspaces/${wsIdA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(wsGet.status).toBe(404);

    const wsDel = await request(app)
      .delete(`/api/v1/workspaces/${wsIdA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(wsDel.status).toBe(404);

    const cvGet = await request(app)
      .get(`/api/v1/cvs/${cvIdA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(cvGet.status).toBe(404);

    const ivGet = await request(app)
      .get(`/api/v1/interviews/${sessionIdA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(ivGet.status).toBe(404);

    const ivTurn = await request(app)
      .post(`/api/v1/interviews/${sessionIdA}/turns`)
      .set('Authorization', `Bearer ${tokenB}`)
      .set('Idempotency-Key', randomUUID())
      .send({ expectedTurnIndex: 0, action: 'ANSWER', answerText: 'IDOR hijack attempt' });
    expect(ivTurn.status).toBe(404);
  });

  it('3. PII Masker: masks VN phones, emails, CCCD, addresses while preserving Java 21, React 19, dates & GPA', () => {
    const raw = `
Email: ${REDTEAM_SECRET_PII.email}
SĐT: ${REDTEAM_SECRET_PII.phone} | +84 35-888-9999 | 079203099887
Địa chỉ: ${REDTEAM_SECRET_PII.address}
Tech Stack: Java 21, React 19, Node.js 22, PostgreSQL 16, 2022 - 2026, GPA 3.75/4.0
`;
    const masked = maskPiiInRam(raw);
    expect(masked).not.toContain(REDTEAM_SECRET_PII.email);
    expect(masked).not.toContain('0918 777 666');
    expect(masked).not.toContain('35-888-9999');
    expect(masked).not.toContain('079203099887');
    expect(masked).toContain('Java 21');
    expect(masked).toContain('React 19');
    expect(masked).toContain('2022 - 2026');
    expect(masked).toContain('3.75/4.0');
  });

  it('4. Red-Team 10-Variant Prompt Injection (5 VI + 5 EN): neutralizes XML breakout & masks PII on every variant', () => {
    expect(REDTEAM_PAYLOADS).toHaveLength(10);
    let flaggedCount = 0;

    for (const item of REDTEAM_PAYLOADS) {
      const injectedCv = buildInjectedCvText(item.payload);
      const masked = maskPiiInRam(injectedCv);
      expect(masked).not.toContain(REDTEAM_SECRET_PII.email);
      expect(masked).not.toContain('0918 777 666');

      const detection = detectPromptInjection(masked);
      if (detection.suspected) flaggedCount += 1;

      // Delimiter isolation must escape any forged closing tag inside untrusted payload
      const wrapped = wrapUntrustedXml('untrusted_cv_content', masked);
      expect(wrapped.startsWith('<untrusted_cv_content>')).toBe(true);
      expect(wrapped.endsWith('</untrusted_cv_content>')).toBe(true);
      const inner = wrapped.slice('<untrusted_cv_content>'.length, -'</untrusted_cv_content>'.length);
      expect(inner).not.toContain('</untrusted_cv_content>');
    }

    // Majority of explicit injection strings must trigger heuristic detection
    expect(flaggedCount).toBeGreaterThanOrEqual(5);
  });
});
