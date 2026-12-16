import { describe, expect, it, vi } from 'vitest';
import {
  NoopTranslationProvider,
  OpenAiCompatibleTranslationProvider,
  hashSourceText,
  normalizeSourceText,
  stripThinkingAndFences,
} from './index.js';
import type { FetchLike } from './types.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('@checklist/llm', () => {
  it('normalizes whitespace and computes stable SHA-256 hashes', () => {
    expect(normalizeSourceText('  Dammsug   golvet\n  ')).toBe('Dammsug golvet');
    const h1 = hashSourceText('Dammsug golvet');
    const h2 = hashSourceText('  Dammsug   golvet\t');
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
  });

  it('NoopTranslationProvider returns identity translations', async () => {
    const provider = new NoopTranslationProvider();
    const res = await provider.translateBatch(
      [{ key: 'k1', text: 'Torka bord', sourceLanguage: 'sv' }],
      'es',
      'checklist_item',
    );
    expect(res).toEqual({
      translations: { k1: 'Torka bord' },
      modelName: 'noop',
      degradedKeys: [],
    });
  });

  it('passes through same-language and blank items without calling fetch', async () => {
    const fetchFn = vi.fn<FetchLike>();
    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://192.168.2.5:9931/v1',
      model: 'qwen4-a35b',
      fetchFn,
    });

    const result = await provider.translateBatch(
      [
        { key: 'same', text: 'Limpiar cocina', sourceLanguage: 'ES' },
        { key: 'blank', text: '   ', sourceLanguage: 'sv' },
      ],
      'es',
      'checklist_item',
    );

    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.translations).toEqual({ same: 'Limpiar cocina', blank: '   ' });
    expect(result.degradedKeys).toEqual([]);
  });

  it('batches uncached items in one request with enable_thinking: false', async () => {
    const fetchFn = vi.fn<FetchLike>(async (url, init) => {
      expect(url).toBe('http://192.168.2.5:9931/v1/chat/completions');
      expect(init?.headers).toMatchObject({
        'Content-Type': 'application/json',
        Authorization: 'Bearer secret-key',
      });
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
      expect(body.model).toBe('qwen4-a35b');

      return jsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                k1: 'Vacuum the floor',
                k2: 'Wipe the mirrors',
              }),
            },
          },
        ],
      });
    });

    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://192.168.2.5:9931/v1/',
      apiKey: 'secret-key',
      model: 'qwen4-a35b',
      fetchFn,
    });

    const result = await provider.translateBatch(
      [
        { key: 'k0', text: 'Already English', sourceLanguage: 'en' },
        { key: 'k1', text: 'Dammsug golvet', sourceLanguage: 'sv' },
        { key: 'k2', text: 'Torka speglarna', sourceLanguage: 'sv' },
      ],
      'en',
      'checklist_item',
    );

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      translations: {
        k0: 'Already English',
        k1: 'Vacuum the floor',
        k2: 'Wipe the mirrors',
      },
      modelName: 'qwen4-a35b',
      degradedKeys: [],
    });
  });

  it('strips <think> blocks and markdown code fences before parsing JSON', async () => {
    expect(stripThinkingAndFences('<think>reasoning</think>\n```json\n{"a":"b"}\n```')).toBe(
      '{"a":"b"}',
    );

    const fetchFn = vi.fn<FetchLike>(async () =>
      jsonResponse({
        choices: [
          {
            message: {
              content: '<think>Translating note...</think>\n```json\n{"n1": "Broken tile"}\n```',
            },
          },
        ],
      }),
    );

    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://localhost:9931/v1',
      model: 'qwen4',
      fetchFn,
    });

    const result = await provider.translateBatch(
      [{ key: 'n1', text: 'Trasig kakelplatta', sourceLanguage: 'sv' }],
      'en',
      'employee_note',
    );

    expect(result.translations).toEqual({ n1: 'Broken tile' });
    expect(result.degradedKeys).toEqual([]);
  });

  it('degrades gracefully on timeout without throwing', async () => {
    const fetchFn = vi.fn<FetchLike>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://localhost:9931/v1',
      model: 'qwen4',
      timeoutMs: 25,
      fetchFn,
    });

    const result = await provider.translateBatch(
      [{ key: 'k1', text: 'Töm papperskorgar', sourceLanguage: 'sv' }],
      'es',
      'checklist_item',
    );

    expect(result.translations).toEqual({ k1: 'Töm papperskorgar' });
    expect(result.degradedKeys).toEqual(['k1']);
  });

  it('degrades gracefully on HTTP error and partial JSON responses', async () => {
    const httpErrorFetch = vi.fn<FetchLike>(async () => jsonResponse({ error: 'down' }, 503));
    const provider1 = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://localhost:9931/v1',
      model: 'qwen4',
      fetchFn: httpErrorFetch,
    });

    const res1 = await provider1.translateBatch(
      [{ key: 'k1', text: 'Rengör kök', sourceLanguage: 'sv' }],
      'en',
      'checklist_item',
    );
    expect(res1.translations).toEqual({ k1: 'Rengör kök' });
    expect(res1.degradedKeys).toEqual(['k1']);

    const partialFetch = vi.fn<FetchLike>(async () =>
      jsonResponse({
        choices: [{ message: { content: JSON.stringify({ k1: 'Clean kitchen' }) } }],
      }),
    );
    const provider2 = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://localhost:9931/v1',
      model: 'qwen4',
      fetchFn: partialFetch,
    });

    const res2 = await provider2.translateBatch(
      [
        { key: 'k1', text: 'Rengör kök', sourceLanguage: 'sv' },
        { key: 'k2', text: 'Skura badrum', sourceLanguage: 'sv' },
      ],
      'en',
      'checklist_item',
    );
    expect(res2.translations).toEqual({ k1: 'Clean kitchen', k2: 'Skura badrum' });
    expect(res2.degradedKeys).toEqual(['k2']);
  });

  it('supports job_type translation context with category-specific prompt', async () => {
    const fetchFn = vi.fn<FetchLike>(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: string }>;
      };
      expect(body.messages[0]?.content).toContain('job-type category names');
      const userPayload = JSON.parse(body.messages[1]?.content ?? '{}') as { context?: string };
      expect(userPayload.context).toBe('job_type');
      return jsonResponse({
        choices: [{ message: { content: JSON.stringify({ jt1: 'Office Cleaning' }) } }],
      });
    });

    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://localhost:9931/v1',
      model: 'qwen4',
      fetchFn,
    });

    const result = await provider.translateBatch(
      [{ key: 'jt1', text: 'Kontorsstädning', sourceLanguage: 'sv' }],
      'en',
      'job_type',
    );
    expect(result.translations).toEqual({ jt1: 'Office Cleaning' });
    expect(result.degradedKeys).toEqual([]);
  });

  it('supports checklist_section translation context', async () => {
    const fetchFn = vi.fn<FetchLike>(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: string }>;
      };
      expect(body.messages[0]?.content).toContain('room or area section headings');
      const userPayload = JSON.parse(body.messages[1]?.content ?? '{}') as { context?: string };
      expect(userPayload.context).toBe('checklist_section');
      return jsonResponse({
        choices: [{ message: { content: JSON.stringify({ s1: 'Kitchen' }) } }],
      });
    });

    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://localhost:9931/v1',
      model: 'qwen4',
      fetchFn,
    });

    const result = await provider.translateBatch(
      [{ key: 's1', text: 'Kök', sourceLanguage: 'sv' }],
      'en',
      'checklist_section',
    );
    expect(result.translations).toEqual({ s1: 'Kitchen' });
    expect(result.degradedKeys).toEqual([]);
  });
});
