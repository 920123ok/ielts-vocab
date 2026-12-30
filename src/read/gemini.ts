import { getPrefs } from '../lib/prefs';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

/** 使用者的金鑰和選的模型。 */
export interface Access {
  key: string;
  model: string;
}

export type GeminiFailure = 'key' | 'model' | 'quota' | 'busy' | 'blocked' | 'offline' | 'failed';

export class GeminiError extends Error {
  readonly reason: GeminiFailure;
  constructor(reason: GeminiFailure, detail = '') {
    super(`Gemini ${reason} ${detail}`.trim());
    this.reason = reason;
  }
}

export const GEMINI_MESSAGE: Record<GeminiFailure, string> = {
  key: 'Gemini 不接受這把金鑰。剛建立的金鑰要等一分鐘左右；還是不行，就到「設定」重新貼上。',
  model: '這個模型現在不能用，請到「設定」換一個。',
  quota: '這把金鑰目前的用量到上限了。等一下再試，或到「設定」換一個模型。',
  busy: 'Gemini 現在忙線，過一會兒再試。',
  blocked: 'Gemini 拒絕註解這一段，其他段落不受影響。',
  offline: '連不到 Gemini，請檢查網路。',
  failed: 'Gemini 的回答不完整，請再試一次。',
};

interface Request {
  access: Access;
  system: string;
  prompt: string;
  schema: object;
  /** 一起送的聲音或影片。 */
  media?: object;
  /** 需要想清楚的工作，例如改作文，不跟著設定關掉推理。 */
  deep?: boolean;
  signal?: AbortSignal;
}

interface Reply {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  promptFeedback?: { blockReason?: string };
  error?: { status?: string; message?: string; details?: { reason?: string }[] };
}

export function failureOf(status: number, error: Reply['error']): GeminiFailure {
  if (status === 401 || status === 403 || error?.details?.some((detail) => detail.reason?.startsWith('API_KEY'))) return 'key';
  if (status === 404) return 'model';
  if (status === 429) return 'quota';
  return status >= 500 ? 'busy' : 'failed';
}

/** 有些模型不能把推理關到最低，試過一次就記住。 */
const mustThink = new Set<string>();

/** 問 Gemini，並要求照 schema 回傳 JSON。 */
export async function askGemini<T>(request: Request): Promise<T> {
  const { access, system, prompt, schema, media, signal, deep = getPrefs().thinking } = request;
  const quick = !deep && !mustThink.has(access.model);
  let response: Response;
  try {
    response = await fetch(`${ENDPOINT}/${access.model}:generateContent`, {
      method: 'POST',
      signal: signal ?? null,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': access.key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [...(media ? [media] : []), { text: prompt }] }],
        generationConfig: {
          ...(media && { mediaResolution: 'MEDIA_RESOLUTION_LOW' }),
          thinkingConfig: { thinkingLevel: quick ? 'MINIMAL' : 'LOW' },
          responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } },
        },
      }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new GeminiError('offline');
  }
  const reply = (await response.json().catch(() => ({}))) as Reply;
  if (quick && response.status === 400 && /thinking/i.test(reply.error?.message ?? '')) {
    mustThink.add(access.model);
    return askGemini(request);
  }
  if (!response.ok) throw new GeminiError(failureOf(response.status, reply.error), reply.error?.message);
  const candidate = reply.candidates?.[0];
  const finish = candidate?.finishReason;
  if (reply.promptFeedback?.blockReason || !candidate) throw new GeminiError('blocked', reply.promptFeedback?.blockReason);
  if (finish !== 'STOP') throw new GeminiError(finish === 'MAX_TOKENS' ? 'failed' : 'blocked', finish);
  try {
    return JSON.parse((candidate.content?.parts ?? []).filter((part) => !part.thought).map((part) => part.text ?? '').join('')) as T;
  } catch {
    throw new GeminiError('failed', 'JSON');
  }
}
