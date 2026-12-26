import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { AiTelemetryLog } from '../models/AiTelemetryLog.model.js';
import { CVVersion } from '../models/CVVersion.model.js';
import { EvaluationReport } from '../models/EvaluationReport.model.js';
import { InterviewSession } from '../models/InterviewSession.model.js';
import { JobWorkspace } from '../models/JobWorkspace.model.js';
import { User } from '../models/User.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_ROOT = path.resolve(__dirname, '..', '..', 'uploads');

describe('FR-C02 & EC-INT-08 — Privacy Erasure, Storage Purge & Telemetry Anonymization Suite', () => {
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

  it('1. Reports accurate data summary, blocks purge on active interview (409), and wipes all private records & disk files while keeping account when force=true', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Privacy Candidate',
      email: 'privacy.keep@example.com',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken;
    const userId = reg.body.data.user.id;

    // Create workspace -> parse CV -> analyze -> start active interview
    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Privacy Test Workspace',
        targetLevel: 'Intern',
        jdText:
          'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT và Git workflow.',
      });
    const wsId = ws.body.data.id;

    const parsed = await request(app)
      .post(`/api/v1/workspaces/${wsId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        pastedText: `
NGUYỄN VĂN D — BACKEND INTERN
MỤC TIÊU: Sinh viên năm 4 CNTT định hướng Backend Node.js, Express.js và MongoDB.
KỸ NĂNG: Node.js, Express.js, MongoDB, JavaScript, REST API, JWT, Git
DỰ ÁN: E-Commerce REST API — Xây dựng API giỏ hàng và xác thực JWT.
HỌC VẤN: Đại học CNTT — Kỹ thuật Phần mềm (GPA 3.4/4.0).
`,
      });
    const cvId = parsed.body.data.cv.id;

    await request(app)
      .post(`/api/v1/cvs/${cvId}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmParsedData: true });

    await request(app)
      .post('/api/v1/interviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ cvVersionId: cvId });

    // Create a simulated disk artifact under server/uploads/<userId> to prove storage purge
    const userUploadDir = path.join(UPLOADS_ROOT, userId);
    await fs.mkdir(userUploadDir, { recursive: true });
    await fs.writeFile(path.join(userUploadDir, 'temp-cv.pdf'), '%PDF-1.4 dummy');

    const summaryRes = await request(app)
      .get('/api/v1/users/me/data-summary')
      .set('Authorization', `Bearer ${token}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.workspacesCount).toBe(1);
    expect(summaryRes.body.data.cvVersionsCount).toBe(1);
    expect(summaryRes.body.data.interviewSessionsCount).toBe(1);
    expect(summaryRes.body.data.evaluationReportsCount).toBe(1);
    expect(summaryRes.body.data.storedFilesOnDisk).toBe(1);

    // Without force=true -> blocked with 409 ACTIVE_INTERVIEW_EXISTS
    const blocked = await request(app)
      .delete('/api/v1/users/me/privacy-data?force=false')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'Password123' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('ACTIVE_INTERVIEW_EXISTS');

    // With force=true -> deletes all 4 business collections + disk artifact, keeps User account
    const purged = await request(app)
      .delete('/api/v1/users/me/privacy-data?force=true')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'Password123' });
    expect(purged.status).toBe(200);
    expect(purged.body.data.deletedCounts.workspaces).toBe(1);
    expect(purged.body.data.deletedCounts.cvVersions).toBe(1);
    expect(purged.body.data.deletedCounts.interviewSessions).toBe(1);
    expect(purged.body.data.deletedCounts.evaluationReports).toBe(1);
    expect(purged.body.data.deletedCounts.filesDeleted).toBe(1);

    expect(await JobWorkspace.countDocuments({ userId })).toBe(0);
    expect(await CVVersion.countDocuments({ userId })).toBe(0);
    expect(await InterviewSession.countDocuments({ userId })).toBe(0);
    expect(await EvaluationReport.countDocuments({ userId })).toBe(0);

    // Account still exists and can fetch /users/me
    const meStillWorks = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meStillWorks.status).toBe(200);
  });

  it('2. Permanently deletes account, anonymizes ai_telemetry_logs.userId to null, and removes user record', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Delete Me Candidate',
      email: 'privacy.delete@example.com',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken;
    const userId = reg.body.data.user.id;

    // Seed a telemetry log linked to this userId
    const log = await AiTelemetryLog.create({
      userId,
      taskType: 'CV_ANALYZE',
      provider: 'mock',
      model: 'mock-v1',
      promptTokens: 100,
      completionTokens: 50,
      status: 'SUCCESS',
    });

    const delRes = await request(app)
      .delete('/api/v1/users/me?force=true')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'Password123' });
    expect(delRes.status).toBe(204);

    // User record is gone
    expect(await User.findById(userId)).toBeNull();

    // Telemetry log preserved for technical metrics, but userId is anonymized to null!
    const refreshedLog = await AiTelemetryLog.findById(log._id).lean();
    expect(refreshedLog).toBeTruthy();
    expect(refreshedLog.userId).toBeNull();
  });
});
