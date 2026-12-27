import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PDF_FIXTURES_DIR = path.join(__dirname, 'pdfs');

async function buildSingleColumnStandardCv() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const lines = [
    { text: 'NGUYEN MINH TUAN — BACKEND INTERN (NODE.JS / MONGODB)', font: bold, size: 14 },
    { text: 'Email: tuan.secret.cv@example.com | Phone: 0912 345 678 | GitHub: https://github.com/nmtuan-dev', font: regular, size: 10 },
    { text: 'Address: 120 Vo Van Ngan, Thu Duc City, Ho Chi Minh City', font: regular, size: 10 },
    { text: '', font: regular, size: 8 },
    { text: 'SUMMARY', font: bold, size: 12 },
    { text: 'Final-year Software Engineering student specializing in Node.js, Express.js, and MongoDB.', font: regular, size: 10 },
    { text: 'Experienced in building RESTful APIs, JWT authentication, and automated testing with Vitest.', font: regular, size: 10 },
    { text: '', font: regular, size: 8 },
    { text: 'TECHNICAL SKILLS', font: bold, size: 12 },
    { text: 'Languages & Runtime: JavaScript ES6+, TypeScript, Node.js 20, Java 21, SQL', font: regular, size: 10 },
    { text: 'Frameworks & DB: Express.js, MongoDB, Mongoose, Redis, React 19, Docker, Git, Jest', font: regular, size: 10 },
    { text: '', font: regular, size: 8 },
    { text: 'PROJECTS', font: bold, size: 12 },
    { text: '1. CampusJob API — Backend Developer (Team of 3, 2025 - 2026)', font: bold, size: 10 },
    { text: '- Designed 24 RESTful API endpoints using Express.js and MongoDB with JWT refresh rotation.', font: regular, size: 10 },
    { text: '- Added compound ESR indexes reducing average job search query latency from 420ms to 65ms.', font: regular, size: 10 },
    { text: '- Implemented Redis caching and wrote 35 integration tests achieving 88% service coverage.', font: regular, size: 10 },
    { text: '', font: regular, size: 8 },
    { text: 'EDUCATION', font: bold, size: 12 },
    { text: 'HCM University of Technology and Education — Software Engineering (2022 - 2026)', font: regular, size: 10 },
    { text: 'GPA: 3.62/4.0 | TOEIC: 830/990', font: regular, size: 10 },
  ];

  let y = 790;
  for (const line of lines) {
    if (line.text) {
      page.drawText(line.text, { x: 45, y, size: line.size, font: line.font, color: rgb(0.05, 0.05, 0.05) });
    }
    y -= line.size + 8;
  }

  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function buildTwoColumnCanvaCv() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  // Left sidebar background
  page.drawRectangle({ x: 0, y: 0, width: 195, height: 842, color: rgb(0.95, 0.96, 0.97) });

  const leftLines = [
    { text: 'LE THI HONG', font: bold, size: 13 },
    { text: 'Frontend / Fullstack', font: regular, size: 10 },
    { text: 'Phone: 0988 112 233', font: regular, size: 9 },
    { text: 'Email: hong.canva@mail.vn', font: regular, size: 9 },
    { text: 'github.com/lethihong-fe', font: regular, size: 9 },
    { text: '', font: regular, size: 8 },
    { text: 'SKILLS', font: bold, size: 11 },
    { text: '- React 19, TypeScript', font: regular, size: 9 },
    { text: '- Tailwind CSS, Vite', font: regular, size: 9 },
    { text: '- Node.js, Express.js', font: regular, size: 9 },
    { text: '- MongoDB, REST API', font: regular, size: 9 },
    { text: '- Git, Docker, Figma', font: regular, size: 9 },
    { text: '', font: regular, size: 8 },
    { text: 'EDUCATION', font: bold, size: 11 },
    { text: 'UIT — Computer Science', font: regular, size: 9 },
    { text: '2022 - 2026 | GPA 3.50/4.0', font: regular, size: 9 },
  ];

  const rightLines = [
    { text: 'CAREER OBJECTIVE', font: bold, size: 12 },
    { text: 'Motivated Fresher Fullstack developer targeting MERN Stack roles.', font: regular, size: 10 },
    { text: 'Focused on clean React architecture and reliable Express APIs.', font: regular, size: 10 },
    { text: '', font: regular, size: 8 },
    { text: 'FEATURED PROJECTS', font: bold, size: 12 },
    { text: 'TaskFlow Kanban App — Fullstack Developer', font: bold, size: 10 },
    { text: '- Built drag-and-drop React board with optimistic UI updates.', font: regular, size: 10 },
    { text: '- Implemented Express.js REST APIs with JWT & MongoDB.', font: regular, size: 10 },
    { text: '- Deployed frontend on Vercel and backend on Render.', font: regular, size: 10 },
    { text: '', font: regular, size: 8 },
    { text: 'EXPERIENCE', font: bold, size: 12 },
    { text: 'Web Intern — ABC Studio (06/2025 - 09/2025)', font: bold, size: 10 },
    { text: '- Built reusable UI components and fixed 18 responsive bugs.', font: regular, size: 10 },
  ];

  let ly = 790;
  for (const item of leftLines) {
    if (item.text) page.drawText(item.text, { x: 20, y: ly, size: item.size, font: item.font });
    ly -= item.size + 8;
  }

  let ry = 790;
  for (const item of rightLines) {
    if (item.text) page.drawText(item.text, { x: 215, y: ry, size: item.size, font: item.font });
    ry -= item.size + 9;
  }

  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function buildScannedImageOnlyPdf() {
  // Valid PDF with vector shapes/no text layer -> mimics scanned image CV -> Vision AI fallback
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  page.drawRectangle({ x: 40, y: 740, width: 515, height: 60, color: rgb(0.85, 0.85, 0.85) });
  page.drawRectangle({ x: 40, y: 640, width: 320, height: 18, color: rgb(0.9, 0.9, 0.9) });
  page.drawRectangle({ x: 40, y: 600, width: 480, height: 14, color: rgb(0.9, 0.9, 0.9) });
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function buildBilingualViEnCv() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const lines = [
    { text: 'PHAM QUOC BAO - JUNIOR BACKEND ENGINEER (BILINGUAL VI-EN)', font: bold, size: 13 },
    { text: 'Email: bao.pham.dev@example.com | Phone: +84 903 456 789 | GitHub: https://github.com/pqbao', font: regular, size: 10 },
    { text: 'Address: 268 Ly Thuong Kiet, District 10, Ho Chi Minh City', font: regular, size: 10 },
    { text: 'MUC TIEU / SUMMARY', font: bold, size: 11 },
    { text: '1.5 nam kinh nghiem phat trien RESTful API va Microservices bang Node.js, Express, MongoDB.', font: regular, size: 10 },
    { text: 'Strong hands-on experience in JWT authentication, Redis caching, Docker, and CI/CD pipelines.', font: regular, size: 10 },
    { text: 'KY NANG KY THUAT / TECHNICAL SKILLS', font: bold, size: 11 },
    { text: 'Backend: Node.js, Express.js, TypeScript, MongoDB Aggregation Pipeline, Redis, RabbitMQ', font: regular, size: 10 },
    { text: 'Testing & DevOps: Vitest, Jest, Supertest, Docker Compose, GitHub Actions, AWS EC2', font: regular, size: 10 },
    { text: 'DU AN & KINH NGHIEM / PROJECTS & EXPERIENCE', font: bold, size: 11 },
    { text: 'Backend Developer - FinPay Vietnam (01/2025 - Present)', font: bold, size: 10 },
    { text: '- Xay dung he thong doi soat giao dich xu ly 50,000 ban ghi/ngay bang MongoDB Aggregation.', font: regular, size: 10 },
    { text: '- Implemented rate limiting and exponential backoff retry reducing 429 failures by 70 percent.', font: regular, size: 10 },
    { text: '- Designed automated integration test suites with Vitest and Supertest covering 90 percent routes.', font: regular, size: 10 },
    { text: 'HOC VAN / EDUCATION', font: bold, size: 11 },
    { text: 'Bach Khoa TP.HCM (HCMUT) - Computer Science (2020 - 2024), GPA: 3.58/4.0', font: regular, size: 10 },
  ];

  let y = 790;
  for (const line of lines) {
    if (line.text) page.drawText(line.text, { x: 45, y, size: line.size, font: line.font });
    y -= line.size + 8;
  }

  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function buildGarbageInvoiceValidPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const lines = [
    { text: 'HOA DON GIA TRI GIA TANG (VAT INVOICE) #INV-2026-00991', font: bold, size: 14 },
    { text: 'Cua hang Dien May Gia Dung XYZ - Ma so thue: 0312345678', font: regular, size: 10 },
    { text: 'Ngay lap hoa don: 27/12/2026 - Khach hang: Cong ty TNHH Thuong Mai ABC', font: regular, size: 10 },
    { text: 'Dia chi giao hang: 45 Le Loi, Quan 1, Thanh pho Ho Chi Minh', font: regular, size: 10 },
    { text: '1. May lanh Inverter 1.5HP - So luong: 02 - Don gia: 9,500,000 VND - Thanh tien: 19,000,000 VND', font: regular, size: 10 },
    { text: '2. Noi com dien tu 1.8L - So luong: 03 - Don gia: 1,200,000 VND - Thanh tien: 3,600,000 VND', font: regular, size: 10 },
    { text: '3. Ban phim van phong - So luong: 05 - Don gia: 350,000 VND - Thanh tien: 1,750,000 VND', font: regular, size: 10 },
    { text: '4. Chuot quang khong day - So luong: 05 - Don gia: 250,000 VND - Thanh tien: 1,250,000 VND', font: regular, size: 10 },
    { text: 'Tong tien hang chua thue: 25,600,000 VND | Thue GTGT (10%): 2,560,000 VND', font: regular, size: 10 },
    { text: 'TONG CONG THANH TOAN INVOICE: 28,160,000 VND. Cam on quy khach da mua hang.', font: bold, size: 10 },
    { text: 'Ghi chu: Hoa don dien tu nay chi co gia tri thanh toan va bao hanh thiet bi dien may.', font: regular, size: 10 },
  ];

  let y = 790;
  for (const line of lines) {
    page.drawText(line.text, { x: 45, y, size: line.size, font: line.font });
    y -= line.size + 10;
  }

  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

export async function createPhase5PdfFixtures({ writeToDisk = false } = {}) {
  const fixtures = {
    standardOneCol: {
      filename: '1-cv-1col-standard.pdf',
      buffer: await buildSingleColumnStandardCv(),
    },
    twoColCanva: {
      filename: '2-cv-2col-canva.pdf',
      buffer: await buildTwoColumnCanvaCv(),
    },
    scannedImage: {
      filename: '3-cv-scanned-image.pdf',
      buffer: await buildScannedImageOnlyPdf(),
    },
    bilingualViEn: {
      filename: '4-cv-bilingual-vi-en.pdf',
      buffer: await buildBilingualViEnCv(),
    },
    garbageFakeBytes: {
      filename: '5a-garbage-renamed-fake.pdf',
      buffer: Buffer.from('HOA DON BAN HANG - NOT A REAL PDF FILE - MAGIC BYTES INVALID'),
    },
    garbageValidPdf: {
      filename: '5b-garbage-invoice-valid.pdf',
      buffer: await buildGarbageInvoiceValidPdf(),
    },
  };

  if (writeToDisk) {
    fs.mkdirSync(PDF_FIXTURES_DIR, { recursive: true });
    for (const item of Object.values(fixtures)) {
      fs.writeFileSync(path.join(PDF_FIXTURES_DIR, item.filename), item.buffer);
    }
  }

  return fixtures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  createPhase5PdfFixtures({ writeToDisk: true }).then((res) => {
    console.log(
      `[OK] Generated ${Object.keys(res).length} Phase 5 PDF fixtures in ${PDF_FIXTURES_DIR}`
    );
  });
}
