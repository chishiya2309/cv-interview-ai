import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { createGeneralRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { AiTelemetryLog } from '../models/AiTelemetryLog.model.js';
import { signAccessToken } from '../utils/token.js';

describe('Day 14 — Per-Account Rate Limiting & Zero-PII Admin APIs Integration Suite', () => {
  let mongod;
  let app;
  let adminToken;
  let candidateToken;
  let candidateId;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();

    // Login seeded admin
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
    });
    adminToken = adminLogin.body.data.accessToken;

    // Register a candidate
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Candidate Observability',
      email: 'cand.obs@example.com',
      password: 'Password123',
    });
    candidateToken = reg.body.data.accessToken;
    candidateId = reg.body.data.user.id;
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('1. Isolates rate-limit counters strictly per account (User A 429 does NOT block User B on same IP)', async () => {
    const miniApp = express();
    miniApp.use(createGeneralRateLimiter({ windowMs: 60_000, max: 2 }));
    miniApp.get('/ping', (_req, res) => res.status(200).json({ ok: true }));

    const tokenA = signAccessToken({ id: 'account_A', role: 'candidate' });
    const tokenB = signAccessToken({ id: 'account_B', role: 'candidate' });

    expect(
      (await request(miniApp).get('/ping').set('Authorization', `Bearer ${tokenA}`)).status
    ).toBe(200);
    expect(
      (await request(miniApp).get('/ping').set('Authorization', `Bearer ${tokenA}`)).status
    ).toBe(200);

    // 3rd request from Account A -> 429 RATE_LIMIT_EXCEEDED
    const blockedA = await request(miniApp)
      .get('/ping')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(blockedA.status).toBe(429);
    expect(blockedA.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(blockedA.headers['retry-after']).toBe('60');

    // Account B on the exact same localhost IP is completely unaffected -> 200 OK
    const allowedB = await request(miniApp)
      .get('/ping')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(allowedB.status).toBe(200);
  });

  it('2. Blocks candidate role from /api/v1/admin/* with 403 FORBIDDEN_ROLE', async () => {
    const res = await request(app)
      .get('/api/v1/admin/observability?range=7d')
      .set('Authorization', `Bearer ${candidateToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('3. Returns accurate Zero-PII token, error, latency, Zod, and PDF stats on GET /api/v1/admin/observability', async () => {
    await AiTelemetryLog.insertMany([
      {
        taskType: 'PDF_PARSE',
        provider: 'openai_compatible',
        model: 'claude-haiku-4-5',
        promptTokens: 400,
        completionTokens: 200,
        estimatedCostUsd: 0.0012,
        latencyMs: 1200,
        status: 'SUCCESS',
        zodFirstPassSuccess: true,
        retryCount: 0,
        pdfExtractionOutcome: 'text',
        injectionSuspected: false,
      },
      {
        taskType: 'CV_ANALYZE',
        provider: 'openai_compatible',
        model: 'claude-haiku-4-5',
        promptTokens: 1500,
        completionTokens: 800,
        estimatedCostUsd: 0.0048,
        latencyMs: 3600,
        status: 'SUCCESS',
        zodFirstPassSuccess: false,
        retryCount: 1,
        pdfExtractionOutcome: null,
        injectionSuspected: true,
      },
      {
        taskType: 'INTERVIEW_TURN',
        provider: 'openai_compatible',
        model: 'claude-haiku-4-5',
        promptTokens: 600,
        completionTokens: 0,
        estimatedCostUsd: 0.0005,
        latencyMs: 5200,
        status: 'FAILED',
        errorCode: '429_RATE_LIMIT',
        zodFirstPassSuccess: null,
        retryCount: 3,
        pdfExtractionOutcome: null,
        injectionSuspected: false,
      },
    ]);

    const res = await request(app)
      .get('/api/v1/admin/observability?range=7d')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.overview.totalLlmCalls).toBe(3);
    expect(data.overview.totalPromptTokens).toBe(2500);
    expect(data.overview.totalCompletionTokens).toBe(1000);
    expect(data.overview.totalRetries).toBe(4);
    expect(data.overview.successRate).toBe(66.7);
    expect(data.pdfExtractionBreakdown.text).toBe(1);
    expect(data.zodReliability.firstPassSuccessCount).toBe(1);
    expect(data.zodReliability.retriedAndSucceededCount).toBe(1);
    expect(data.errorBreakdown).toEqual([{ errorCode: '429_RATE_LIMIT', count: 1 }]);
    expect(data.securitySignals.promptInjectionFlaggedCount).toBe(1);
    expect(data.byTaskType.length).toBe(3);
    expect(data.dailyTrend.length).toBeGreaterThanOrEqual(1);

    // Zero-PII assertion: no email/CV/JD text leaked in observability response
    const serialized = JSON.stringify(data);
    expect(serialized).not.toContain('cand.obs@example.com');
  });

  it('4. Supports Admin user listing, custom quota override, rubric validation (sum=100%), and Sample JD CRUD', async () => {
    const usersRes = await request(app)
      .get('/api/v1/admin/users?search=cand.obs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.data.items).toHaveLength(1);
    expect(usersRes.body.data.items[0].todayUsage).toBeDefined();

    // Custom quota override
    const quotaRes = await request(app)
      .patch(`/api/v1/admin/users/${candidateId}/quota`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dailyCvQuota: 12, dailyInterviewQuota: 6 });
    expect(quotaRes.status).toBe(200);
    expect(quotaRes.body.data.customQuotaOverride.dailyCvQuota).toBe(12);

    // Invalid rubric weights (sum !== 100) -> 400 INVALID_RUBRIC_WEIGHTS
    const badRubric = await request(app)
      .put('/api/v1/admin/config/rubrics')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rubrics: {
          Intern: {
            cvWeights: { C1: 50, C2: 50, C3: 10, C4: 0, C5: 0 },
            interviewWeights: { technical: 45, structure: 30, practical: 25 },
          },
          Fresher: {
            cvWeights: { C1: 30, C2: 30, C3: 15, C4: 15, C5: 10 },
            interviewWeights: { technical: 45, structure: 25, practical: 30 },
          },
          Junior: {
            cvWeights: { C1: 30, C2: 35, C3: 20, C4: 5, C5: 10 },
            interviewWeights: { technical: 40, structure: 20, practical: 40 },
          },
        },
      });
    expect(badRubric.status).toBe(400);
    expect(badRubric.body.error.code).toBe('INVALID_RUBRIC_WEIGHTS');

    // Valid rubric weights -> increments rubricVersion to 2
    const goodRubric = await request(app)
      .put('/api/v1/admin/config/rubrics')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rubrics: {
          Intern: {
            cvWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 },
            interviewWeights: { technical: 45, structure: 30, practical: 25 },
          },
          Fresher: {
            cvWeights: { C1: 30, C2: 30, C3: 15, C4: 15, C5: 10 },
            interviewWeights: { technical: 45, structure: 25, practical: 30 },
          },
          Junior: {
            cvWeights: { C1: 30, C2: 35, C3: 20, C4: 5, C5: 10 },
            interviewWeights: { technical: 40, structure: 20, practical: 40 },
          },
        },
      });
    expect(goodRubric.status).toBe(200);
    expect(goodRubric.body.data.rubricVersion).toBe(2);

    // Sample JD Create -> Update -> Delete
    const createdJd = await request(app)
      .post('/api/v1/admin/sample-jds')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'QA Automation Intern (Playwright / Jest)',
        roleCategory: 'QA',
        targetLevel: 'Intern',
        jdText:
          'Chúng tôi tìm kiếm thực tập sinh QA Automation biết viết kịch bản kiểm thử E2E bằng Playwright, kiểm thử API RESTful bằng Postman/Supertest và hiểu quy trình CI/CD GitHub Actions.',
      });
    expect(createdJd.status).toBe(201);
    const jdId = createdJd.body.data.id;

    const updatedJd = await request(app)
      .patch(`/api/v1/admin/sample-jds/${jdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(updatedJd.status).toBe(200);
    expect(updatedJd.body.data.isActive).toBe(false);

    const deletedJd = await request(app)
      .delete(`/api/v1/admin/sample-jds/${jdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deletedJd.status).toBe(204);
  });
});
