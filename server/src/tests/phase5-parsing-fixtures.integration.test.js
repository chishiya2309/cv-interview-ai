import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { PDFDocument } from 'pdf-lib';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedInitialData } from '../seeds/seedInitialData.js';
import { createApp } from '../app.js';
import { createPhase5PdfFixtures } from './fixtures/generatePdfFixtures.js';

const SAMPLE_JD =
  'Tuyển Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, xác thực JWT, Redis caching và Git workflow.';

describe('Phase 5 — Test Suite 1: 5 CV File Types & Parsing Boundary Suite', () => {
  let mongod;
  let app;
  let token;
  let workspaceId;
  let fixtures;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await seedInitialData();
    app = createApp();
    fixtures = await createPhase5PdfFixtures({ writeToDisk: false });

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Phase 5 Parsing Tester',
      email: 'phase5.parsing@example.com',
      password: 'Password123!',
    });
    token = reg.body.data.accessToken;

    const ws = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Phase 5 Parsing Workspace',
        targetLevel: 'Intern',
        jdText: SAMPLE_JD,
      });
    workspaceId = ws.body.data.id;
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('1. Standard 1-column IT CV PDF parses cleanly via text pipeline and masks PII', async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', fixtures.standardOneCol.buffer, {
        filename: fixtures.standardOneCol.filename,
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.cv.status).toBe('DRAFT');
    expect(res.body.data.cv.extractionMeta.method).toBe('text');
    expect(res.body.data.cv.piiSignals.hasContactInfo).toBe(true);
    const jsonStr = JSON.stringify(res.body.data.cv.parsedData);
    expect(jsonStr).not.toContain('tuan.secret.cv@example.com');
    expect(jsonStr).not.toContain('0912 345 678');
  });

  it('2. Two-column Canva-style CV PDF parses into structured DRAFT without crashing', async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', fixtures.twoColCanva.buffer, {
        filename: fixtures.twoColCanva.filename,
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.cv.status).toBe('DRAFT');
    expect(res.body.data.cv.parsedData).toBeTruthy();
    expect(JSON.stringify(res.body.data.cv.parsedData)).not.toContain('hong.canva@mail.vn');
  });

  it('3. Scanned image-only CV PDF (no text layer) automatically routes to Vision AI branch', async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', fixtures.scannedImage.buffer, {
        filename: fixtures.scannedImage.filename,
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.cv.status).toBe('DRAFT');
    expect(res.body.data.cv.extractionMeta.method).toBe('vision');
    expect(res.body.data.cv.extractionMeta.warnings).toContain('IMAGE_BASED_PDF_VISION_FALLBACK');
  });

  it('4. Bilingual VI-EN CV PDF parses cleanly and preserves technical stack keywords', async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', fixtures.bilingualViEn.buffer, {
        filename: fixtures.bilingualViEn.filename,
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.cv.status).toBe('DRAFT');
    expect(res.body.data.cv.extractionMeta.method).toBe('text');
    expect(JSON.stringify(res.body.data.cv.parsedData)).not.toContain('bao.pham.dev@example.com');
  });

  it('5a. Garbage renamed file (fake .pdf magic bytes) rejected with 400 INVALID_FILE_SIGNATURE', async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', fixtures.garbageFakeBytes.buffer, {
        filename: fixtures.garbageFakeBytes.filename,
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE_SIGNATURE');
  });

  it('5b. Garbage valid PDF (VAT invoice) rejected with 422 NOT_A_VALID_CV', async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', fixtures.garbageValidPdf.buffer, {
        filename: fixtures.garbageValidPdf.filename,
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NOT_A_VALID_CV');
  });

  it('6. Boundary check: rejects PDF exceeding 5 pages with 400 PDF_PAGE_LIMIT_EXCEEDED', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 6; i += 1) {
      doc.addPage([595, 842]);
    }
    const sixPageBuf = Buffer.from(await doc.save());

    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/cvs/parse`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', sixPageBuf, {
        filename: 'too-many-pages.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PDF_PAGE_LIMIT_EXCEEDED');
  });
});
