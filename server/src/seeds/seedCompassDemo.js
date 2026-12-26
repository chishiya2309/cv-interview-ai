import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.model.js';
import { JobWorkspace } from '../models/JobWorkspace.model.js';
import { EvaluationReport } from '../models/EvaluationReport.model.js';
import { AiTelemetryLog } from '../models/AiTelemetryLog.model.js';

const DEMO_EMAIL = 'compass.demo@cv-interview.local';
const DEMO_PASSWORD = 'DemoPassword123';

async function cleanDemoData() {
  const existing = await User.findOne({ email: DEMO_EMAIL }).lean();
  if (!existing) {
    console.log('[COMPASS SEED] Không tìm thấy tài khoản demo để xóa.');
    return;
  }
  const userId = existing._id;
  const [r1, r2, r3, r4] = await Promise.all([
    EvaluationReport.deleteMany({ userId }),
    JobWorkspace.deleteMany({ userId }),
    AiTelemetryLog.deleteMany({ userId }),
    User.deleteOne({ _id: userId }),
  ]);
  console.log('[COMPASS SEED] Đã dọn sạch dữ liệu demo:', {
    reportsDeleted: r1.deletedCount,
    workspacesDeleted: r2.deletedCount,
    telemetryDeleted: r3.deletedCount,
    usersDeleted: r4.deletedCount,
  });
}

