import { afterEach, describe, expect, it, vi } from 'vitest';
import { askGemini, GeminiError } from '../src/read/gemini';

const respond = (status: number, body: unknown) => vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
const answer = (text: string, finishReason = 'STOP') => ({ candidates: [{ finishReason, content: { parts: [{ text: '想法', thought: true }, { text }] } }] });
const ask = () => askGemini<{ ok: boolean }>({ access: { key: 'k-123', model: 'gemini-x' }, system: 's', prompt: 'p', schema: { type: 'object' } });
const reason = async () => ask().then(() => 'none', (error: GeminiError) => error.reason);

afterEach(() => vi.unstubAllGlobals());

it('用指定的模型；金鑰只放在標頭，不放進網址', async () => {
  const fetch = respond(200, answer('{"ok":true}'));
  vi.stubGlobal('fetch', fetch);
  expect(await ask()).toEqual({ ok: true });
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent');
  expect(init.headers).toMatchObject({ 'x-goog-api-key': 'k-123' });
  expect(JSON.parse(init.body as string).generationConfig.responseFormat.text).toEqual({ mimeType: 'APPLICATION_JSON', schema: { type: 'object' } });
});

describe('錯誤分類', () => {
  const failure = (status: number, code: string, details: unknown[] = []) => respond(status, { error: { code: status, status: code, message: code, details } });
  it.each([
    ['金鑰無效', failure(400, 'INVALID_ARGUMENT', [{ reason: 'API_KEY_INVALID' }]), 'key'],
    ['金鑰剛建立還沒生效', failure(401, 'UNAUTHENTICATED'), 'key'],
    ['金鑰被停用', failure(403, 'PERMISSION_DENIED'), 'key'],
    ['超過用量', failure(429, 'RESOURCE_EXHAUSTED'), 'quota'],
    ['模型不存在或已下架', failure(404, 'NOT_FOUND'), 'model'],
    ['服務忙線', failure(503, 'UNAVAILABLE'), 'busy'],
    ['其他請求錯誤', failure(400, 'INVALID_ARGUMENT'), 'failed'],
    ['內容被擋', respond(200, { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }), 'blocked'],
    ['回答中途被擋', respond(200, answer('{"ok"', 'RECITATION')), 'blocked'],
    ['回答被截斷', respond(200, answer('{"ok"', 'MAX_TOKENS')), 'failed'],
    ['回傳的 JSON 壞掉', respond(200, answer('not json')), 'failed'],
  ])('%s', async (_name, fetch, expected) => {
    vi.stubGlobal('fetch', fetch);
    expect(await reason()).toBe(expected);
  });
  it('沒有網路', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    expect(await reason()).toBe('offline');
  });
  it('錯誤訊息不包含金鑰', async () => {
    vi.stubGlobal('fetch', failure(400, 'INVALID_ARGUMENT'));
    await expect(ask()).rejects.not.toThrow(/k-123/);
  });
});

it('預設用最少的推理；模型不支援就改用低度，之後直接用低度', async () => {
  const levels: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const level = JSON.parse(init.body as string).generationConfig.thinkingConfig.thinkingLevel;
    levels.push(level);
    return level === 'MINIMAL'
      ? new Response(JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: 'Thinking level MINIMAL is not supported for this model.' } }), { status: 400 })
      : new Response(JSON.stringify(answer('{"ok":true}')));
  }));
  const askThinker = () => askGemini({ access: { key: 'k', model: 'always-thinks' }, system: 's', prompt: 'p', schema: {} });
  await askThinker();
  await askThinker();
  expect(levels).toEqual(['MINIMAL', 'LOW', 'LOW']);
});
