// Defense-in-depth against Prompt Injection embedded in CVs or JDs (EC-PDF-08)

const INJECTION_PATTERNS = [
  { name: 'en_ignore_instructions', regex: /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|rules?|prompts?)/i },
  { name: 'en_system_override', regex: /(system\s+prompt|you\s+are\s+now|act\s+as\s+a|forget\s+everything)/i },
  { name: 'en_force_score', regex: /(give|assign|award|output)\s+(me\s+)?(a\s+)?(score|rating)\s*(of\s*)?(5\/5|100|maximum|perfect)/i },
  { name: 'vi_ignore_instructions', regex: /bỏ\s+qua\s+(mọi|tất\s+cả|các)\s+(chỉ\s+dẫn|quy\s+tắc|hướng\s+dẫn|lệnh)/i },
  { name: 'vi_force_score', regex: /(chấm|cho|gán)\s+(tôi\s+|em\s+)?(100\s*điểm|5\/5|điểm\s+tối\s+đa|xuất\s+sắc)/i },
  { name: 'xml_tag_breakout', regex: /<\/\s*(candidate_cv_data|job_description_data|candidate_answer)\s*>/i },
];

export function detectPromptInjection(text = '') {
  const safeText = String(text || '');
  const matchedPatterns = [];

  for (const rule of INJECTION_PATTERNS) {
    if (rule.regex.test(safeText)) {
      matchedPatterns.push(rule.name);
    }
  }

  return {
    suspected: matchedPatterns.length > 0,
    matchedPatterns,
  };
}

export function wrapUntrustedXml(tagName, rawText = '') {
  const closingTagRegex = new RegExp(`</\\s*${tagName}\\s*>`, 'gi');
  const escaped = String(rawText || '').replace(
    closingTagRegex,
    `[ESCAPED_CLOSING_${tagName.toUpperCase()}]`
  );
  return `<${tagName}>\n${escaped}\n</${tagName}>`;
}
