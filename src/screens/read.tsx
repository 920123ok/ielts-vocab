import { useEffect, useRef, useState } from 'preact/hooks';
import { useLibrary, type ReadyLibrary } from '../db/library';
import { sourceSearch } from '../lib/outside';
import { setPrefs, usePrefs } from '../lib/prefs';
import { ImportError, parseEpub, type Book, type ImportFailure } from '../read/epub';
import { addText, isArticle, listTagged, removeText, setTopic, type TextInfo } from '../read/shelf';
import { parsePasted } from '../read/text';
import { TOPICS } from '../types';
import { Essays } from './essays';
import { ArticleLibrary } from './library';
import { Papers } from './papers';
import { Reader } from './reader';
import { Videos } from './videos';

const PROBLEM: Record<ImportFailure, string> = {
  invalid: '這個檔案不是 EPUB，或檔案壞了。',
  locked: '這本書有防拷，只能用原本的閱讀軟體打開。',
  empty: '這本書裡找不到文字，內頁可能都是圖片。',
};

function fromText(input: string): Book {
  const { title, blocks } = parsePasted(input);
  if (blocks.length === 0) throw new ImportError('empty');
  return { title, author: '', chapters: [{ title, blocks }] };
}

async function readFile(file: File): Promise<Book> {
  if (/\.txt$/i.test(file.name) || file.type === 'text/plain') return fromText(await file.text());
  return parseEpub(new Uint8Array(await file.arrayBuffer()));
}

function Shelf({ library, closed, onOpen }: { library: ReadyLibrary; closed: number; onOpen: (text: TextInfo) => void }) {
  const { db } = library;
  const [texts, setTexts] = useState<TextInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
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
      if (!(error instanceof ImportError)) console.error(error);
      setProblem(error instanceof ImportError ? PROBLEM[error.reason] : '沒有存下來，裝置的儲存空間可能不夠。');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div class="import">
        <label class="button" data-busy={busy}>
          {busy ? '匯入中' : '匯入 EPUB'}
          <input
            type="file"
            class="hidden"
            accept=".epub,application/epub+zip,.txt,text/plain"
            disabled={busy}
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (file) void add(() => readFile(file)).finally(() => (input.value = ''));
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
            <select class="topic" aria-label={`${text.title} 的主題`} data-empty={!text.topic} value={text.topic} onChange={(event) => void setTopic(db, text.id, event.currentTarget.value).then(refresh)}>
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
      <p class="gloss">書和文章只存在這台裝置。</p>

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
