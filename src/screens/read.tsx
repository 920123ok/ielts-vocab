import { useEffect, useRef, useState } from 'preact/hooks';
import { useLibrary, type ReadyLibrary } from '../db/library';
import { sourceSearch } from '../lib/outside';
import { setPrefs, usePrefs } from '../lib/prefs';
import { dropImport, editImport, emptyDraft, importJobs, startImport, useImports, type ImportJob } from '../read/import-jobs';
import { fromText, isPicture, READABLE } from '../read/open-file';
import { addText, isArticle, listTagged, removeText, setTopic, type TextInfo } from '../read/shelf';
import { TOPICS } from '../types';
import { Essays } from './essays';
import { ImportList } from './import-list';
import { importProblem } from './import-problem';
import { ArticleLibrary } from './library';
import { Papers } from './papers';
import { Reader } from './reader';
import { Videos } from './videos';

function Shelf({ library, closed, onOpen }: { library: ReadyLibrary; closed: number; onOpen: (text: TextInfo) => void }) {
  const { db } = library;
  const [texts, setTexts] = useState<TextInfo[]>([]);
  const [problem, setProblem] = useState('');
  const [draft, setDraft] = useState(emptyDraft);
  const here = useRef(true);
  const saving = useRef(false);
  const paste = useRef<HTMLDialogElement>(null);

  const refresh = async () => {
    const list = (await listTagged(db)).filter((text) => !isArticle(text));
    setTexts(list);
    return list;
  };

  // 匯入在背景做完時，書架要跟著更新
  const working = useImports().filter(({ kind }) => kind === 'book').length;
  useEffect(() => void refresh(), [closed, working]);
  useEffect(() => () => void (here.current = false), []);

  const show = (job: ImportJob) => {
    setDraft(job);
    paste.current?.showModal();
  };
  const bring = async (files: File[]) => {
    const kind = files.every(isPicture) ? 'photos' : 'book';
    for (const list of kind === 'photos' ? [files] : files.map((file) => [file])) {
      const job = await startImport(db, kind, list);
      // 還停在這裡、沒有打開別的東西，才幫忙打開
      if (!job || job.status === 'failed' || !here.current || files.length > 1 && kind === 'book' || document.querySelector('dialog[open]')) continue;
      if (kind === 'photos') show(job);
      else {
        const added = (await refresh()).find(({ id }) => id === job.id);
        if (added) onOpen(added);
      }
    }
  };
  const save = async () => {
    // 連按兩下只存一次
    if (saving.current) return;
    saving.current = true;
    setProblem('');
    try {
      const id = await addText(db, fromText(draft.text), new Date());
      await dropImport(db, draft.id);
      setDraft(emptyDraft());
      paste.current?.close();
      const added = (await refresh()).find((text) => text.id === id);
      if (added) onOpen(added);
    } catch (error) {
      setProblem(importProblem(error));
    } finally {
      saving.current = false;
    }
  };

  return (
    <>
      <div class="import">
        <label class="button">
          匯入檔案或照片
          <input
            type="file"
            class="hidden"
            multiple
            accept={READABLE}
            onChange={(event) => {
              const input = event.currentTarget;
              const files = [...(input.files ?? [])];
              input.value = '';
              if (files.length) void bring(files).catch((error: unknown) => setProblem(importProblem(error)));
            }}
          />
        </label>
        <button type="button" class="second" onClick={() => show(importJobs().find(({ kind }) => kind === 'draft') ?? emptyDraft())}>貼上文章</button>
      </div>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <ImportList db={db} kinds={['book', 'photos', 'draft']} open="看一下再讀" onOpen={show} />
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
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label for="pasted">第一行放標題，段落之間空一行</label>
          <textarea id="pasted" lang="en" rows={12} value={draft.text} onInput={({ currentTarget: { value } }) => {
            setDraft({ ...draft, text: value });
            editImport(db, draft, value).catch(console.error);
          }} />
          <div>
            <button type="button" class="quiet" onClick={() => paste.current?.close()}>取消</button>
            <button type="submit" disabled={!draft.text.trim()}>開始讀</button>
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
