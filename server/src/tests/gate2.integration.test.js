import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { JobWorkspace } from '../models/JobWorkspace.model.js';
import { env } from '../config/env.js';

const SAMPLE_JD_TEXT =
  'Chúng tôi tìm kiếm Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, Git workflow và có ít nhất 1 đồ án thực tế.';

describe('Verification Gate 2 — Core MERN Integration Suite', () => {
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
    if (mongod) {
      await mongod.stop();
    }
  });

  it('GET /api/v1/health returns standard envelope and X-Request-Id', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.meta.requestId).toMatch(/^req_/);
    expect(res.headers['x-request-id']).toBe(res.body.meta.requestId);
  });

  it('FR-G03: Blocks unauthenticated guest from protected workspace routes (401)', async () => {
    const res = await request(app).get('/api/v1/workspaces');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('FR-G02: Registers candidate, normalizes email, issues HttpOnly refresh cookie, and blocks duplicates', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Nguyễn Văn An',
      email: 'An.Nguyen@Example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.email).toBe('an.nguyen@example.com');
    expect(res.body.data.user.role).toBe('candidate');

    const cookies = res.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.startsWith('refreshToken=') && c.includes('HttpOnly'))).toBe(
      true
    );

    const dup = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Duplicate User',
      email: 'an.nguyen@example.com',
      password: 'Password123',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('FR-G02: Rotates refresh token and revokes token on logout', async () => {
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'an.nguyen@example.com',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);

    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(204);

    const afterLogout = await agent.post('/api/v1/auth/refresh');
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('FR-G02: Enforces login brute-force rate limit (5 failed attempts -> 429)', async () => {
    const targetEmail = 'bruteforce.test@example.com';
    await request(app).post('/api/v1/auth/register').send({
      fullName: 'Brute Force Target',
      email: targetEmail,
      password: 'Password123',
    });

    for (let i = 0; i < 5; i += 1) {
      const failRes = await request(app).post('/api/v1/auth/login').send({
        email: targetEmail,
        password: 'WrongPassword999',
      });
      expect(failRes.status).toBe(401);
    }

    const blockedRes = await request(app).post('/api/v1/auth/login').send({
      email: targetEmail,
      password: 'WrongPassword999',
    });
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.error.code).toBe('LOGIN_RATE_LIMITED');
  });

  it('FR-C01, CF-02, NFR-02: Workspace CRUD, JD lock enforcement, clone, and IDOR 404 isolation', async () => {
    const candA = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Candidate A',
      email: 'cand.a@example.com',
      password: 'Password123',
    });
    const candB = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Candidate B',
      email: 'cand.b@example.com',
      password: 'Password123',
    });

    const tokenA = candA.body.data.accessToken;
    const tokenB = candB.body.data.accessToken;

    // Reference endpoints
    const sampleJdsRes = await request(app)
      .get('/api/v1/sample-jds')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(sampleJdsRes.status).toBe(200);
    expect(sampleJdsRes.body.data.items.length).toBeGreaterThanOrEqual(3);

    // Create Workspace
    const createRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Backend Intern Node.js - Demo',
        targetLevel: 'Intern',
        jdText: SAMPLE_JD_TEXT,
      });
    expect(createRes.status).toBe(201);
    const workspaceId = createRes.body.data.id;

    // IDOR check: Candidate B must receive 404 (not 403 or 200)
    const idorRead = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(idorRead.status).toBe(404);
    expect(idorRead.body.error.code).toBe('RESOURCE_NOT_FOUND');

    // CF-02: Simulate locked JD after CV ANALYZED
    await JobWorkspace.updateOne({ _id: workspaceId }, { $set: { isJdLocked: true } });

    const blockedJdEdit = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ targetLevel: 'Junior' });
    expect(blockedJdEdit.status).toBe(409);
    expect(blockedJdEdit.body.error.code).toBe('JD_LOCKED_AFTER_ANALYSIS');

    // Title rename is still allowed when JD is locked
    const renameOk = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Backend Intern Node.js - Renamed' });
    expect(renameOk.status).toBe(200);
    expect(renameOk.body.data.title).toBe('Backend Intern Node.js - Renamed');

    // Clone workspace unlocked
    const cloneRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/clone`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ targetLevel: 'Fresher' });
    expect(cloneRes.status).toBe(201);
    expect(cloneRes.body.data.isJdLocked).toBe(false);
    expect(cloneRes.body.data.targetLevel).toBe('Fresher');

    // Delete original workspace
    const delRes = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delRes.status).toBe(204);
  });

  it('RBAC & EC-QTA-07: Candidate blocked from admin (403); Admin locks candidate immediately', async () => {
    const candRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Lockable Candidate',
      email: 'lockable@example.com',
      password: 'Password123',
    });
    const candToken = candRes.body.data.accessToken;
    const candId = candRes.body.data.user.id;

    // Candidate cannot access /api/v1/admin/*
    const forbiddenAdmin = await request(app)
      .get('/api/v1/admin/health')
      .set('Authorization', `Bearer ${candToken}`);
    expect(forbiddenAdmin.status).toBe(403);
    expect(forbiddenAdmin.body.error.code).toBe('FORBIDDEN_ROLE');

    // Admin logs in and locks candidate
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken;

    const adminHealth = await request(app)
      .get('/api/v1/admin/health')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminHealth.status).toBe(200);

    const lockRes = await request(app)
      .patch(`/api/v1/admin/users/${candId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'locked', lockReason: 'Automated spam test' });
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.data.status).toBe('locked');

    // Even with unexpired Access Token, candidate is immediately blocked (EC-QTA-07)
    const afterLock = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${candToken}`);
    expect(afterLock.status).toBe(403);
    expect(afterLock.body.error.code).toBe('ACCOUNT_LOCKED');
  });
});
