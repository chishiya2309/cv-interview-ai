import { AppError } from '../utils/AppError.js';

export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const fields = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          fields[0]?.message || 'Dữ liệu đầu vào không hợp lệ.',
          { fields }
        )
      );
    }
    req[source] = result.data;
    return next();
  };
}
