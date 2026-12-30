import { useEffect, useRef, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { episodesOf, findShows, showId, type Episode, type Show } from '../listen/podcasts';
import type { Lecture } from '../listen/lectures';
import { isSample, loadSamples, openSample, sampleId, type Sample } from '../listen/samples';
import { parseTranscript, videoId } from '../listen/transcript';
import { fromFile, fromLink, fromYouTube, isCaptions, isMedia, listVideos, removeVideo, saveVideo, type Video } from '../listen/videos';
import { takeShared } from '../lib/shared';
import { ListenIndex } from './listen-index';
import { kindOf, narrow, SUBJECT, usePath, type Item } from '../listen/index-path';
import { Picture } from './picture';
import { VideoRoom } from './video-room';

const ACCENT = { 1: '生活對話', 2: '生活獨白', 3: '課業討論', 4: '學術演講' } as const;
const FROM = { ubc: '加拿大大學教材', oxford: '牛津大學演講　英國', mit: 'MIT 公開課　美國', yale: '耶魯公開課　美國' } as const;
type Quizzes = typeof import('../listen/quiz');
const isLink = (text: string) => /^https?:\/\/\S+$/i.test(text.trim());

export function Videos({ library }: { library: ReadyLibrary }) {
  const { db } = library;
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [open, setOpen] = useState<Video | null>(null);
  const [link, setLink] = useState('');
  const [shows, setShows] = useState<Show[] | null>(null);
  const [show, setShow] = useState<{ name: string; episodes: Episode[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');
  const [samples, setSamples] = useState<Sample[]>([]);
  const [quizzes, setQuizzes] = useState<Quizzes | null>(null);
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [path, enter] = usePath();
  const form = useRef<HTMLDialogElement>(null);
  const refresh = async () => setVideos(await listVideos(db));

  /** 存下來就直接打開；同一支影片已經有了就接著練。 */
  const add = async (video: Video, file?: Blob) => {
    try {
      const own = await db.get('videos', video.id);
      if (!own) await saveVideo(db, video, file);
      form.current?.close();
      setLink('');
      setShows(null);
      setShow(null);
      setProblem('');
      setOpen(own ?? video);
      await refresh();
    } catch (error) {
      console.error(error);
      setProblem('沒有存下來，裝置的儲存空間可能不夠。');
    }
  };
  const addFiles = async (files: readonly File[]) => {
    const media = files.find(isMedia);
    const captions = files.find((file) => !isMedia(file) && isCaptions(file));
    if (!media) return setProblem('請選音檔或影片，例如 MP3、M4A、MP4。');
    await add({ ...fromFile(media), lines: captions ? parseTranscript(await captions.text()) : [] }, media);
  };
  const look = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await work();
    } catch (error) {
      console.error(error);
      setProblem('連不到 Podcast 目錄，請檢查網路。');
    } finally {
      setBusy(false);
    }
  };
  const openShow = (id: number, name: string) => look(async () => {
    const episodes = await episodesOf(id);
    if (episodes.length) setShow({ name, episodes });
    else setProblem('這個節目沒有可以播放的集數。');
  });
  const go = async (text: string) => {
    const youtube = videoId(text);
    if (youtube && (isLink(text) || text.includes('/'))) return add(fromYouTube(youtube));
    const podcast = showId(text);
    if (podcast) return openShow(podcast, 'Podcast');
    if (isLink(text)) return /(^|\.)(youtube|spotify|netflix)\.com$/.test(new URL(text.trim()).hostname) ? setProblem('這個網址沒有單一影片或音檔。') : add(fromLink(text.trim()));
    return look(async () => {
      const found = await findShows(text.trim());
      setShows(found);
      if (!found.length) setProblem('找不到這個節目。');
    });
  };

  const start = async (sample: Sample) => {
    setProblem('');
    try {
      const before = videos?.find(({ id }) => id === sampleId(sample));
      if (before?.lines.length) return await add(before);
      const video = await openSample(sample);
      // 另一台做過的，只有成績先過來
      if (before) await saveVideo(db, { ...video, ...(before.quiz && { quiz: before.quiz }) });
      await add(video);
    } catch (error) {
      console.error(error);
      setProblem('這一段還沒存到這台裝置。連上網路後再打開。');
    }
  };
  const own = videos?.filter((video) => !isSample(video)) ?? [];
  const practised = new Map(videos?.map((video) => [video.id, video]));
  const items: Item[] = [
    ...samples.map((sample): Item => ({ kind: kindOf(sample), topic: sample.topic, done: practised.has(sampleId(sample)), sample })),
    ...lectures.map((film): Item => ({ kind: 'film', topic: film.topic, sub: film.sub, done: practised.has(film.id), film })),
  ];
  const { shown, next } = narrow(items, path);
  const listed = next ? [] : shown;
  const films = listed.flatMap(({ film }) => film ?? []);
  const heard = listed.flatMap(({ sample }) => sample ?? []);
  const home = !Object.keys(path).length;

  useEffect(() => {
    void refresh();
    import('../listen/lectures').then(({ LECTURES }) => setLectures(LECTURES), console.error);
    Promise.all([loadSamples(), import('../listen/quiz')]).then(([list, quiz]) => {
      setQuizzes(quiz);
      setSamples(list);
    }, (error: unknown) => {
      console.error(error);
      setProblem('拿不到聽力示範。連上網路後再試一次。');
    });
    const shared = takeShared();
    if (!shared) return;
    form.current?.showModal();
    setLink(shared);
    void go(shared);
  }, []);

  return (
    <div
      class="drop"
      data-over={over}
      onDragOver={(event) => { if (event.dataTransfer?.types.includes('Files')) { event.preventDefault(); setOver(true); } }}
      onDragLeave={({ currentTarget, relatedTarget }) => { if (!currentTarget.contains(relatedTarget as Node | null)) setOver(false); }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        void addFiles([...(event.dataTransfer?.files ?? [])]);
      }}
    >
      <button type="button" class="button" onClick={() => { setProblem(''); form.current?.showModal(); }}>加入素材</button>
      {problem && !form.current?.open && <p class="problem" role="alert">{problem}</p>}
      {home && own.length > 0 && <ul class="entries" aria-label="我的素材">
        {own.map((video) => (
          <li key={video.id} class="entry">
            <button type="button" class="row" onClick={() => setOpen(video)}>
              <span class="essay-name" lang="en">{video.title}</span>
              <span class="gloss">{video.lines.length ? `第 ${video.line + 1} 句，共 ${video.lines.length} 句` : '還沒有字幕'}</span>
            </button>
            <button
              type="button"
              class="quiet remove"
              aria-label={`刪除 ${video.title}`}
              onClick={async () => {
                if (!confirm(`要刪除「${video.title}」和它的字幕嗎？`)) return;
                await removeVideo(db, video.id);
                await refresh();
              }}
            >
              刪除
            </button>
          </li>
        ))}
      </ul>}
      {home && <p class="official">官方樣題：<a href="https://demo-ielts.inspera.com/player/?assessmentRunId=131012334&context=exam" target="_blank" rel="noreferrer">完整 40 題</a><a href="https://assets.ctfassets.net/unrdeg6se4ke/3FAYhbYOQElb7L6r4Rv8DR/8331f2b5f2d50b7489b4c14affb75544/IELTS_familiarisation_test_Listening_answers.pdf" target="_blank" rel="noreferrer">解答</a><a href="https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test" target="_blank" rel="noreferrer">8 種聽力題型</a><a href="https://ielts.org/cdn/Sample-tests/ielts-listening-sample-tasks-2023.pdf" target="_blank" rel="noreferrer">題目和稿子</a><a href="https://takeielts.britishcouncil.org/prepare/ielts-free-practice-mock-tests/academic/listening" target="_blank" rel="noreferrer">模擬測驗</a></p>}
      <ListenIndex items={items} path={path} onEnter={enter} />
      {heard.length > 0 && <ul class="entries examples" aria-label="聽力示範">
        {heard.map((sample) => {
          const before = practised.get(sampleId(sample));
          const quiz = quizzes?.QUIZZES.get(sample.id);
          const total = quiz && quizzes!.questionsOf(quiz).length;
          return (
            <li key={sample.id} class="entry">
              <button type="button" class="row article-row" onClick={() => void start(sample)}>
                <Picture name={sample.pic} size={44} />
                <span>
                  <span class="word" lang="en">{sample.title}</span>
                  {sample.zh && <span>{sample.zh}</span>}
                  <span class="gloss">{sample.part ? `Part ${sample.part} ${ACCENT[sample.part]}` : sample.by ? FROM[sample.by] : 'VOA　美國，慢速'}　{Math.max(1, Math.round(sample.seconds / 60))} 分鐘{total ? `　${total}\u00a0題` : ''}</span>
                  {before?.quiz?.done ? <span class="tags"><span data-done="true">答對 {quizzes!.scoreOf(quiz!, before.quiz.answers)} / {total}</span></span> : before && <span class="tags"><span data-done={before.line >= before.lines.length - 1}>{before.line >= before.lines.length - 1 ? '練完了' : `練到第 ${before.line + 1} 句，共 ${before.lines.length} 句`}</span></span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>}
      {films.length > 0 && <ul class="entries examples" aria-label="大學影片">
        {films.map((film) => (
          <li key={film.id} class="entry">
            <button type="button" class="row article-row" onClick={() => void add(practised.get(film.id) ?? fromYouTube(film.id, film.title))}>
              <Picture name={SUBJECT[film.topic]} size={44} />
              <span>
                <span class="word" lang="en">{film.title}</span>
                <span>{film.zh}</span>
                <span class="gloss">{film.school}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>}
      {heard.length > 0 && <p class="gloss">題目由 AI 撰寫。Part 1 到 4 的稿子也是，語音由電腦合成。大學教材取自 <a href="https://education.ok.ubc.ca/research-partnerships/english-as-an-additional-language/eal-oer/" target="_blank" rel="noreferrer">UBC Okanagan</a>（<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>，剪接並加上題目）。牛津大學演講取自 <a href="https://podcasts.ox.ac.uk/creative-commons-episodes" target="_blank" rel="noreferrer">Oxford Podcasts</a>（<a href="https://creativecommons.org/licenses/by-nc-sa/2.0/uk/" target="_blank" rel="noreferrer">CC BY-NC-SA 2.0 UK</a>，剪接並加上題目）。MIT 公開課取自 <a href="https://ocw.mit.edu/" target="_blank" rel="noreferrer">MIT OpenCourseWare</a>（<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>，剪接並加上題目）。耶魯公開課取自 <a href="https://oyc.yale.edu/" target="_blank" rel="noreferrer">Open Yale Courses</a>（<a href="https://creativecommons.org/licenses/by-nc-sa/3.0/us/" target="_blank" rel="noreferrer">CC BY-NC-SA 3.0 US</a>，剪接並加上題目）。其他取自 <a href="https://learningenglish.voanews.com/" target="_blank" rel="noreferrer">VOA Learning English</a>（公有領域）。</p>}

      <dialog ref={form} class="quick source" aria-label="加入素材">
        <form class="quick-body" onSubmit={(event) => { event.preventDefault(); setShow(null); if (link.trim()) void go(link); }}>
          <input type="text" aria-label="貼網址，或搜尋 Podcast" placeholder="貼網址，或搜尋 Podcast" autocomplete="off" enterkeyhint="go" value={link} onInput={({ currentTarget }) => { setLink(currentTarget.value); setProblem(''); }} />
          {problem && <p class="problem" role="alert">{problem}</p>}
          {busy ? <p class="lead" role="status">找尋中</p> : show ? (
            <>
              <button type="button" class="quiet" onClick={() => setShow(null)}>{shows ? '返回' : '清除'}</button>
              <ul class="results" aria-label={show.name}>
                {show.episodes.map((episode) => (
                  <li key={episode.id}><button type="button" onClick={() => void add(fromLink(episode.link, episode.name))}><span lang="en">{episode.name}</span><small>{episode.date.toLocaleDateString('zh-TW')}{episode.minutes > 0 && `，${episode.minutes} 分鐘`}</small></button></li>
                ))}
              </ul>
            </>
          ) : shows?.length ? (
            <ul class="results" aria-label="節目">
              {shows.map((one) => (
                <li key={one.id}><button type="button" onClick={() => void openShow(one.id, one.name)}>{one.art && <img src={one.art} alt="" width={48} height={48} />}<span lang="en">{one.name}</span><small lang="en">{one.by}</small></button></li>
              ))}
            </ul>
          ) : (
            <label class="pick-file">
              <b>選檔案</b>
              <small>音檔、影片都可以，字幕檔能一起選</small>
              <input type="file" class="hidden" multiple accept="audio/*,video/*,.mkv,.srt,.vtt,.lrc,.ass,.ssa" onChange={({ currentTarget }) => { const files = [...(currentTarget.files ?? [])]; currentTarget.value = ''; if (files.length) void addFiles(files); }} />
            </label>
          )}
          <div class="source-end">
            <button type="button" class="quiet" onClick={() => form.current?.close()}>取消</button>
            <button type="submit" disabled={!link.trim() || busy}>{isLink(link) || videoId(link) ? '加入' : '搜尋'}</button>
          </div>
        </form>
      </dialog>
      {open && (
        <VideoRoom
          key={open.id}
          library={library}
          video={open}
          script={lectures.find(({ id }) => id === open.id)?.script}
          quiz={isSample(open) ? quizzes?.QUIZZES.get(open.id.replace('sample-', '')) : undefined}
          part={samples.find(({ id }) => `sample-${id}` === open.id)?.part}
          onClose={() => {
            setOpen(null);
            void refresh();
          }}
        />
      )}
    </div>
  );
}
