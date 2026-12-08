import multer from 'multer';
import { AppError } from '../utils/AppError.js';
import { MAX_PDF_BYTES } from '../ai/guardrails/pdf.processor.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
    files: 1,
  },
});

export function handleOptionalCvPdfUpload(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    return next();
  }

  return upload.single('file')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            413,
            'FILE_TOO_LARGE',
            'Tệp PDF vượt quá dung lượng tối đa 5MB. Vui lòng nén tệp hoặc dán văn bản CV.'
          )
        );
      }
      return next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          'Không thể nhận tệp tải lên. Vui lòng chọn duy nhất 1 tệp PDF hợp lệ.'
        )
      );
    }

    return next(err);
  });
}
