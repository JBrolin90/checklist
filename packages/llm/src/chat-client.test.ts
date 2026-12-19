import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_TOKENS,
  extractJsonObject,
  requestSingleChatCompletion,
  resolveDefaultMaxTokens,
} from './index.js';
import type { FetchLike } from './types.js';

describe('@checklist/llm chat-client & extractJsonObject', () => {
  it('defaults max_tokens to 32768 and honors LLM_MAX_TOKENS env and explicit overrides', async () => {
    expect(DEFAULT_MAX_TOKENS).toBe(32_768);
    expect(resolveDefaultMaxTokens({})).toBe(32_768);
    expect(resolveDefaultMaxTokens({ LLM_MAX_TOKENS: '65536' })).toBe(65_536);
    expect(resolveDefaultMaxTokens({ LLM_MAX_TOKENS: 'invalid' })).toBe(32_768);
    expect(resolveDefaultMaxTokens({ LLM_MAX_TOKENS: '-5' })).toBe(32_768);

    const seen: Array<number | undefined> = [];
    const fetchFn = vi.fn<FetchLike>(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { max_tokens?: number };
      seen.push(body.max_tokens);
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    await requestSingleChatCompletion(
      { baseUrl: 'http://localhost:9931/v1', model: 'qwen4' },
      { messages: [{ role: 'user', content: 'hi' }] },
      fetchFn,
    );
    await requestSingleChatCompletion(
      { baseUrl: 'http://localhost:9931/v1', model: 'qwen4' },
      { messages: [{ role: 'user', content: 'hi' }], maxTokens: 16_384 },
      fetchFn,
    );

    expect(seen).toEqual([32_768, 16_384]);
  });

  it('extractJsonObject strips <think> blocks, inline code fences, and surrounding prose', () => {
    const raw = [
      '<think>analyzing items...</think>',
      'Sure! Here is the result:',
      '```json',
      '{"actions":[{"action":"split","count":2}]}',
      '```',
      'Let me know if you need anything else.',
    ].join('\n');

    expect(extractJsonObject<{ actions: Array<{ action: string; count: number }> }>(raw)).toEqual({
      actions: [{ action: 'split', count: 2 }],
    });

    const plainProse = 'Result: {"a": 1, "b": "Dammsug golvet"} done.';
    expect(extractJsonObject<{ a: number; b: string }>(plainProse)).toEqual({
      a: 1,
      b: 'Dammsug golvet',
    });

    expect(() => extractJsonObject('[1,2,3]')).toThrow(/JSON object/);
    expect(() => extractJsonObject('no json here')).toThrow(/Failed to extract JSON object/);
  });
});
