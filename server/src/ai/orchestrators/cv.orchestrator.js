import {
  cvAnalyzeLlmOutputSchema,
  cvParseLlmOutputSchema,
} from '@cv-ai/shared/schemas/cv.schema.js';
import {
  extractPiiSignals,
  maskParsedCvDataInRam,
  maskPiiInRam,
} from '../guardrails/pii.masker.js';
import {
  detectPromptInjection,
  wrapUntrustedXml,
} from '../guardrails/injection.guard.js';
import {
  CV_PARSE_JSON_SCHEMA,
  CV_PARSE_SYSTEM_PROMPT,
} from '../prompts/v1.0/cvParse.prompt.js';
import {
  buildCvAnalyzeSystemPrompt,
  CV_ANALYZE_JSON_SCHEMA,
} from '../prompts/v1.0/cvAnalyze.prompt.js';
import { generateStructuredOutput } from '../gateway/llm.gateway.js';

export async function orchestrateCvParse({
  userId,
  method, // 'text' | 'vision' | 'pasted'
  rawText = '',
  visionPdfBuffer = null,
}) {
  const piiSignals = extractPiiSignals(rawText);
  const injection = detectPromptInjection(rawText);

  // Mask PII in RAM before sending text to external LLM (CF-03, NFR-03)
  const maskedText = maskPiiInRam(rawText);

  const userPrompt =
    method === 'vision'
      ? `Hãy đọc tệp PDF CV đính kèm (được chuyển sang nhánh Vision do dạng ảnh hoặc lỗi font), xác định isValidCv và bóc tách nội dung sạch sang 5 khối JSON.\n${
          maskedText
            ? `Văn bản phụ trích xuất được (có thể thiếu/lỗi font):\n${wrapUntrustedXml('candidate_cv_data', maskedText)}`
            : ''
        }`
      : `Hãy kiểm tra tính hợp lệ (isValidCv) và bóc tách CV sau sang đúng 5 khối JSON chuẩn hóa:\n${wrapUntrustedXml('candidate_cv_data', maskedText)}`;

  const llmResult = await generateStructuredOutput({
    userId,
    taskType: 'PDF_PARSE',
    systemPrompt: CV_PARSE_SYSTEM_PROMPT,
    userPrompt,
    jsonSchema: CV_PARSE_JSON_SCHEMA,
    zodSchema: cvParseLlmOutputSchema,
    inlinePdfBuffer: method === 'vision' ? visionPdfBuffer : null,
    timeoutMs: 60_000,
    pdfExtractionOutcome: method === 'vision' ? 'vision' : 'text',
    injectionSuspected: injection.suspected,
  });

  // For Vision PDFs where rawText was empty, infer piiSignals from parsed text if needed
  const mergedSignals =
    method === 'vision' && !rawText
      ? {
          hasContactInfo: Boolean(llmResult.parsedData?.summary),
          hasGithubLink: JSON.stringify(llmResult.parsedData || {})
            .toLowerCase()
            .includes('github'),
          hasPortfolioLink: JSON.stringify(llmResult.parsedData || {})
            .toLowerCase()
            .includes('http'),
        }
      : piiSignals;

  return {
    ...llmResult,
    piiSignals: mergedSignals,
    injectionSuspected: injection.suspected,
  };
}

export async function orchestrateCvGapAnalysis({
  userId,
  targetLevel,
  parsedData,
  piiSignals,
  jdText,
}) {
  // Mask PII on an in-RAM deep copy only; clean DB parsedData remains untouched (CF-03)
  const maskedCv = maskParsedCvDataInRam(parsedData);
  const maskedJd = maskPiiInRam(jdText);

  const cvJsonString = JSON.stringify(maskedCv, null, 2);
  const injection = detectPromptInjection(`${cvJsonString}\n${maskedJd}`);

  const userPrompt = [
    `Cấp độ ứng tuyển mục tiêu (targetLevel): ${targetLevel}`,
    `Tín hiệu ATS đã trích xuất trước khi che mờ PII (dùng chấm tiêu chí C5): ${JSON.stringify(piiSignals)}`,
    'Dữ liệu CV ứng viên (đã che mờ PII):',
    wrapUntrustedXml('candidate_cv_data', cvJsonString),
    'Mô tả công việc (JD):',
    wrapUntrustedXml('job_description_data', maskedJd),
  ].join('\n\n');

  const analysis = await generateStructuredOutput({
    userId,
    taskType: 'CV_ANALYZE',
    systemPrompt: buildCvAnalyzeSystemPrompt(targetLevel),
    userPrompt,
    jsonSchema: CV_ANALYZE_JSON_SCHEMA,
    zodSchema: cvAnalyzeLlmOutputSchema,
    timeoutMs: 60_000,
    injectionSuspected: injection.suspected,
  });

  return {
    analysis,
    injectionSuspected: injection.suspected,
  };
}
