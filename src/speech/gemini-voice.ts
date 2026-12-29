import { failureOf, GeminiError } from '../read/gemini';
import { getPrefs } from '../lib/prefs';
import { bare, takeEvents, toWav } from './pcm';
import { ACCENTS, isAccent, type AccentId } from './accents';

const API = 'https://generativelanguage.googleapis.com/v1beta';
/** Lite 快而且便宜；另一個音質較好。 */
const MODELS = { fast: 'gemini-3.8-flash-lite-tts', best: 'gemini-3.8-flash-tts' };
const LIST = 'gemini-voices';
/** 聲音庫沒有的口音，做一個存起來重複用。 */
const MADE = 'gemini-made';
const DAY = 24 * 60 * 60 * 1000;
/** 一個字約 50 KB、一句約 250 KB，超過就丟掉最舊的。 */
const KEEP = 600;

interface LibraryVoice {
  id?: string;
  type?: string;
  language_code?: string;
  region_code?: string;
  accent?: string;
}
type Library = Partial<Record<AccentId, string[]>>;

/** 從聲音庫挑出每種口音的英文聲音。 */
export function sortVoices(voices: readonly LibraryVoice[]): Library {
  const library: Library = {};
  for (const { id, type = '', language_code = '', region_code = '', accent = '' } of voices) {
    if (!id || /prompted|replicated/i.test(type) || !/^en\b/i.test(language_code)) continue;
    const region = /^en[-_]([a-z]{2})\b/i.exec(language_code)?.[1]?.toUpperCase() ?? region_code.toUpperCase();
    // 口音寫得比地區準
    const found = ACCENTS.find(({ match }) => match.test(accent)) ?? (accent ? undefined : ACCENTS.find((one) => one.id === region));
    if (found) (library[found.id] ??= []).push(id);
  }
  return library;
}

async function get(key: string, url: string, init: RequestInit = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: { 'x-goog-api-key': key, 'content-type': 'application/json' } });
  } catch {
    throw new GeminiError('offline');
  }
  const body = (await response.json().catch(() => ({}))) as { error?: Parameters<typeof failureOf>[1] };
  if (!response.ok) throw new GeminiError(failureOf(response.status, body.error), body.error?.message);
  return body;
}

async function library(key: string): Promise<Library> {
  const saved = JSON.parse(localStorage.getItem(LIST) ?? 'null') as { at: number; library: Library } | null;
  if (saved && Date.now() - saved.at < 30 * DAY) return saved.library;
  const voices: LibraryVoice[] = [];
  let page = '';
  do {
    const query = new URLSearchParams({ page_size: '1000', ...(page && { page_token: page }) });
    const reply = (await get(key, `${API}/voices?${query}`)) as { voices?: LibraryVoice[]; next_page_token?: string; nextPageToken?: string };
    voices.push(...(reply.voices ?? []));
    page = reply.next_page_token ?? reply.nextPageToken ?? '';
  } while (page && voices.length < 5000);
  const found = sortVoices(voices);
  localStorage.setItem(LIST, JSON.stringify({ at: Date.now(), library: found }));
  return found;
}

/** 同一段文字固定用同一個聲音，存過的才用得到。 */
const pick = <T>(choices: readonly T[], text: string): T => choices[[...text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) >>> 0, 7) % choices.length]!;

/** 用文字描述做一個聲音，回傳編號。一年沒用到，Google 才會刪掉。 */
export async function makeVoice(key: string, name: string, input: string): Promise<string> {
  const made = (await get(key, `${API}/voices`, {
    method: 'POST',
    body: JSON.stringify({ store: true, voice: { type: 'prompted', display_name: name, model: MODELS.best, prompted: { input } } }),
  })) as { id?: string };
  if (!made.id) throw new GeminiError('failed', '沒有拿到聲音編號');
  return made.id;
}

export async function removeVoice(key: string, id: string): Promise<void> {
  await get(key, `${API}/voices/${id}`, { method: 'DELETE' });
}

/** 這種口音用哪個聲音：先找聲音庫，沒有就做一個。 */
async function voiceFor(key: string, accent: AccentId, text: string): Promise<string> {
  const choices = (await library(key))[accent];
  if (choices) return pick(choices, text);
  const made = JSON.parse(localStorage.getItem(MADE) ?? '{}') as Partial<Record<AccentId, string>>;
  const { adjective } = ACCENTS.find(({ id }) => id === accent)!;
  const id = made[accent] ?? (await makeVoice(key, `${adjective} speaker`, `A friendly adult with a natural ${adjective} English accent, speaking clearly at an everyday pace, like a speaker in an English listening test.`));
  localStorage.setItem(MADE, JSON.stringify({ ...made, [accent]: id }));
  return id;
}

