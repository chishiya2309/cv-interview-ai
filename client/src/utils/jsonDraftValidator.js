import { parsedCvDataSchema } from '@cv-ai/shared/schemas/cv.schema.js';

const FIELD_LABELS = {
  summary: 'Mục tiêu / Tóm tắt',
  skills: 'Kỹ năng',
  projects: 'Dự án',
  experiences: 'Kinh nghiệm',
  education: 'Học vấn',
  name: 'Tên dự án',
  role: 'Vai trò',
  techStack: 'Công nghệ sử dụng',
  highlights: 'Mô tả đóng góp',
  company: 'Tên công ty',
  title: 'Chức danh',
  duration: 'Thời gian',
  school: 'Tên trường',
  major: 'Chuyên ngành',
  gpa: 'GPA',
  period: 'Niên khóa',
};

const ZOD_TYPE_LABELS = {
  string: 'chuỗi văn bản',
  number: 'số',
  boolean: 'giá trị đúng/sai',
  array: 'danh sách ([])',
  object: 'đối tượng ({})',
  null: 'null',
  undefined: 'giá trị bị thiếu',
};

const SYNTAX_ERROR_RULES = [
  {
    pattern: /Expected ',' or '}'/i,
    message: "Thiếu dấu phẩy ',' hoặc dấu ngoặc nhọn đóng '}' sau giá trị thuộc tính.",
  },
  {
    pattern: /Expected ',' or '\]'/i,
    message: "Thiếu dấu phẩy ',' hoặc dấu ngoặc vuông đóng ']' trong danh sách.",
  },
  {
    pattern: /Expected property name or '}'/i,
    message: 'Thiếu tên thuộc tính (đặt trong dấu ngoặc kép) hoặc dư dấu phẩy trước dấu "}".',
  },
  {
    pattern: /Expected double-quoted property name/i,
    message: 'Tên thuộc tính trong JSON phải được đặt trong dấu ngoặc kép (").',
  },
  {
    pattern: /Expected ':' after property name/i,
    message: "Thiếu dấu hai chấm ':' sau tên thuộc tính.",
  },
  {
    pattern: /Unterminated string/i,
    message: 'Chuỗi ký tự chưa được đóng dấu ngoặc kép (").',
  },
  {
    pattern: /Unexpected end of JSON input|end of data/i,
    message: "Nội dung JSON chưa hoàn chỉnh (có thể thiếu dấu đóng ngoặc '}' hoặc ']').",
  },
  {
    pattern: /Unexpected non-whitespace character after JSON/i,
    message: 'Có ký tự thừa sau khi kết thúc đối tượng JSON (có thể dư dấu ngoặc đóng).',
  },
  {
    pattern: /Bad control character/i,
    message: 'Chuỗi chứa ký tự xuống dòng hoặc ký tự điều khiển không hợp lệ (hãy dùng \\n).',
  },
  {
    pattern: /Bad escaped character/i,
    message: "Ký tự thoát (escape) sau dấu '\\' không hợp lệ.",
  },
  {
    pattern: /No number after minus sign/i,
    message: "Thiếu chữ số sau dấu trừ '-'.",
  },
  {
    pattern: /Unexpected token|is not valid JSON/i,
    message: 'Gặp ký tự không hợp lệ trong cú pháp JSON (hãy kiểm tra lại dấu ngoặc và dấu phẩy).',
  },
];

function extractSyntaxLocation(rawText, errorMessage) {
  const lineColMatch =
    errorMessage.match(/\(line (\d+) column (\d+)\)/i) ||
    errorMessage.match(/at line (\d+) column (\d+)/i);

  if (lineColMatch) {
    return {
      line: Number(lineColMatch[1]),
      column: Number(lineColMatch[2]),
    };
  }

  const posMatch = errorMessage.match(/at position (\d+)/i);
  if (posMatch) {
    const pos = Math.min(Number(posMatch[1]), rawText.length);
    const before = rawText.slice(0, pos);
    const lines = before.split('\n');
    return {
      line: lines.length,
      column: lines[lines.length - 1].length + 1,
    };
  }

  return null;
}

function formatJsonSyntaxError(rawText, err) {
  const rawMessage = String(err?.message || '');
  const matched = SYNTAX_ERROR_RULES.find((rule) => rule.pattern.test(rawMessage));
  const detail =
    matched?.message ||
    "Cú pháp JSON không hợp lệ. Vui lòng kiểm tra lại dấu ngoặc '{}', '[]', dấu phẩy và dấu ngoặc kép.";

  const location = extractSyntaxLocation(rawText, rawMessage);
  if (location) {
    return `Lỗi cú pháp JSON tại dòng ${location.line}, cột ${location.column}: ${detail}`;
  }
  return `Lỗi cú pháp JSON: ${detail}`;
}

function formatZodPath(path) {
  if (!Array.isArray(path) || path.length === 0) return '';

  const parts = [];
  for (const segment of path) {
    if (typeof segment === 'number') {
      if (parts.length > 0) {
        parts[parts.length - 1] = `${parts[parts.length - 1]} #${segment + 1}`;
      } else {
        parts.push(`Mục #${segment + 1}`);
      }
    } else {
      parts.push(FIELD_LABELS[segment] || String(segment));
    }
  }
  return parts.join(' → ');
}

function isCustomVietnameseMessage(message) {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(
    message
  );
}

function formatZodIssue(issue) {
  const pathLabel = formatZodPath(issue.path);
  const prefix = pathLabel ? `Dữ liệu không đúng lược đồ CV (${pathLabel}): ` : 'Dữ liệu không đúng lược đồ CV: ';

  if (issue.message && isCustomVietnameseMessage(issue.message)) {
    return `${prefix}${issue.message}`;
  }

  if (issue.code === 'invalid_type') {
    const expected = ZOD_TYPE_LABELS[issue.expected] || issue.expected;
    const received = ZOD_TYPE_LABELS[issue.received] || issue.received;
    return `${prefix}Cần ${expected}, nhưng đang nhận ${received}.`;
  }

  if (issue.code === 'too_small') {
    if (issue.type === 'string' && issue.minimum === 1) {
      return `${prefix}Không được để trống.`;
    }
    const unit = issue.type === 'array' ? 'mục' : 'ký tự';
    return `${prefix}Cần tối thiểu ${issue.minimum} ${unit}.`;
  }

  if (issue.code === 'too_big') {
    const unit = issue.type === 'array' ? 'mục' : 'ký tự';
    return `${prefix}Không được vượt quá ${issue.maximum} ${unit}.`;
  }

  return `${prefix}Giá trị không hợp lệ theo định dạng CV.`;
}

export function validateCvDraftJson(rawText) {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return {
      valid: false,
      errorType: 'syntax',
      message: 'Lỗi cú pháp JSON: Nội dung JSON không được để trống.',
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      valid: false,
      errorType: 'syntax',
      message: formatJsonSyntaxError(rawText, err),
    };
  }

  const validated = parsedCvDataSchema.safeParse(parsed);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    return {
      valid: false,
      errorType: 'schema',
      message: formatZodIssue(firstIssue),
    };
  }

  return {
    valid: true,
    data: validated.data,
  };
}
