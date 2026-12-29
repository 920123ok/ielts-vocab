import { failureOf, GeminiError } from '../read/gemini';
import { ACCENTS, isAccent, type AccentId } from './accents';

const API = 'https://generativelanguage.googleapis.com/v1beta';
const MODEL = 'gemini-3.8-flash-tts';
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

function toBlob(data: string, mime: string): Blob {
  const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
  return new Blob([bytes], { type: /wav/i.test(mime) || !mime ? 'audio/wav' : mime });
}

/** 用文字描述做一個聲音，回傳編號。一年沒用到，Google 才會刪掉。 */
export async function makeVoice(key: string, name: string, input: string): Promise<string> {
  const made = (await get(key, `${API}/voices`, {
    method: 'POST',
    body: JSON.stringify({ store: true, voice: { type: 'prompted', display_name: name, model: MODEL, prompted: { input } } }),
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

/** who 是口音，或 voice_ 開頭的自訂聲音。唸過的存在這台裝置，不重複花用量。 */
export async function geminiClip(key: string, text: string, who: string): Promise<Blob> {
  const store = await caches.open('gemini-voice');
  const name = `${location.origin}/voice/${who}/${encodeURIComponent(text)}`;
  const saved = await store.match(name);
  if (saved) return saved.blob();

  const say = async () =>
    (await get(key, `${API}/models/${MODEL}:generateContent`, {
      method: 'POST',
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: isAccent(who) ? await voiceFor(key, who, text) : who } } },
      }),
    })) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] };
  const reply = await say().catch((error: unknown) => {
    // 忘掉失效的編號再試一次；用量、連線和金鑰問題重試也沒用
    if (!isAccent(who) || !(error instanceof GeminiError) || !['failed', 'model'].includes(error.reason)) throw error;
    forget();
    return say();
  });
  const audio = reply.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
  if (!audio?.data) throw new GeminiError('failed', '沒有聲音');
  const blob = toBlob(audio.data, audio.mimeType ?? '');
  await store.put(name, new Response(blob)).catch((error: unknown) => console.warn('聲音沒有存下來', error));
  const names = await store.keys();
  for (const old of names.slice(0, Math.max(0, names.length - KEEP))) void store.delete(old);
  return blob;
}
