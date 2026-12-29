import { useEffect, useRef, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { parseTranscript, videoId } from '../listen/transcript';
import { listVideos, removeVideo, saveVideo, type Video } from '../listen/videos';
import { VideoRoom } from './video-room';

export function Videos({ library: { db } }: { library: ReadyLibrary }) {
  const [videos, setVideos] = useState<Video[]>([]);
  const [open, setOpen] = useState<Video | null>(null);
  const [link, setLink] = useState('');
  const [captions, setCaptions] = useState('');
  const [problem, setProblem] = useState('');
  const form = useRef<HTMLDialogElement>(null);
  const refresh = async () => setVideos(await listVideos(db));
  useEffect(() => void refresh(), []);

  const add = async () => {
    const id = videoId(link);
    if (!id) return setProblem('這不是 YouTube 影片的網址。');
    const lines = parseTranscript(captions);
    if (lines.length === 0) return setProblem('字幕裡找不到時間。複製時要連 0:05 這種時間一起複製。');
    const video: Video = { id, title: 'YouTube 影片', lines, addedAt: new Date(), line: 0 };
    try {
      await saveVideo(db, video);
    } catch (error) {
      console.error(error);
      return setProblem('沒有存下來，裝置的儲存空間可能不夠。');
    }
    form.current?.close();
    setLink('');
    setCaptions('');
    setProblem('');
    await refresh();
    setOpen(video);
  };

  return (
    <>
      <p class="lead">貼上 YouTube 影片和字幕，點哪一句就重聽哪一句，也可以聽寫。</p>
      <button type="button" class="button" onClick={() => form.current?.showModal()}>加入影片</button>
      <ul class="entries">
        {videos.map((video) => (
          <li key={video.id} class="entry">
            <button type="button" class="row" onClick={() => setOpen(video)}>
              <span class="essay-name" lang="en">{video.title}</span>
              <span class="gloss">第 {video.line + 1} 句，共 {video.lines.length} 句</span>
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
      </ul>
      <p class="gloss">影片由 YouTube 官方播放器播放，要連網路。字幕只存在這台裝置，會包含在備份檔裡。</p>

      <dialog ref={form} class="quick" aria-label="加入影片">
        <form
          class="quick-body paste"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <label for="video-link">影片網址</label>
          <input id="video-link" type="text" inputmode="url" autocomplete="off" value={link} onInput={(event) => setLink(event.currentTarget.value)} />
          <label for="captions">字幕</label>
          <p class="gloss">在電腦上打開影片，展開下面的說明，按「顯示轉錄稿」，把時間和文字一起選取、複製，貼到這裡。也可以選 SRT 或 VTT 檔。</p>
          <textarea id="captions" lang="en" rows={8} placeholder={'0:00\nThe sea was calm\n0:03\nthat morning.'} value={captions} onInput={(event) => setCaptions(event.currentTarget.value)} />
          <label class="button plain">
            選字幕檔
            <input
              type="file"
              class="hidden"
              accept=".srt,.vtt,.txt,text/vtt,text/plain"
              onChange={async (event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                if (file) setCaptions(await file.text());
                input.value = '';
              }}
            />
          </label>
          {problem && <p class="problem" role="alert">{problem}</p>}
          <div>
            <button type="button" class="quiet" onClick={() => form.current?.close()}>取消</button>
            <button type="submit" disabled={!link.trim() || !captions.trim()}>開始聽</button>
          </div>
        </form>
      </dialog>
      {open && (
        <VideoRoom
          key={open.id}
          db={db}
          video={open}
          onClose={() => {
            setOpen(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}