async function seedDemoData() {
  await cleanDemoData();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const demoUser = await User.create({
    fullName: 'Trần Minh Khôi (Compass Demo)',
    email: DEMO_EMAIL,
    passwordHash,
    role: 'candidate',
    status: 'active',
  });

  const userId = demoUser._id;

  const wsBackend = await JobWorkspace.create({
    userId,
    title: 'Backend Intern (Node.js / Express / MongoDB) — Demo',
    targetLevel: 'Intern',
    jdText:
      'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT, Redis Caching và Unit Testing.',
    isJdLocked: true,
    latestCvVersion: 3,
  });

  const wsFullstack = await JobWorkspace.create({
    userId,
    title: 'Fresher Fullstack (React / Node.js) — Demo',
    targetLevel: 'Fresher',
    jdText:
      'Tuyển Fresher Fullstack phát triển ứng dụng React, Tailwind CSS, Node.js REST API, tối ưu truy vấn CSDL và triển khai Docker Compose.',
    isJdLocked: true,
    latestCvVersion: 2,
  });

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const cvIds = [
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
  ];

  // 5 CV_ANALYSIS reports (v1 -> v2 -> v3 in Backend; v1 -> v2 in Fullstack)
  await EvaluationReport.insertMany([
    {
      userId,
      workspaceId: wsBackend._id,
      reportType: 'CV_ANALYSIS',
      targetLevel: 'Intern',
      cvVersionId: cvIds[0],
      cvVersionNumber: 1,
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 } },
      totalScore: 62.5,
      createdAt: new Date(now - 5 * dayMs),
    },
    {
      userId,
      workspaceId: wsBackend._id,
      reportType: 'CV_ANALYSIS',
      targetLevel: 'Intern',
      cvVersionId: cvIds[1],
      cvVersionNumber: 2,
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 } },
      totalScore: 76.0,
      createdAt: new Date(now - 3 * dayMs),
    },
    {
      userId,
      workspaceId: wsBackend._id,
      reportType: 'CV_ANALYSIS',
      targetLevel: 'Intern',
      cvVersionId: cvIds[2],
      cvVersionNumber: 3,
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 } },
      totalScore: 86.5,
      createdAt: new Date(now - 1 * dayMs),
    },
    {
      userId,
      workspaceId: wsFullstack._id,
      reportType: 'CV_ANALYSIS',
      targetLevel: 'Fresher',
      cvVersionId: cvIds[3],
      cvVersionNumber: 1,
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { C1: 30, C2: 30, C3: 15, C4: 15, C5: 10 } },
      totalScore: 70.0,
      createdAt: new Date(now - 4 * dayMs),
    },
    {
      userId,
      workspaceId: wsFullstack._id,
      reportType: 'CV_ANALYSIS',
      targetLevel: 'Fresher',
      cvVersionId: cvIds[4],
      cvVersionNumber: 2,
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { C1: 30, C2: 30, C3: 15, C4: 15, C5: 10 } },
      totalScore: 81.0,
      createdAt: new Date(now - 2 * dayMs),
    },
    // 3 INTERVIEW_SCORECARD reports (2 completed + 1 partial < 50% to test CF-05 filter)
    {
      userId,
      workspaceId: wsBackend._id,
      reportType: 'INTERVIEW_SCORECARD',
      targetLevel: 'Intern',
      cvVersionId: cvIds[1],
      cvVersionNumber: 2,
      interviewSessionId: new mongoose.Types.ObjectId(),
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { technical: 45, structure: 30, practical: 25 } },
      totalScore: 68.0,
      interviewScorecard: {
        answeredTopicsCount: 5,
        totalTopicsCount: 5,
        completionRatio: 1.0,
        isPartial: false,
        includeInDefaultAvg: true,
        topicEvaluations: [
          { topicIndex: 0, topicTag: 'Database', topicScore: 52.0 },
          { topicIndex: 1, topicTag: 'System Thinking', topicScore: 58.0 },
          { topicIndex: 2, topicTag: 'Auth/Security', topicScore: 76.0 },
          { topicIndex: 3, topicTag: 'REST API', topicScore: 82.0 },
          { topicIndex: 4, topicTag: 'Testing & QA', topicScore: 72.0 },
        ],
      },
      createdAt: new Date(now - 3 * dayMs),
    },
    {
      userId,
      workspaceId: wsBackend._id,
      reportType: 'INTERVIEW_SCORECARD',
      targetLevel: 'Intern',
      cvVersionId: cvIds[2],
      cvVersionNumber: 3,
      interviewSessionId: new mongoose.Types.ObjectId(),
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { technical: 45, structure: 30, practical: 25 } },
      totalScore: 80.5,
      interviewScorecard: {
        answeredTopicsCount: 5,
        totalTopicsCount: 5,
        completionRatio: 1.0,
        isPartial: false,
        includeInDefaultAvg: true,
        topicEvaluations: [
          { topicIndex: 0, topicTag: 'Database', topicScore: 66.0 },
          { topicIndex: 1, topicTag: 'Performance & Caching', topicScore: 62.0 },
          { topicIndex: 2, topicTag: 'Auth/Security', topicScore: 88.0 },
          { topicIndex: 3, topicTag: 'REST API', topicScore: 92.0 },
          { topicIndex: 4, topicTag: 'DevOps & Deployment', topicScore: 78.0 },
        ],
      },
      createdAt: new Date(now - 1 * dayMs),
    },
    {
      userId,
      workspaceId: wsFullstack._id,
      reportType: 'INTERVIEW_SCORECARD',
      targetLevel: 'Fresher',
      cvVersionId: cvIds[3],
      cvVersionNumber: 1,
      interviewSessionId: new mongoose.Types.ObjectId(),
      rubricSnapshot: { rubricVersion: 1, appliedWeights: { technical: 45, structure: 25, practical: 30 } },
      totalScore: 49.0,
      interviewScorecard: {
        answeredTopicsCount: 2,
        totalTopicsCount: 5,
        completionRatio: 0.4,
        isPartial: true,
        includeInDefaultAvg: false,
        topicEvaluations: [
          { topicIndex: 0, topicTag: 'Frontend/React', topicScore: 54.0 },
          { topicIndex: 1, topicTag: 'Database', topicScore: 44.0 },
        ],
      },
      createdAt: new Date(now - 2 * dayMs),
    },
  ]);

  // 8 telemetry logs across 4 days for Admin $facet Observability verification
  await AiTelemetryLog.insertMany([
    { userId, taskType: 'PDF_PARSE', provider: 'openai_compatible', model: 'claude-haiku-4-5', promptTokens: 480, completionTokens: 310, estimatedCostUsd: 0.0019, latencyMs: 1450, status: 'SUCCESS', zodFirstPassSuccess: true, retryCount: 0, pdfExtractionOutcome: 'text', injectionSuspected: false, createdAt: new Date(now - 3 * dayMs) },
    { userId, taskType: 'PDF_PARSE', provider: 'gemini', model: 'gemini-2.5-flash', promptTokens: 920, completionTokens: 360, estimatedCostUsd: 0.0005, latencyMs: 3200, status: 'SUCCESS', zodFirstPassSuccess: true, retryCount: 0, pdfExtractionOutcome: 'vision', injectionSuspected: false, createdAt: new Date(now - 2 * dayMs) },
    { userId, taskType: 'CV_ANALYZE', provider: 'openai_compatible', model: 'claude-haiku-4-5', promptTokens: 1650, completionTokens: 940, estimatedCostUsd: 0.0060, latencyMs: 4100, status: 'SUCCESS', zodFirstPassSuccess: true, retryCount: 0, pdfExtractionOutcome: null, injectionSuspected: false, createdAt: new Date(now - 2 * dayMs) },
    { userId, taskType: 'CV_ANALYZE', provider: 'openai_compatible', model: 'claude-haiku-4-5', promptTokens: 1700, completionTokens: 980, estimatedCostUsd: 0.0063, latencyMs: 5800, status: 'SUCCESS', zodFirstPassSuccess: false, retryCount: 1, pdfExtractionOutcome: null, injectionSuspected: true, createdAt: new Date(now - 1 * dayMs) },
    { userId, taskType: 'INTERVIEW_INIT', provider: 'openai_compatible', model: 'claude-haiku-4-5', promptTokens: 820, completionTokens: 450, estimatedCostUsd: 0.0029, latencyMs: 2600, status: 'SUCCESS', zodFirstPassSuccess: true, retryCount: 0, pdfExtractionOutcome: null, injectionSuspected: false, createdAt: new Date(now - 1 * dayMs) },
    { userId, taskType: 'INTERVIEW_TURN', provider: 'openai_compatible', model: 'claude-haiku-4-5', promptTokens: 740, completionTokens: 280, estimatedCostUsd: 0.0020, latencyMs: 2150, status: 'SUCCESS', zodFirstPassSuccess: true, retryCount: 0, pdfExtractionOutcome: null, injectionSuspected: false, createdAt: new Date(now - 1 * dayMs) },
    { userId, taskType: 'INTERVIEW_TURN', provider: 'openai_compatible', model: 'claude-haiku-4-5', promptTokens: 780, completionTokens: 0, estimatedCostUsd: 0.0008, latencyMs: 6500, status: 'FAILED', errorCode: '429_RATE_LIMIT', zodFirstPassSuccess: null, retryCount: 3, pdfExtractionOutcome: null, injectionSuspected: false, createdAt: new Date(now - 12 * 60 * 60 * 1000) },
    { userId, taskType: 'INTERVIEW_SCORE', provider: 'openai_compatible', model: 'claude-haiku-4-5', promptTokens: 1900, completionTokens: 1120, estimatedCostUsd: 0.0071, latencyMs: 4950, status: 'SUCCESS', zodFirstPassSuccess: true, retryCount: 0, pdfExtractionOutcome: null, injectionSuspected: false, createdAt: new Date(now - 2 * 60 * 60 * 1000) },
  ]);

  console.log('\n[COMPASS SEED] Đã nạp xong dữ liệu mẫu kiểm chứng MongoDB Compass!');
  console.log(`  • Email đăng nhập thử : ${DEMO_EMAIL}`);
  console.log(`  • Mật khẩu            : ${DEMO_PASSWORD}`);
  console.log(`  • ObjectId userId     : ObjectId("${userId.toString()}")`);
  console.log('  • Dọn sạch sau khi test: node server/src/seeds/seedCompassDemo.js --clean\n');
}

async function main() {
  await connectDB(env.MONGODB_URI);
  try {
    if (process.argv.includes('--clean')) {
      await cleanDemoData();
    } else {
      await seedDemoData();
    }
  } finally {
    await disconnectDB();
  }
}

main().catch((err) => {
  console.error('[COMPASS SEED ERROR]', err);
  process.exit(1);
});
