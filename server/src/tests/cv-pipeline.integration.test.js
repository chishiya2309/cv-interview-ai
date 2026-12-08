import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { PDFDocument } from 'pdf-lib';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { AiTelemetryLog } from '../models/AiTelemetryLog.model.js';
import { SystemConfig } from '../models/SystemConfig.model.js';

const SAMPLE_JD =
  'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT, Unit Testing (Jest) và Git workflow.';

const SAMPLE_CV_TEXT = `
NGUYỄN VĂN AN — BACKEND INTERN
Email: an.nguyen.secret@example.com | SĐT: 0912 345 678 | Địa chỉ: 45 Đường Lê Lợi, Quận 1, TP. Hồ Chí Minh
GitHub: https://github.com/nguyenvanan-backend

MỤC TIÊU NGHỀ NGHIỆP
Sinh viên năm 4 chuyên ngành Kỹ thuật Phần mềm định hướng phát triển hệ thống Backend Node.js và MongoDB.

KỸ NĂNG
Node.js, Express.js, MongoDB, JavaScript, REST API, JWT, Git, Docker

DỰ ÁN THỰC TẾ
E-Commerce REST API (Backend Developer)
- Xây dựng hệ thống RESTful API quản lý giỏ hàng và xác thực JWT.
- Thiết kế lược đồ MongoDB và tối ưu truy vấn danh mục sản phẩm.

HỌC VẤN
Đại học Công nghệ Thông tin — Kỹ thuật Phần mềm (2022 - 2026), GPA: 3.45/4.0
`;

