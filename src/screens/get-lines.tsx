import { useEffect, useRef, useState } from 'preact/hooks';
import { hearYouTube, transcribe } from '../listen/transcribe';
import { parseTranscript, type Line } from '../listen/transcript';
import { mediaFile, type Video } from '../listen/videos';
import type { Db } from '../db/db';
import { geminiKey, getPrefs } from '../lib/prefs';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';

/** 下載不到音檔。 */
class Unreachable extends Error {}

const read = async (db: Db, { id, from }: Video, signal: AbortSignal): Promise<Blob> => {
  if (from === 'file') {
    const file = await mediaFile(db, id);
    if (!file) throw new Unreachable();
    return file;
  }
  try {
    const response = await fetch(from!, { signal, referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error(String(response.status));
    return await response.blob();
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Unreachable();
  }
};

interface Props {
  db: Db;
  video: Video;
  /** 檔案不在這台裝置上。 */
  lost: boolean;
  /** 學校放文字稿的網頁。 */
  script?: string | undefined;
  onLines: (lines: Line[], heardTo?: number) => void;
  onFile: (file: File) => Promise<void>;
}

/** 還沒有字幕：自動聽寫，或自己給一份。邊聽寫邊能練。 */
export function GetLines({ db, video, lost, script, onLines, onFile }: Props) {
  const key = geminiKey.use();
  const job = useRef<AbortController | null>(null);
  /** null 是沒在做；part 是做到幾成，還不知道就是 null。 */
  const [busy, setBusy] = useState<{ what: string; part: number | null } | null>(null);
  const [problem, setProblem] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const youtube = video.from === undefined;
  const some = video.lines.length > 0;
  useEffect(() => () => job.current?.abort(), []);

  const hear = async (cloud: boolean) => {
    const access = cloud ? { key: key!, model: getPrefs().model } : null;
    const own = new AbortController();
    job.current = own;
    setProblem('');
    setBusy({ what: '準備中', part: null });
    // 手機螢幕一關，聽寫就會停下來；不給鎖也能做
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    try {
      if (youtube) {
        setBusy({ what: '聽寫中', part: null });
        const lines = await hearYouTube(video.id, access!, own.signal);
        if (own.signal.aborted) return;
        if (!lines.length) throw new GeminiError('failed');
        onLines(lines);
      } else {
        let found = some;
        const file = await read(db, video, own.signal);
        await transcribe({
          file, from: video.heardTo ?? 0, before: video.lines, access, signal: own.signal,
          onLoad: (part) => setBusy(part < 1 ? { what: '下載聽寫工具', part } : { what: '聽寫中', part: null }),
          onLines: (lines, heardTo, part) => {
            found ||= lines.length > 0;
            setBusy({ what: '聽寫中', part });
            if (lines.length) onLines(lines, heardTo);
          },
        });
        if (!found) setProblem('沒有聽到人說話。');
      }
    } catch (error) {
      if (own.signal.aborted) return;
      if (error instanceof Unreachable) return setBlocked(true);
      if (!(error instanceof GeminiError)) console.error(error);
      setProblem(error instanceof GeminiError ? GEMINI_MESSAGE[error.reason]
        : navigator.onLine ? '沒有聽寫成功。檔案可能太長或格式不支援，可以改用 Gemini。' : '第一次要連網路下載聽寫工具。');
    } finally {
      void lock?.release();
      if (job.current === own) {
        job.current = null;
        setBusy(null);
      }
    }
  };
  const give = (input: string) => {
    const lines = parseTranscript(input);
    if (lines.length) onLines(lines);
    else setProblem('字幕裡找不到時間，例如 0:05。');
  };

  if (busy) {
    return (
      <div class="get-lines" data-some={some}>
        <p role="status">{busy.what}{busy.part !== null && ` ${Math.round(busy.part * 100)}%`}</p>
        <progress aria-label={busy.what} {...(busy.part !== null && { value: busy.part })} max={1} />
        <button type="button" class="quiet" onClick={() => job.current?.abort()}>{some ? '暫停' : '取消'}</button>
      </div>
    );
  }
  if (lost || blocked) {
    return (
      <div class="get-lines">
        <p>{lost ? '這台裝置上沒有這個檔案。' : '這個網站的音檔要先下載。'}</p>
        {problem && <p class="problem" role="alert">{problem}</p>}
        <div class="ways">
          {!lost && <a class="button" href={video.from} target="_blank" rel="noreferrer" download>下載</a>}
          <label class="button second">
            選檔案
            <input type="file" class="hidden" accept="audio/*,video/*,.mkv" onChange={({ currentTarget }) => { const file = currentTarget.files?.[0]; currentTarget.value = ''; if (file) onFile(file).catch(() => setProblem('沒有存下來，裝置的儲存空間可能不夠。')); }} />
          </label>
        </div>
      </div>
    );
  }
  return (
    <div class="get-lines" data-some={some}>
      {!some && <p class="word">還沒有字幕</p>}
      {problem && <p class="problem" role="alert">{problem}</p>}
      <div class="ways">
        {script && !some && <a class="button" href={script} target="_blank" rel="noreferrer">官方文字稿</a>}
        {!youtube && <button type="button" onClick={() => void hear(false)}>{some ? '繼續聽寫' : '自動聽寫'}<small>免費，在這台裝置上做</small></button>}
        <button type="button" disabled={!key} class={youtube && !script ? '' : 'second'} onClick={() => void hear(true)}>{some ? '用 Gemini 繼續' : '用 Gemini 聽寫'}<small>{!key ? '先到設定貼金鑰' : youtube ? '影片網址會傳給 Google' : '聲音會傳給 Google'}</small></button>
      </div>
      {!some && (
        <div class="ways">
          <label class="button second">
            選字幕檔
            <input type="file" class="hidden" accept=".srt,.vtt,.lrc,.ass,.ssa,.txt,text/vtt,text/plain" onChange={async ({ currentTarget }) => { const file = currentTarget.files?.[0]; currentTarget.value = ''; if (file) give(await file.text()); }} />
          </label>
          <button type="button" class="second" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>貼上字幕</button>
        </div>
      )}
      {pasting && !some && (
        <form class="paste" onSubmit={(event) => { event.preventDefault(); give(text); }}>
          {youtube && <p class="gloss">在電腦打開影片，展開說明，按「顯示轉錄稿」，連時間一起複製。</p>}
          <textarea lang="en" rows={6} aria-label="字幕" placeholder={'0:00\nThe sea was calm\n0:03\nthat morning.'} value={text} onInput={({ currentTarget }) => setText(currentTarget.value)} />
          <div><button type="submit" disabled={!text.trim()}>完成</button></div>
        </form>
      )}
    </div>
  );
}