/** 換過金鑰或聲音過期時，記住的編號會失效。 */
function forget(): void {
  localStorage.removeItem(MADE);
  localStorage.removeItem(LIST);
}

interface Reply {
  candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
  error?: Parameters<typeof failureOf>[1];
}
type Chunk = Uint8Array<ArrayBuffer>;

/** 邊做邊收，每收到一段聲音就呼叫 onChunk。 */
async function stream(key: string, text: string, voice: string, model: string, onChunk: (chunk: Chunk) => void): Promise<void> {
  const take = (event: unknown) => {
    const { candidates, error } = event as Reply;
    if (error) throw new GeminiError('failed', error.message);
    for (const part of candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) onChunk(bare(Uint8Array.from(atob(part.inlineData.data), (letter) => letter.charCodeAt(0))));
    }
  };
  let response: Response;
  try {
    response = await fetch(`${API}/models/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } },
      }),
    });
  } catch {
    throw new GeminiError('offline');
  }
  if (!response.ok) {
    const { error } = (await response.json().catch(() => ({}))) as Reply;
    throw new GeminiError(failureOf(response.status, error), error?.message);
  }
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) rest = takeEvents(rest + part.value, take);
  } catch (error) {
    throw error instanceof GeminiError ? error : new GeminiError('offline');
  }
  takeEvents(`${rest}\n`, take);
}

interface Job {
  chunks: Chunk[];
  listeners: Set<(chunk: Chunk) => void>;
  done: Promise<Blob>;
}
/** 正在做的聲音。先準備好的和按下播放的共用，不會要兩次。 */
const jobs = new Map<string, Job>();

async function make(job: Job, name: string, key: string, text: string, who: string, model: string): Promise<Blob> {
  const add = (chunk: Chunk) => {
    job.chunks.push(chunk);
    job.listeners.forEach((listener) => listener(chunk));
  };
  const say = async (using: string) => stream(key, text, isAccent(who) ? await voiceFor(key, who, text) : who, using, add);
  /** 用量、連線和金鑰問題重試也沒用，已經開始播的也不能重來。 */
  const again = (error: unknown) => {
    if (job.chunks.length > 0 || !(error instanceof GeminiError) || !['failed', 'model'].includes(error.reason)) throw error;
  };
  await say(model)
    .catch((error: unknown) => {
      again(error);
      if (model === MODELS.best) throw error;
      return say(MODELS.best); // 快的模型可能不收這個聲音
    })
    .catch((error: unknown) => {
      again(error);
      if (!isAccent(who)) throw error;
      forget(); // 記住的編號可能失效了
      return say(model);
    });
  if (job.chunks.length === 0) throw new GeminiError('failed', '沒有聲音');
  const blob = toWav(job.chunks);
  const store = await caches.open('gemini-voice');
  await store.put(name, new Response(blob)).catch((error: unknown) => console.warn('聲音沒有存下來', error));
  const names = await store.keys();
  for (const old of names.slice(0, Math.max(0, names.length - KEEP))) void store.delete(old);
  return blob;
}

/** who 是口音，或 voice_ 開頭的自訂聲音。唸過的存在這台裝置，不重複花用量。給 onChunk 就能邊收邊播；存過的直接回傳，不會呼叫。 */
export async function geminiClip(key: string, text: string, who: string, onChunk?: (chunk: Chunk) => void): Promise<Blob> {
  const best = getPrefs().bestVoice;
  const name = `${location.origin}/voice/${who}/${encodeURIComponent(text)}${best ? '?best' : ''}`;
  const saved = await (await caches.open('gemini-voice')).match(name);
  if (saved) return saved.blob();
  let job = jobs.get(name);
  if (!job) {
    job = { chunks: [], listeners: new Set(), done: Promise.resolve(new Blob()) };
    jobs.set(name, job);
    job.done = make(job, name, key, text, who, best ? MODELS.best : MODELS.fast).finally(() => jobs.delete(name));
  }
  if (onChunk) {
    job.chunks.forEach(onChunk);
    job.listeners.add(onChunk);
  }
  return job.done;
}
