import { createRequire } from 'node:module';
import { PDFDocument } from 'pdf-lib';
import { AppError } from '../../utils/AppError.js';

const require = createRequire(import.meta.url);
// Import internal implementation directly to bypass pdf-parse's root test-file side effect
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

export const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_PAGES = 5;
export const MAX_VISION_PAGES = 3;
export const MIN_CHARS_PER_PAGE = 150;
export const MAX_CORRUPTED_CHAR_RATIO = 0.12;

const PDF_MAGIC_BYTES = Buffer.from('%PDF-', 'ascii');

// Printable ASCII + standard Vietnamese Unicode blocks + common punctuation/symbols
const VALID_CHAR_REGEX =
  /^[\u0009\u000A\u000D\u0020-\u007E\u00A0-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20CF\u2100-\u214F\u2190-\u21FF\u25A0-\u25FF\u2600-\u26FF]$/;

export function hasValidPdfMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return false;
  }
  return buffer.subarray(0, 5).equals(PDF_MAGIC_BYTES);
}

export function calculateCorruptedCharRatio(text) {
  if (!text) return 1;
  const nonSpaceChars = [...text.replace(/\s+/g, '')];
  if (nonSpaceChars.length === 0) return 1;

  let corrupted = 0;
  for (const ch of nonSpaceChars) {
    if (ch === '\uFFFD' || !VALID_CHAR_REGEX.test(ch)) {
      corrupted += 1;
    }
  }
  return corrupted / nonSpaceChars.length;
}

export async function slicePdfFirstPages(buffer, maxPages = MAX_VISION_PAGES) {
  const sourceDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
  const totalPages = sourceDoc.getPageCount();
  const pagesToCopy = Math.min(totalPages, maxPages);

  if (pagesToCopy === totalPages) {
    return buffer;
  }

  const slicedDoc = await PDFDocument.create();
  const indices = Array.from({ length: pagesToCopy }, (_, i) => i);
  const copiedPages = await slicedDoc.copyPages(sourceDoc, indices);
  for (const page of copiedPages) {
    slicedDoc.addPage(page);
  }
  const bytes = await slicedDoc.save();
  return Buffer.from(bytes);
}

/**
 * Validates an in-memory PDF Buffer and determines whether to extract via text or Vision AI.
 * Strictly zero disk I/O (FR-C02, EC-PDF-01..05).
 */
export async function inspectAndExtractPdf(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError(
      422,
      'PDF_CORRUPTED',
      'Tệp PDF trống (0 byte) hoặc bị hỏng cấu trúc. Vui lòng xuất lại PDF hoặc dán văn bản CV.'
    );
  }

  if (buffer.length > MAX_PDF_BYTES) {
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      'Tệp PDF vượt quá giới hạn tối đa 5MB. Vui lòng nén tệp hoặc dán văn bản CV.'
    );
  }

  // EC-PDF-01: Never trust browser mimetype; verify %PDF- binary signature
  if (!hasValidPdfMagicBytes(buffer)) {
    throw new AppError(
      400,
      'INVALID_FILE_SIGNATURE',
      'Tệp tải lên không đúng định dạng PDF hợp lệ. Vui lòng xuất lại sang PDF hoặc dán nội dung văn bản.'
    );
  }

  // EC-PDF-02 & EC-PDF-03: Check encryption, corruption, and page count before parsing
  let pageCount = 0;
  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    pageCount = pdfDoc.getPageCount();
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('encrypt') || msg.includes('password')) {
      throw new AppError(
        422,
        'PDF_ENCRYPTED',
        'Tệp PDF đang được bảo vệ bằng mật khẩu. Vui lòng gỡ mật khẩu hoặc chuyển sang tab "Dán văn bản CV".'
      );
    }
    throw new AppError(
      422,
      'PDF_CORRUPTED',
      'Tệp PDF bị lỗi cấu trúc nên không thể đọc. Vui lòng xuất lại PDF hoặc dán nội dung văn bản.'
    );
  }

  if (pageCount === 0) {
    throw new AppError(
      422,
      'PDF_CORRUPTED',
      'Tệp PDF không chứa trang nào hợp lệ.'
    );
  }

  if (pageCount > MAX_PDF_PAGES) {
    throw new AppError(
      400,
      'PDF_PAGE_LIMIT_EXCEEDED',
      `Tệp PDF có ${pageCount} trang, vượt quá giới hạn tối đa ${MAX_PDF_PAGES} trang. Vui lòng rút gọn CV hoặc dán văn bản trực tiếp.`,
      { pageCount, maxPages: MAX_PDF_PAGES }
    );
  }

  // Attempt fast text extraction first (ADR-AI-02: Text-First + Vision Fallback)
  // Pass a fresh Uint8Array (not a Node Buffer) because pdf-parse's bundled pdf.js
  // corrupts XRef/Flate state across sequential calls on Node 24 when given a Buffer.
  let extractedText = '';
  try {
    const parsed = await pdfParse(new Uint8Array(buffer));
    extractedText = (parsed?.text || '').trim();
  } catch {
    extractedText = '';
  }

  const charsPerPage = extractedText.length / pageCount;
  const corruptedRatio = calculateCorruptedCharRatio(extractedText);

  const warnings = [];
  const needsVisionFallback =
    charsPerPage < MIN_CHARS_PER_PAGE || corruptedRatio > MAX_CORRUPTED_CHAR_RATIO;

  if (needsVisionFallback) {
    if (charsPerPage < MIN_CHARS_PER_PAGE) {
      warnings.push('IMAGE_BASED_PDF_VISION_FALLBACK');
    }
    if (corruptedRatio > MAX_CORRUPTED_CHAR_RATIO) {
      warnings.push('FONT_QUALITY_LOW');
    }

    const visionPdfBuffer = await slicePdfFirstPages(buffer, MAX_VISION_PAGES);
    return {
      method: 'vision',
      pageCount,
      rawText: extractedText,
      visionPdfBuffer,
      warnings,
      metrics: {
        charsPerPage: Math.round(charsPerPage),
        corruptedRatio: Number(corruptedRatio.toFixed(3)),
      },
    };
  }

  return {
    method: 'text',
    pageCount,
    rawText: extractedText,
    visionPdfBuffer: null,
    warnings,
    metrics: {
      charsPerPage: Math.round(charsPerPage),
      corruptedRatio: Number(corruptedRatio.toFixed(3)),
    },
  };
}
