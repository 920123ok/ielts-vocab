import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { embedUrl, MediaPlayer, Player, type Playback, type PlayerEvents } from '../listen/player';
import { lineAt, toArticle, type Line } from '../listen/transcript';
import type { Group } from '../listen/quiz';
import { UNNAMED, mediaFile, saveVideo, type Video } from '../listen/videos';
import { useAboveKeyboard } from '../lib/above-keyboard';
import { useKeys } from '../lib/keys';
import { resolveSwipe } from '../lib/swipe';
import { addText } from '../read/shelf';
import { useStudyTime } from '../study/use-study-time';
import { Dictation } from './dictation';
import { Icon } from './dock-icon';
import { GetLines } from './get-lines';
import { Quiz } from './quiz';
import { Shadowing } from './shadowing';
import { WordPeek } from './word-peek';

const MODES = [['quiz', '作答'], ['watch', '聽'], ['dictate', '聽寫'], ['shadow', '跟讀']] as const;
type Mode = (typeof MODES)[number][0];
const RATES = [1, 0.75, 0.5, 1.25];
const clock = (time: number) => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;

/** 電腦：左邊影片，右邊逐字稿，全程用鍵盤。手機：像歌詞一樣只放大這一句，拇指操作，左右滑換句。 */
export function VideoRoom({ library, video: opened, quiz, part, script, onClose }: { library: ReadyLibrary; video: Video; quiz?: readonly Group[] | undefined; part?: number | undefined; script?: string | undefined; onClose: () => void }) {
  const { db } = library;
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const media = useRef<HTMLVideoElement>(null);
  const player = useRef<Playback | null>(null);
  const [video, setVideo] = useState(opened);
  const [index, setIndex] = useState(opened.line);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<Mode>(quiz && !opened.quiz?.done && opened.line === 0 ? 'quiz' : 'watch');
  const [loop, setLoop] = useState(false);
  const [rate, setRate] = useState(1);
  /** 字幕先蓋著，聽完再看。 */
  const [veiled, setVeiled] = useState(false);
  const [lifted, setLifted] = useState(-1);
  /** 手機上打開整份逐字稿；電腦一直都在。 */
  const [listOpen, setListOpen] = useState(false);
  /** 聽寫過的句子，逐字稿才顯示。 */
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const [peek, setPeek] = useState<{ word: string; sentence: string } | null>(null);
  const [message, setMessage] = useState('');
  /** 檔案不在這台裝置上，例如從另一台還原的備份。 */
  const [lost, setLost] = useState(false);
  const started = useRef(false);
  const touch = useRef<{ x: number; y: number; at: number } | null>(null);
  const latest = useRef(opened);
  // 播放器的回報從外面進來，要看得到最新的狀態
  const single = useRef(false);
  /** 從頭播到尾，不停在每一句。 */
  const flowing = mode === 'quiz' || (mode === 'watch' && !loop);
  single.current = !flowing;
  useStudyTime(db, 'practice');
  useAboveKeyboard(dialog);
  const { lines } = video;
  const line: Line | undefined = lines[index];
  const reading = useRef(lines);
  reading.current = lines;
  const last = index >= lines.length - 1;

  const save = (more: Partial<Video>, complete = false) => {
    latest.current = { ...latest.current, ...more };
    if (complete) delete latest.current.heardTo;
    setVideo(latest.current);
    saveVideo(db, latest.current).catch(console.error);
  };

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
  }, []);
  useLayoutEffect(() => {
    const { from } = latest.current;
    const events: PlayerEvents = {
      onTime: (time) => {
        // 只練一句時，停在那一句
        if (!single.current) setIndex(Math.max(0, lineAt(reading.current, time)));
      },
      onPlaying: setPlaying,
      onTitle: (title) => latest.current.title === UNNAMED && save({ title }),
      onError: (code) => setMessage(from ? '這個檔案播不出來，換 MP3 或 MP4 試試。' : code === 101 || code === 150 ? '這支影片的作者不開放在其他網站播放，請換一支。' : 'YouTube 播不出這支影片。可能已經下架，或網址不對。'),
    };
    const own = from ? new MediaPlayer(media.current!, events) : new Player(frame.current!, events);
    player.current = own;
    let url = '';
    let gone = false;
    if (!from) frame.current!.src = embedUrl(opened.id);
    else if (from !== 'file') media.current!.src = from;
    else void mediaFile(db, opened.id).then((file) => {
      if (gone) return;
      if (!file) return setLost(true);
      setLost(false);
      media.current!.src = url = URL.createObjectURL(file);
    });
    return () => {
      gone = true;
      own.destroy();
      if (url) URL.revokeObjectURL(url);
    };
  }, [video.from]);
  useEffect(() => save({ line: index }), [index]);
  useEffect(() => dialog.current?.querySelector('.transcript [aria-current="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), [index, mode, listOpen]);

  const play = (at: number, one = single.current, repeat = loop && mode === 'watch') => {
    const target = lines[at];
    if (!target) return;
    started.current = true;
    setIndex(at);
    player.current?.play(target.at, one ? target.end : null, repeat);
  };
  const step = (by: 1 | -1) => {
    if (lines[index + by]) play(index + by);
  };
  const toggle = () => {
    if (playing) player.current?.pause();
    else if (started.current && flowing) player.current?.resume();
    else play(index);
  };
  const toggleLoop = () => {
    setLoop(!loop);
    play(index, !loop, !loop);
  };
  const change = (next: Mode) => {
    player.current?.pause();
    setMode(next);
    setPeek(null);
    setListOpen(false);
  };

  useKeys((event) => {
    const key = event.key.toLowerCase();
    // 焦點留在點過的句子上時，空白鍵還是播放和暫停
    if (key === ' ') toggle();
    else if (key === 'arrowleft') step(-1);
    else if (key === 'arrowright') step(1);
    else if (key === 'r') play(index);
    else if (key === 'l' && mode === 'watch') toggleLoop();
    else if (key === 'h' && (mode === 'watch' || mode === 'shadow')) setVeiled(!veiled);
    else return;
    event.preventDefault();
  });

  const hidden = veiled && lifted !== index;
  const now = line && (
    <p class="now" lang="en" data-veiled={hidden} onClick={() => hidden && setLifted(index)}>
      {line.text.split(' ').map((text, at) => {
        const word = text.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
        return [word && !hidden ? <button key={at} type="button" onClick={() => { player.current?.pause(); setPeek({ word: word.toLowerCase(), sentence: line.text }); }}>{text}</button> : <span key={at}>{text}</span>, ' '];
      })}
    </p>
  );
  const listed = (at: number) => mode !== 'dictate' || done.has(at);

  return (
    <dialog ref={dialog} tabindex={-1} class="video" data-empty={!line} aria-label="聽力" data-list={listOpen} data-mode={mode} onClose={onClose}>
      <header>
        {line && <fieldset class="segmented" aria-label="練法">
          {MODES.filter(([id]) => id !== 'quiz' || quiz).map(([id, name]) => <label key={id}><input type="radio" name="listen-mode" class="hidden" checked={mode === id} onChange={() => change(id)} />{name}</label>)}
        </fieldset>}
        <p class="title" lang="en">{video.title}</p>
        {line && mode !== 'quiz' && <span class="count">{index + 1} / {lines.length}</span>}
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      {video.from ? (
        <video ref={media} controls playsinline preload="metadata" aria-label={video.title} data-sound={video.sound} />
      ) : (
        <iframe ref={frame} title="YouTube 影片" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowFullScreen />
      )}
      <progress aria-label="練到哪裡" value={line ? index + 1 : 0} max={Math.max(1, lines.length)} />
      <div
        class="stage-line"
        onTouchStart={({ touches: [first] }) => void (touch.current = first ? { x: first.clientX, y: first.clientY, at: Date.now() } : null)}
        onTouchEnd={({ changedTouches: [end], currentTarget }) => {
          const from = touch.current;
          if (mode === 'quiz' || !from || !end || Math.abs(end.clientY - from.y) > Math.abs(end.clientX - from.x)) return;
          const swipe = resolveSwipe(end.clientX - from.x, Date.now() - from.at, currentTarget.clientWidth);
          if (swipe !== 'stay') step(swipe === 'next' ? 1 : -1);
        }}
      >
        {message && <p class="problem" role="alert">{message}</p>}
        {(!line || video.heardTo !== undefined || lost) && <GetLines key={video.from} db={db} video={video} lost={lost} script={script} onFile={async (file) => {
          const next: Video = { ...latest.current, from: 'file' };
          await saveVideo(db, next, file);
          setMessage('');
          latest.current = next;
          setVideo(next);
        }} onLines={(lines, heardTo) => save({ lines, ...(heardTo === undefined ? {} : { heardTo }) }, heardTo === undefined)} />}
        {!line ? null : mode === 'quiz' ? (
          <Quiz part={part} groups={quiz!} lines={lines} saved={video.quiz} onSave={(next) => save({ quiz: { ...next, at: Date.now() } })} onHear={(at) => play(at, true)} />
        ) : mode === 'dictate' ? (
          <Dictation key={index} text={line.text} last={last} onReplay={() => play(index)} onDone={() => setDone(new Set([...done, index]))} onNext={() => step(1)} />
        ) : mode === 'shadow' ? (
          <Shadowing key={index} seconds={line.end === null ? null : line.end - line.at} onOriginal={() => play(index)} onQuiet={() => player.current?.pause()}>{now}</Shadowing>
        ) : (
          <div class="lyrics">
            <p lang="en" aria-hidden="true" data-veiled={veiled}>{lines[index - 1]?.text}</p>
            {now}
            <p lang="en" aria-hidden="true" data-veiled={veiled}>{lines[index + 1]?.text}</p>
          </div>
        )}
      </div>
      {line && mode !== 'quiz' && <section class="transcript" aria-label="逐字稿">
        <ol>
          {lines.map((one, at) => (
            <li key={at}>
              <button type="button" aria-current={at === index} aria-label={listed(at) ? undefined : `第 ${at + 1} 句`} onClick={() => play(at)}>
                <span>{clock(one.at)}</span>
                {listed(at) ? <span lang="en" data-veiled={veiled && at !== lifted}>{one.text}</span> : <span class="masked" aria-hidden="true" style={{ width: `${Math.min(92, one.text.length * 1.6)}%` }} />}
              </button>
            </li>
          ))}
        </ol>
        {mode !== 'dictate' && (
          <button
            type="button"
            class="quiet"
            onClick={() => void addText(db, toArticle(video.title, lines), new Date()).then(() => setMessage('已放進「我的書」。'), () => setMessage('沒有存下來，裝置的儲存空間可能不夠。'))}
          >
            放進「我的書」
          </button>
        )}
      </section>}
      {line && <footer class="dock">
        {mode === 'watch' ? (
          <button type="button" aria-label="重複" aria-pressed={loop} onClick={toggleLoop}><Icon name="loop" /><kbd aria-hidden="true">L</kbd></button>
        ) : mode === 'quiz' ? null : (
          <button type="button" class="phone-only" aria-label="逐字稿" aria-pressed={listOpen} onClick={() => setListOpen(!listOpen)}><Icon name="list" /></button>
        )}
        <button type="button" aria-label="上一句" disabled={index === 0} onClick={() => step(-1)}><Icon name="previous" /><kbd aria-hidden="true">←</kbd></button>
        <button type="button" class="go" aria-label={playing ? '暫停' : mode === 'watch' || mode === 'quiz' ? '播放' : '重聽'} onClick={toggle}><Icon name={playing ? 'pause' : mode === 'watch' || mode === 'quiz' ? 'play' : 'again'} /></button>
        <button type="button" aria-label="下一句" disabled={last} onClick={() => step(1)}><Icon name="next" /><kbd aria-hidden="true">→</kbd></button>
        <button
          type="button"
          class="rate"
          aria-label={`速度 ${rate} 倍`}
          onClick={() => {
            const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
            setRate(next);
            player.current?.rate(next);
          }}
        >
          {rate}×
        </button>
        {(mode === 'watch' || mode === 'shadow') && <button type="button" class="corner" aria-label="蓋住字幕" aria-pressed={veiled} onClick={() => { setVeiled(!veiled); setLifted(-1); }}><Icon name="eye" /><kbd aria-hidden="true">H</kbd></button>}
        {mode === 'watch' && <button type="button" class="corner phone-only" aria-label="逐字稿" aria-pressed={listOpen} onClick={() => setListOpen(!listOpen)}><Icon name="list" /></button>}
      </footer>}
      {peek && <WordPeek key={peek.word} library={library} title={video.title} {...peek} onClose={() => setPeek(null)} />}
    </dialog>
  );
}
