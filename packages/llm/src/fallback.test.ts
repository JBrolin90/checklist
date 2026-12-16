import { describe, expect, it, vi } from 'vitest';
import {
  OpenAiCompatibleTranslationProvider,
  isOpenRouterBaseUrl,
  requestChatCompletionWithFallback,
  type FetchLike,
} from './index.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('@checklist/llm fallback inference', () => {
  it('detects OpenRouter base URLs accurately', () => {
    expect(isOpenRouterBaseUrl('https://openrouter.ai/api/v1')).toBe(true);
    expect(isOpenRouterBaseUrl('http://192.168.2.5:9931/v1')).toBe(false);
  });

  it('fails over from primary HTTP 503 to OpenRouter fallback with reasoning disabled', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const fetchFn: FetchLike = vi.fn(async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      calls.push({ url, headers, body });

      if (url.startsWith('http://192.168.2.5:9931')) {
        return jsonResponse({ error: 'busy' }, 503);
      }

      return jsonResponse({
        choices: [{ message: { content: JSON.stringify({ k1: 'Wipe kitchen counters' }) } }],
      });
    });

    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://192.168.2.5:9931/v1',
      model: 'Qwen4-35B-Quality',
      fallback: {
        baseUrl: 'https://openrouter.ai/api/v1',
        apiKey: 'or-secret',
        model: 'qwen/qwen4-35b-a3b',
      },
      fetchFn,
    });

    const result = await provider.translateBatch(
      [{ key: 'k1', text: 'Torka köksbänkar', sourceLanguage: 'sv' }],
      'en',
      'checklist_item',
    );

    expect(calls).toHaveLength(2);
    expect(calls[0]?.body['chat_template_kwargs']).toEqual({ enable_thinking: false });
    expect(calls[1]?.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(calls[1]?.headers['Authorization']).toBe('Bearer or-secret');
    expect(calls[1]?.headers['X-Title']).toBe('Checklist Management System');
    expect(calls[1]?.body['reasoning']).toEqual({ enabled: false });
    expect(calls[1]?.body['chat_template_kwargs']).toBeUndefined();

    expect(result).toEqual({
      translations: { k1: 'Wipe kitchen counters' },
      modelName: 'qwen/qwen4-35b-a3b',
      degradedKeys: [],
      usedFallback: true,
    });
  });

  it('fails over when primary times out or returns malformed JSON', async () => {
    const timeoutFetch: FetchLike = vi.fn(async (url, init) => {
      if (url.startsWith('http://local')) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        });
      }
      return jsonResponse({ choices: [{ message: { content: '{"s1":"Kitchen"}' } }] });
    });

    const p1 = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://local/v1',
      model: 'local',
      timeoutMs: 15,
      fallback: { baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'k', model: 'qwen/qwen4-35b-a3b' },
      fetchFn: timeoutFetch,
    });
    const r1 = await p1.translateBatch([{ key: 's1', text: 'Kök', sourceLanguage: 'sv' }], 'en', 'checklist_section');
    expect(r1.translations).toEqual({ s1: 'Kitchen' });
    expect(r1.usedFallback).toBe(true);

    const badJsonFetch: FetchLike = vi.fn(async (url) => {
      if (url.startsWith('http://local')) {
        return jsonResponse({ choices: [{ message: { content: 'not json' } }] });
      }
      return jsonResponse({ choices: [{ message: { content: '{"s1":"Bathroom"}' } }] });
    });
    const p2 = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://local/v1',
      model: 'local',
      fallback: { baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'k', model: 'qwen/qwen4-35b-a3b' },
      fetchFn: badJsonFetch,
    });
    const r2 = await p2.translateBatch([{ key: 's1', text: 'Badrum', sourceLanguage: 'sv' }], 'en', 'checklist_section');
    expect(r2.translations).toEqual({ s1: 'Bathroom' });
    expect(r2.usedFallback).toBe(true);
  });

  it('degrades gracefully when both primary and fallback fail, and throws on direct helper double failure', async () => {
    const failFetch: FetchLike = vi.fn(async () => jsonResponse({ error: 'down' }, 502));
    const provider = new OpenAiCompatibleTranslationProvider({
      baseUrl: 'http://local/v1',
      model: 'local',
      fallback: { baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'k', model: 'qwen/qwen4-35b-a3b' },
      fetchFn: failFetch,
    });
    const degraded = await provider.translateBatch(
      [{ key: 'k1', text: 'Dammsug', sourceLanguage: 'sv' }],
      'en',
      'checklist_item',
    );
    expect(degraded.translations).toEqual({ k1: 'Dammsug' });
    expect(degraded.degradedKeys).toEqual(['k1']);

    await expect(
      requestChatCompletionWithFallback(
        { baseUrl: 'http://local/v1', model: 'local' },
        { baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'k', model: 'qwen/qwen4-35b-a3b' },
        { messages: [{ role: 'user', content: 'hi' }] },
        failFetch,
      ),
    ).rejects.toThrow(/Primary LLM failed.*fallback LLM failed/);
  });
});
