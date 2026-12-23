import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { EvaluationReport } from '../models/EvaluationReport.model.js';

describe('FR-C11 — Candidate Dashboard MongoDB Aggregation Pipeline Suite', () => {
  let mongod;
  let app;
  let tokenA;
  let userIdA;
  let tokenB;
  let wsIdA;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();

    const regA = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Candidate A',
      email: 'dash.a@example.com',
      password: 'Password123',
    });
    tokenA = regA.body.data.accessToken;
    userIdA = regA.body.data.user.id;

    const regB = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Candidate B',
      email: 'dash.b@example.com',
      password: 'Password123',
    });
    tokenB = regB.body.data.accessToken;

    const wsA = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Backend Intern Node.js - VNG',
        targetLevel: 'Intern',
        jdText:
          'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT và Git workflow.',
      });
    wsIdA = wsA.body.data.id;

    const userObjA = new mongoose.Types.ObjectId(userIdA);
    const wsObjA = new mongoose.Types.ObjectId(wsIdA);
    const cvV1Id = new mongoose.Types.ObjectId();
    const cvV2Id = new mongoose.Types.ObjectId();
    const sessFullId = new mongoose.Types.ObjectId();
    const sessPartialLowId = new mongoose.Types.ObjectId();

    await EvaluationReport.insertMany([
      // CV v1 -> v2 progression
      {
        userId: userObjA,
        workspaceId: wsObjA,
        reportType: 'CV_ANALYSIS',
        targetLevel: 'Intern',
        cvVersionId: cvV1Id,
        cvVersionNumber: 1,
        rubricSnapshot: { rubricVersion: 1, appliedWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 } },
        totalScore: 68.0,
        cvAnalysis: { cvSummary: 'v1' },
      },
      {
        userId: userObjA,
        workspaceId: wsObjA,
        reportType: 'CV_ANALYSIS',
        targetLevel: 'Intern',
        cvVersionId: cvV2Id,
        cvVersionNumber: 2,
        rubricSnapshot: { rubricVersion: 1, appliedWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 } },
        totalScore: 84.5,
        cvAnalysis: { cvSummary: 'v2' },
      },
      // Completed interview (includeInDefaultAvg: true) with 6 topics to verify Top 5 cap & sorting
      {
        userId: userObjA,
        workspaceId: wsObjA,
        reportType: 'INTERVIEW_SCORECARD',
        targetLevel: 'Intern',
        cvVersionId: cvV2Id,
        cvVersionNumber: 2,
        interviewSessionId: sessFullId,
        rubricSnapshot: { rubricVersion: 1, appliedWeights: { technical: 45, structure: 30, practical: 25 } },
        totalScore: 76.0,
        interviewScorecard: {
          answeredTopicsCount: 5,
          totalTopicsCount: 5,
          completionRatio: 1.0,
          isPartial: false,
          includeInDefaultAvg: true,
          topicEvaluations: [
            { topicIndex: 0, topicTag: 'Database', topicScore: 45.0 },
            { topicIndex: 1, topicTag: 'System Thinking', topicScore: 55.0 },
            { topicIndex: 2, topicTag: 'Auth/Security', topicScore: 72.0 },
            { topicIndex: 3, topicTag: 'REST API', topicScore: 85.0 },
            { topicIndex: 4, topicTag: 'Testing & QA', topicScore: 60.0 },
            { topicIndex: 5, topicTag: 'Git & Workflow', topicScore: 95.0 },
          ],
        },
      },
      // Early-exit partial interview < 50% (includeInDefaultAvg: false)
      {
        userId: userObjA,
        workspaceId: wsObjA,
        reportType: 'INTERVIEW_SCORECARD',
        targetLevel: 'Intern',
        cvVersionId: cvV2Id,
        cvVersionNumber: 2,
        interviewSessionId: sessPartialLowId,
        rubricSnapshot: { rubricVersion: 1, appliedWeights: { technical: 45, structure: 30, practical: 25 } },
        totalScore: 52.0,
        interviewScorecard: {
          answeredTopicsCount: 2,
          totalTopicsCount: 5,
          completionRatio: 0.4,
          isPartial: true,
          includeInDefaultAvg: false,
          topicEvaluations: [
            { topicIndex: 0, topicTag: 'Database', topicScore: 50.0 },
            { topicIndex: 1, topicTag: 'Performance & Caching', topicScore: 54.0 },
          ],
        },
      },
    ]);
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('1. Aggregates CV v1->v2 progression, default interview timeline (excluding <50% partial), and Top 5 weakTopics', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    const data = res.body.data;

    expect(data.summary.totalWorkspaces).toBe(1);
    expect(data.summary.totalCvAnalyzed).toBe(2);
    expect(data.summary.totalInterviewsCompleted).toBe(1);
    expect(data.summary.avgInterviewScore).toBe(76);

    // Chart 1: CV Progression sorted v1 -> v2
    expect(data.cvProgression).toHaveLength(1);
    expect(data.cvProgression[0].workspaceTitle).toBe('Backend Intern Node.js - VNG');
    expect(data.cvProgression[0].versions.map((v) => v.versionNumber)).toEqual([1, 2]);
    expect(data.cvProgression[0].versions.map((v) => v.totalScore)).toEqual([68, 84.5]);

    // Chart 2: Interview Progression (default excludes includeInDefaultAvg: false)
    expect(data.interviewProgression).toHaveLength(1);
    expect(data.interviewProgression[0].totalScore).toBe(76);

    // Chart 3: Top 5 Weakest Technical Topics sorted ascending by avgScore
    expect(data.weakTopics).toHaveLength(5);
    expect(data.weakTopics[0].topicTag).toBe('Database');
    expect(data.weakTopics[0].avgScore).toBe(45);
    expect(data.weakTopics[1].topicTag).toBe('System Thinking');
    expect(data.weakTopics.some((t) => t.topicTag === 'Git & Workflow')).toBe(false);
  });

  it('2. Includes partial (<50%) interviews when includePartial=true and recalculates weakTopics avg', async () => {
    const res = await request(app)
      .get(`/api/v1/dashboard/overview?workspaceId=${wsIdA}&includePartial=true`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.interviewProgression).toHaveLength(2);
    expect(data.summary.avgInterviewScore).toBe(64); // (76 + 52) / 2

    const dbTopic = data.weakTopics.find((t) => t.topicTag === 'Database');
    expect(dbTopic).toBeDefined();
    expect(dbTopic.appearances).toBe(2);
    expect(dbTopic.avgScore).toBe(47.5); // (45 + 50) / 2
  });

  it('3. Strictly isolates dashboard data per candidate (User B sees empty metrics)', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/overview?includePartial=true')
      .set('Authorization', `Bearer ${tokenB}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary.totalCvAnalyzed).toBe(0);
    expect(res.body.data.cvProgression).toEqual([]);
    expect(res.body.data.interviewProgression).toEqual([]);
    expect(res.body.data.weakTopics).toEqual([]);
  });
});