describe('Week 2 — CV Ingestion, HITL Draft, Gap Analysis & Compare Integration Suite', () => {
  let mongod;
  let app;
  let token;
  let workspaceId;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'CV Pipeline Tester',
      email: 'cv.tester@example.com',
      password: 'Password123',
    });
    token = reg.body.data.accessToken;

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Backend Intern Node.js — Pipeline Test',
        targetLevel: 'Intern',
        jdText: SAMPLE_JD,
      });
    workspaceId = ws.body.data.id;
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('EC-PDF-01: Rejects fake .pdf file with 400 INVALID_FILE_SIGNATURE', async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('fake jpeg image data'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE_SIGNATURE');
  });

  it('EC-PDF-04: Automatically routes image-like blank PDF to Vision AI branch', async () => {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage();
    const pdfBytes = Buffer.from(await pdfDoc.save());

    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', pdfBytes, {
        filename: 'canva_cv.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.cv.status).toBe('DRAFT');
    expect(res.body.data.cv.extractionMeta.method).toBe('vision');
    expect(res.body.data.cv.extractionMeta.warnings).toContain(
      'IMAGE_BASED_PDF_VISION_FALLBACK'
    );
  });

  it('EC-PDF-07: Rejects non-CV garbage documents with 422 NOT_A_VALID_CV', async () => {
    const garbageText =
      'HÓA ĐƠN GIÁ TRỊ GIA TĂNG (INVOICE) — Cửa hàng điện máy ABC. Danh sách sản phẩm mua hàng ngày 01/04/2026 gồm 1 bàn phím cơ, 1 màn hình 27 inch, tổng cộng 8.500.000 VNĐ. '.repeat(
        4
      );
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({ pastedText: garbageText });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NOT_A_VALID_CV');
  });

  it('CF-01, CF-02, CF-04, FR-C05, FR-C06: Full 2-step Draft -> Analyze (v1 & v2), Quota Refund, Zero-PII & Compare', async () => {
    // 1. Parse pasted CV -> DRAFT (does NOT consume dailyCvQuota)
    const parseV1 = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({ pastedText: SAMPLE_CV_TEXT });

    expect(parseV1.status).toBe(201);
    const cv1Id = parseV1.body.data.cv.id;
    expect(parseV1.body.data.cv.status).toBe('DRAFT');
    expect(parseV1.body.data.cv.piiSignals.hasContactInfo).toBe(true);
    expect(parseV1.body.data.cv.piiSignals.hasGithubLink).toBe(true);

    // Check dailyCvQuota is still 0/5 before Confirm & Analyze
    const meBefore = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBefore.body.data.quota.cvAnalyze.used).toBe(0);

    // 2. HITL Edit Draft
    const draftData = parseV1.body.data.cv.parsedData;
    const editRes = await request(app)
      .patch(`/api/v1/cvs/${cv1Id}/draft`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        parsedData: {
          ...draftData,
          summary: `${draftData.summary} Đã rà soát thông tin chính xác.`,
        },
      });
    expect(editRes.status).toBe(200);

    // 3. Test EC-QTA-02: Simulate LLM failure -> must return 502 and Refund dailyCvQuota back to 0!
    const failAnalyze = await request(app)
      .post(`/api/v1/cvs/${cv1Id}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        parsedData: {
          ...draftData,
          summary: '[TRIGGER_LLM_ERROR] test refund',
        },
      });
    expect(failAnalyze.status).toBe(502);

    const meAfterRefund = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meAfterRefund.body.data.quota.cvAnalyze.used).toBe(0);

    // 4. Confirm & Analyze v1 successfully
    const analyzeV1 = await request(app)
      .post(`/api/v1/cvs/${cv1Id}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(analyzeV1.status).toBe(200);
    expect(analyzeV1.body.data.cv.status).toBe('ANALYZED');
    expect(analyzeV1.body.data.cv.versionNumber).toBe(1);
    expect(analyzeV1.body.data.report.totalScore).toBeGreaterThan(0);
    expect(analyzeV1.body.data.report.cvAnalysis.criteriaScores).toHaveLength(5);
    expect(analyzeV1.body.data.remainingQuota.used).toBe(1);

    // Verify Workspace JD is now locked (CF-02)
    const wsDetail = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(wsDetail.body.data.isJdLocked).toBe(true);

    // Verify editing analyzed CV is blocked with 409 CV_ALREADY_ANALYZED
    const editLocked = await request(app)
      .patch(`/api/v1/cvs/${cv1Id}/draft`)
      .set('Authorization', `Bearer ${token}`)
      .send({ parsedData: draftData });
    expect(editLocked.status).toBe(409);
    expect(editLocked.body.error.code).toBe('CV_ALREADY_ANALYZED');

    // 5. Simulate Admin bumping rubricVersion to 2 (CF-04), then create & analyze v2 with Jest + P95 metrics
    await SystemConfig.updateOne({ _id: 'GLOBAL_CONFIG' }, { $inc: { rubricVersion: 1 } });

    const parseV2 = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        pastedText: `${SAMPLE_CV_TEXT}\nBổ sung: Unit Testing với Jest và tối ưu P95 dưới 120ms giảm 35% độ trễ.`,
      });
    const cv2Id = parseV2.body.data.cv.id;

    const analyzeV2 = await request(app)
      .post(`/api/v1/cvs/${cv2Id}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(analyzeV2.status).toBe(200);
    expect(analyzeV2.body.data.cv.versionNumber).toBe(2);

    // 6. Compare v1 vs v2 -> must show delta, resolved Jest skill, and rubricVersionMismatch: true
    const compareRes = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/cvs/compare`)
      .query({ baseId: cv1Id, targetId: cv2Id })
      .set('Authorization', `Bearer ${token}`);
    expect(compareRes.status).toBe(200);
    expect(compareRes.body.data.rubricVersionMismatch).toBe(true);
    expect(compareRes.body.data.criteriaDiff).toHaveLength(5);
    expect(compareRes.body.data.skillsDiff.resolvedMissingRequired).toContain(
      'Unit Testing (Jest)'
    );

    // 7. Verify Zero-PII in AiTelemetryLogs (NFR-03)
    const logs = await AiTelemetryLog.find({}).lean();
    expect(logs.length).toBeGreaterThan(0);
    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain('an.nguyen.secret@example.com');
    expect(serializedLogs).not.toContain('0912 345 678');
  });
});
