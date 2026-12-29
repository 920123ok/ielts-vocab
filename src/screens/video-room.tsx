import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Db } from '../db/db';
import { embedUrl, Player } from '../listen/player';
import { compare, lineAt, toArticle } from '../listen/transcript';
import { saveVideo, type Video } from '../listen/videos';
import { addText } from '../read/shelf';
import { useStudyTime } from '../study/use-study-time';

const RATES = [1, 0.75, 0.5, 1.25];
const clock = (time: number) => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;

export function VideoRoom({ db, video: opened, onClose }: { db: Db; video: Video; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const player = useRef<Player | null>(null);
  const [index, setIndex] = useState(opened.line);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<'watch' | 'dictate'>('watch');
  const [loop, setLoop] = useState(false);
  const [rate, setRate] = useState(1);
  const [heard, setHeard] = useState('');
  const [checked, setChecked] = useState(false);
  const [message, setMessage] = useState('');
  const latest = useRef(opened);
  // 播放器的回報從外面進來，要看得到最新的狀態
  const single = useRef(false);
  single.current = mode === 'dictate' || loop;
  useStudyTime(db, 'practice');
  const { lines } = opened;
  const line = lines[index]!;

  const save = (more: Partial<Video>) => {
    latest.current = { ...latest.current, ...more };
    saveVideo(db, latest.current).catch(console.error);
  };

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
    const own = new Player(frame.current!, {
      onTime: (time) => {
        // 只練一句時，停在那一句
        if (!single.current) setIndex(Math.max(0, lineAt(lines, time)));
      },
      onPlaying: setPlaying,
      onTitle: (title) => title !== latest.current.title && save({ title }),
      onError: (code) => setMessage(code === 101 || code === 150 ? '這支影片的作者不開放在其他網站播放，請換一支。' : 'YouTube 播不出這支影片。可能已經下架，或網址不對。'),
    });
    player.current = own;
    frame.current!.src = embedUrl(opened.id);
    return () => own.destroy();
  }, []);
  useEffect(() => {
    save({ line: index });
    dialog.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index, mode]);

  const play = (at: number, one = single.current, repeat = loop && mode === 'watch') => {
    const target = lines[at]!;
    setIndex(at);
    player.current?.play(target.at, one ? target.end : null, repeat);
  };
  const go = (at: number) => {
    setHeard('');
    setChecked(false);
    play(at);
  };
  const result = checked ? compare(heard, line.text) : [];

  return (
    <dialog ref={dialog} tabindex={-1} class="video" aria-label="聽力" onClose={onClose}>
      <header>
        <fieldset class="segmented" aria-label="練法">
          {([['watch', '看字幕'], ['dictate', '聽寫']] as const).map(([id, name]) => (
            <label key={id}>
              <input
                type="radio" name="listen-mode" class="hidden" checked={mode === id}
                onChange={() => {
                  player.current?.pause();
                  setMode(id);
                  setHeard('');
                  setChecked(false);
                }}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <iframe ref={frame} title="YouTube 影片" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowFullScreen />
      <div class="lines">
        {message && <p class="problem" role="alert">{message}</p>}
        {mode === 'watch' ? (
          <>
            <ol>
              {lines.map((one, at) => (
                <li key={at}>
                  <button type="button" aria-current={at === index} onClick={() => play(at)}><span>{clock(one.at)}</span><span lang="en">{one.text}</span></button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              class="quiet"
              onClick={() => void addText(db, toArticle(latest.current.title, lines), new Date()).then(() => setMessage('字幕已放進「我的書」，可以點單字查意思、加進單字卡。'), () => setMessage('沒有存下來，裝置的儲存空間可能不夠。'))}
            >
              把字幕放進「我的書」
            </button>
          </>
        ) : (
          <form
            class="dictate"
            onSubmit={(event) => {
              event.preventDefault();
              if (checked) go(Math.min(lines.length - 1, index + 1));
              else setChecked(true);
            }}
          >
            <p class="gloss">第 {index + 1} 句，共 {lines.length} 句，{line.text.split(' ').length} 個字</p>
            {checked ? (
              <>
                <p class="right-line" lang="en" role="status">{result.map(({ text, right }, at) => <>{right ? text : <mark key={at}>{text}</mark>} </>)}</p>
                <p class="gloss">聽對 {result.filter(({ right }) => right).length} / {result.length} 個字{heard.trim() && <>，你寫的是：<span lang="en">{heard}</span></>}</p>
                <button type="submit" disabled={index === lines.length - 1}>下一句</button>
              </>
            ) : (
              <>
                <textarea
                  lang="en" rows={3} aria-label="寫下聽到的句子" placeholder="按「重聽」，把聽到的寫下來" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck={false} value={heard}
                  onInput={(event) => setHeard(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.isComposing) return;
                    event.preventDefault();
                    setChecked(true);
                  }}
                />
                <button type="submit">{heard.trim() ? '對答案' : '看答案'}</button>
              </>
            )}
          </form>
        )}
      </div>
      <footer>
        <button type="button" aria-label="上一句" disabled={index === 0} onClick={() => go(index - 1)}>‹</button>
        <button type="button" onClick={() => (playing && mode === 'watch' ? player.current?.pause() : play(index))}>{playing && mode === 'watch' ? '暫停' : mode === 'watch' ? '播放' : '重聽'}</button>
        <button type="button" aria-label="下一句" disabled={index === lines.length - 1} onClick={() => go(index + 1)}>›</button>
        <button
          type="button"
          aria-label={`速度 ${rate} 倍`}
          onClick={() => {
            const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
            setRate(next);
            player.current?.rate(next);
          }}
        >
          {rate}×
        </button>
        {mode === 'watch' && (
          <button
            type="button"
            aria-pressed={loop}
            onClick={() => {
              setLoop(!loop);
              play(index, !loop, !loop);
            }}
          >
            重複
          </button>
        )}
      </footer>
    </dialog>
  );
}
