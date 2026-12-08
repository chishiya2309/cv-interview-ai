import { afterEach, describe, expect, it, vi } from 'vitest';
import { callOpenAiCompatibleStructured } from '../ai/gateway/openaiCompatible.adapter.js';

describe('OpenAI-Compatible Adapter (Claude Haiku 4.5)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends OpenAI Chat Completions payload to custom base_url and parses usage tokens', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'claude-haiku-4-5',
        choices: [
          {
            message: {
              content: '{"isValidCv":true,"rejectionReason":null,"layoutWarnings":[],"parsedData":null}',
            },
          },
        ],
        usage: {
          prompt_tokens: 150,
          completion_tokens: 40,
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await callOpenAiCompatibleStructured({
      systemPrompt: 'System prompt',
      userPrompt: 'Candidate CV text',
      jsonSchema: { type: 'object' },
      model: 'claude-haiku-4-5',
      baseUrl: 'https://gpt.teamsoclo.site/v1',
      apiKey: 'test-key-placeholder',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://gpt.teamsoclo.site/v1/chat/completions');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer test-key-placeholder');

    const sentBody = JSON.parse(options.body);
    expect(sentBody.model).toBe('claude-haiku-4-5');
    expect(sentBody.messages[0].role).toBe('system');
    expect(sentBody.messages[1].role).toBe('user');

    expect(res.provider).toBe('openai_compatible');
    expect(res.model).toBe('claude-haiku-4-5');
    expect(res.promptTokens).toBe(150);
    expect(res.completionTokens).toBe(40);
  });
});
