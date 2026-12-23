import { env } from '../../config/env.js';

/**
 * OpenAI-compatible Chat Completions adapter (supports Claude Haiku 4.5 via proxy base_url).
 * Uses native Node.js fetch + AbortController (zero extra runtime dependencies).
 */
export async function callOpenAiCompatibleStructured({
  systemPrompt,
  userPrompt,
  jsonSchema,
  inlinePdfBuffer = null,
  model = env.OPENAI_COMPAT_MODEL,
  baseUrl = env.OPENAI_COMPAT_BASE_URL,
  apiKey = env.OPENAI_COMPAT_API_KEY,
  signal,
}) {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

  const schemaInstruction = `${systemPrompt}\n\n[STRICT JSON OUTPUT REQUIREMENT]\nBạn BẮT BUỘC chỉ trả về ĐÚNG 1 đối tượng JSON hợp lệ (không thêm lời giải thích, không bọc markdown \`\`\`json) tuân thủ tuyệt đối JSON Schema sau:\n${JSON.stringify(jsonSchema)}`;

  let userContent = userPrompt;
  if (inlinePdfBuffer) {
    userContent = [
      {
        type: 'file',
        file: {
          filename: 'candidate_cv.pdf',
          file_data: `data:application/pdf;base64,${inlinePdfBuffer.toString('base64')}`,
        },
      },
      { type: 'text', text: userPrompt },
    ];
  }

  const body = {
    model,
    temperature: 0.2,
    max_tokens: 4096,
    messages: [
      { role: 'system', content: schemaInstruction },
      { role: 'user', content: userContent },
    ],
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    const err = new Error(
      `OpenAI-compatible provider HTTP ${response.status}: ${errorText.slice(0, 200)}`
    );
    err.status = response.status;
    const retryAfterHeader = response.headers.get('retry-after');
    if (retryAfterHeader) {
      const seconds = Number(retryAfterHeader);
      if (Number.isFinite(seconds) && seconds > 0) {
        err.retryAfterMs = Math.round(seconds * 1000);
      } else {
        const parsedDate = Date.parse(retryAfterHeader);
        if (!Number.isNaN(parsedDate)) {
          const delta = parsedDate - Date.now();
          if (delta > 0) err.retryAfterMs = delta;
        }
      }
    }
    throw err;
  }

  const payload = await response.json();
  const rawText = payload?.choices?.[0]?.message?.content || '';
  const usage = payload?.usage || {};

  return {
    provider: 'openai_compatible',
    model: payload?.model || model,
    rawText,
    promptTokens: usage.prompt_tokens || 0,
    completionTokens: usage.completion_tokens || 0,
  };
}
