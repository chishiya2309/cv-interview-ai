import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { z } from 'zod';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { generateStructuredOutput } from '../ai/gateway/llm.gateway.js';
import { AiTelemetryLog } from '../models/AiTelemetryLog.model.js';
import { EvaluationReport } from '../models/EvaluationReport.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_SRC_DIR = path.resolve(__dirname, '..');
const REPO_ROOT_DIR = path.resolve(__dirname, '..', '..', '..');

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

describe('Verification Gate 3 — Core APIs E2E & 100% LLM -> Zod Invariant', () => {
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

  it('1. Static Audit: 0 modules outside ai/gateway invoke raw LLM adapters directly', () => {
    const files = collectJsFiles(SERVER_SRC_DIR);
    const forbiddenAdapters = [
      'callGeminiStructured',
      'callOpenAiCompatibleStructured',
      'callMockStructured',
    ];
    const violations = [];

    for (const filePath of files) {
      const normalized = filePath.replace(/\\/g, '/');
      if (
        normalized.includes('/src/ai/gateway/') ||
        normalized.includes('/src/tests/')
      ) {
        continue;
      }
      const content = fs.readFileSync(filePath, 'utf8');
      for (const fnName of forbiddenAdapters) {
        if (content.includes(fnName)) {
          violations.push(`${path.relative(REPO_ROOT_DIR, filePath)} calls ${fnName}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('2. Runtime Invariant: rejects missing zodSchema and blocks malformed LLM output before MongoDB write', async () => {
    // Missing zodSchema fails immediately before calling any provider
    await expect(
      generateStructuredOutput({
        taskType: 'CV_ANALYZE',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        jsonSchema: { type: 'object' },
        zodSchema: null,
      })
    ).rejects.toThrow(/zodSchema/i);

    const reportsBefore = await EvaluationReport.countDocuments();

    // Malformed LLM output fails pass 1 + repair loop -> rejected & logged as ZOD_VALIDATION_ERROR
    const brokenProvider = async () => ({
      provider: 'mock',
      model: 'broken-llm',
      rawText: JSON.stringify({ wrongField: 123 }),
      promptTokens: 30,
      completionTokens: 10,
    });

    await expect(
      generateStructuredOutput({
        taskType: 'CV_ANALYZE',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        jsonSchema: { type: 'object' },
        zodSchema: z.object({ requiredField: z.string().min(5) }),
        providerFn: brokenProvider,
        sleepFn: async () => {},
      })
    ).rejects.toThrow();

    const reportsAfter = await EvaluationReport.countDocuments();
    expect(reportsAfter).toBe(reportsBefore);

    const failedLog = await AiTelemetryLog.findOne({
      status: 'FAILED',
      errorCode: 'ZOD_VALIDATION_ERROR',
    }).lean();
    expect(failedLog).toBeTruthy();
    expect(failedLog.zodFirstPassSuccess).toBe(false);
  });

  it('3. Postman Artifacts: Collection v2.1 and Local Environment JSON are valid and well-structured', () => {
    const colPath = path.join(
      REPO_ROOT_DIR,
      'docs',
      'postman',
      'cv-interview-ai.postman_collection.json'
    );
    const envPath = path.join(
      REPO_ROOT_DIR,
      'docs',
      'postman',
      'cv-interview-ai.local.postman_environment.json'
    );

    const collection = JSON.parse(fs.readFileSync(colPath, 'utf8'));
    const postmanEnv = JSON.parse(fs.readFileSync(envPath, 'utf8'));

    expect(collection.info?.schema).toContain('v2.1.0');
    expect(collection.item.length).toBeGreaterThanOrEqual(6);
    expect(postmanEnv.values.some((v) => v.key === 'baseUrl')).toBe(true);
  });

  it('4. End-to-End Core API Gate: Health -> Auth -> Reference -> Workspace -> CV -> Interview -> Admin', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Gate 3 Candidate',
      email: 'gate3.e2e@example.com',
      password: 'Password123',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.data.accessToken;

    const sampleJds = await request(app)
      .get('/api/v1/sample-jds')
      .set('Authorization', `Bearer ${token}`);
    expect(sampleJds.status).toBe(200);
    expect(sampleJds.body.data.items.length).toBeGreaterThan(0);

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Gate 3 Backend Intern',
        targetLevel: 'Intern',
        jdText:
          'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT và Git workflow.',
      });
    expect(ws.status).toBe(201);
    const workspaceId = ws.body.data.id;

    const parsed = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        pastedText: `
NGUYỄN VĂN C — BACKEND INTERN
GitHub: https://github.com/nguyenvanc-dev
MỤC TIÊU: Sinh viên năm cuối CNTT định hướng phát triển Backend Node.js, Express.js và MongoDB.
KỸ NĂNG: Node.js, Express.js, MongoDB, JavaScript, REST API, JWT, Git, Docker
DỰ ÁN: E-Commerce REST API — Xây dựng RESTful API xác thực JWT và tối ưu truy vấn MongoDB.
HỌC VẤN: Đại học CNTT — Kỹ thuật Phần mềm (GPA 3.55/4.0).
`,
      });
    expect(parsed.status).toBe(201);
    const cvId = parsed.body.data.cv.id;

    const analyzed = await request(app)
      .post(`/api/v1/cvs/${cvId}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmParsedData: true });
    expect(analyzed.status).toBe(200);
    expect(analyzed.body.data.report.totalScore).toBeGreaterThan(0);

    const ivStart = await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: cvId });
    expect(ivStart.status).toBe(201);
    const sessionId = ivStart.body.data.session.id;

    const turn0 = await request(app)
      .post(`/api/v1/interviews/${sessionId}/turns`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedTurnIndex: 0,
        action: 'ANSWER',
        answerText:
          'Em dùng Access Token hạn 15 phút lưu trên RAM và Refresh Token hạn 7 ngày lưu trong HttpOnly cookie kèm hash lưu MongoDB để thu hồi phiên an toàn.',
        inputMode: 'text',
      });
    expect(turn0.status).toBe(200);

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken;

    const obs = await request(app)
      .get('/api/v1/admin/observability?range=24h')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(obs.status).toBe(200);
    expect(obs.body.data.zodReliability.totalStructuredCalls).toBeGreaterThanOrEqual(4);
  });
});
