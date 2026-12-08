import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.js';

let cachedClient = null;

function getGeminiClient() {
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
}

export async function callGeminiStructured({
  systemPrompt,
  userPrompt,
  jsonSchema,
  inlinePdfBuffer = null,
  model = env.GEMINI_MODEL,
  signal,
}) {
  const ai = getGeminiClient();

  const parts = [];
  if (inlinePdfBuffer) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: inlinePdfBuffer.toString('base64'),
      },
    });
  }
  parts.push({ text: userPrompt });

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      responseJsonSchema: jsonSchema,
      temperature: 0.2,
    },
    ...(signal ? { abortSignal: signal } : {}),
  });

  const rawText = response?.text || '';
  const usage = response?.usageMetadata || {};

  return {
    provider: 'gemini',
    model,
    rawText,
    promptTokens: usage.promptTokenCount || 0,
    completionTokens: usage.candidatesTokenCount || 0,
  };
}
