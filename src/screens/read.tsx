import { useEffect, useRef, useState } from 'preact/hooks';
import { useLibrary, type ReadyLibrary } from '../db/library';
import { sourceSearch } from '../lib/outside';
import { setPrefs, usePrefs } from '../lib/prefs';
import type { Book } from '../read/epub';
import { fromText, isPicture, READABLE, readFile, readPictures } from '../read/open-file';
import { addText, isArticle, listTagged, removeText, setTopic, type TextInfo } from '../read/shelf';
import { TOPICS } from '../types';
import { Essays } from './essays';
import { importProblem } from './import-problem';
import { ArticleLibrary } from './library';
import { Papers } from './papers';
import { Reader } from './reader';
import { Videos } from './videos';

function Shelf({ library, closed, onOpen }: { library: ReadyLibrary; closed: number; onOpen: (text: TextInfo) => void }) {
  const { db } = library;
  const [texts, setTexts] = useState<TextInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [page, setPage] = useState('');
  const [pasted, setPasted] = useState('');
  const paste = useRef<HTMLDialogElement>(null);

  const refresh = async () => {
    const list = (await listTagged(db)).filter((text) => !isArticle(text));
    setTexts(list);
    return list;
  };
  useEffect(() => void refresh(), [closed]);

  const add = async (load: () => Promise<Book> | Book) => {
    setBusy(true);
    setProblem('');
    try {
      const id = await addText(db, await load(), new Date());
      const added = (await refresh()).find((text) => text.id === id);
      if (added) onOpen(added);
      return true;
    } catch (error) {
      setProblem(importProblem(error));
      return false;
    } finally {
      setBusy(false);
      setPage('');
    }
  };
  const progress = (done: number, total: number) => setPage(total > 1 ? `認字中，第 ${done} 頁，共 ${total} 頁` : '認字中');
  /** 照片認出來的字先給人看過、改過，再開始讀。 */
  const look = async (files: readonly File[]) => {
    setBusy(true);
    setProblem('');
    try {
      setPasted(await readPictures(files, progress));
      paste.current?.showModal();
    } catch (error) {
      setProblem(importProblem(error));
    } finally {
      setBusy(false);
      setPage('');
    }
  };

  return (
    <>
      <div class="import">
        <label class="button" data-busy={busy}>
          {busy ? page || '匯入中' : '匯入檔案或照片'}
          <input
            type="file"
            class="hidden"
            multiple
            accept={READABLE}
            disabled={busy}
            onChange={(event) => {
              const input = event.currentTarget;
              const files = [...(input.files ?? [])];
              const [file] = files;
              if (file) void (files.every(isPicture) ? look(files) : add(() => readFile(file, progress))).finally(() => (input.value = ''));
            }}
          />
        </label>
        <button type="button" class="second" onClick={() => paste.current?.showModal()}>貼上文章</button>
      </div>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <ul class="entries">
        {texts.map((text) => (
          <li key={text.id} class="entry">
            <button type="button" class="row" onClick={() => onOpen(text)}>
              <span class="word" lang="en">{text.title}</span>
              <span class="gloss">
                {text.author}
                {text.chapterTitles.length > 1 && `　讀到第 ${text.place.chapter + 1} 節，共 ${text.chapterTitles.length} 節`}
              </span>
            </button>
            {!text.author && <a class="source" href={sourceSearch(text.title)} target="_blank" rel="noreferrer" aria-label={`查 ${text.title} 的出處`}>出處</a>}
            <select class="topic" aria-label={`${text.title} 的主題`} data-empty={!text.topic} value={text.topic} onChange={(event) => void setTopic(db, text, event.currentTarget.value).then(refresh)}>
              <option value="">主題</option>
              {TOPICS.map((topic) => <option key={topic}>{topic}</option>)}
            </select>
            <button
              type="button"
              class="quiet remove"
              aria-label={`刪除 ${text.title}`}
              onClick={async () => {
                if (!confirm(`要刪除「${text.title}」和它的註解嗎？已加入的單字卡會保留。`)) return;
                await removeText(db, text.id);
                await refresh();
              }}
            >
              刪除
            </button>
          </li>
        ))}
      </ul>
      <p class="gloss">EPUB、PDF、Word、簡報、網頁檔、照片都能讀，只存在這台裝置。</p>

      <dialog ref={paste} class="quick" aria-label="貼上文章">
        <form
          class="quick-body paste"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!(await add(() => fromText(pasted)))) return;
            setPasted('');
            paste.current?.close();
          }}
        >
          <label for="pasted">第一行放標題，段落之間空一行</label>
          <textarea id="pasted" lang="en" rows={12} value={pasted} onInput={(event) => setPasted(event.currentTarget.value)} />
          <div>
            <button type="button" class="quiet" onClick={() => paste.current?.close()}>取消</button>
            <button type="submit" disabled={!pasted.trim() || busy}>開始讀</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function Shelves({ library }: { library: ReadyLibrary }) {
  const { shelf } = usePrefs();
  const [open, setOpen] = useState<TextInfo | null>(null);
  const [closed, setClosed] = useState(0);
  return (
    <>
      <fieldset class="segmented" aria-label="書架">
        {([['library', '文章庫'], ['mine', '我的書'], ['papers', '題本'], ['essays', '寫作'], ['videos', '聽力']] as const).map(([id, name]) => (
          <label key={id}>
            <input type="radio" name="shelf" class="hidden" checked={shelf === id} onChange={() => setPrefs({ shelf: id })} />
            {name}
          </label>
        ))}
      </fieldset>
      {shelf === 'videos' ? <Videos library={library} /> : shelf === 'essays' ? <Essays library={library} /> : shelf === 'papers' ? <Papers library={library} /> : shelf === 'library' ? <ArticleLibrary library={library} closed={closed} onOpen={setOpen} /> : <Shelf library={library} closed={closed} onOpen={setOpen} />}
      {open && (
        <Reader
          key={open.id}
          library={library}
          text={open}
          onClose={() => {
            setOpen(null);
            setClosed(closed + 1);
          }}
        />
      )}
    </>
  );
}

export function Read() {
  const library = useLibrary();
  return (
    <>
      <h1>讀寫</h1>
      {library.status === 'ready' && <Shelves library={library} />}
      {library.status === 'error' && <p class="lead" role="alert">讀不到這台裝置上的資料。請關掉其他開著單字簿的視窗，再重新開啟。</p>}
    </>
  );
}
