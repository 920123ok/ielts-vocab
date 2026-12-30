import { useEffect, useRef, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { listEssays, newEssay, removeEssay, TASKS, type Essay } from '../write/essays';
import { countWords } from '../write/issues';
import type { Fix, Model } from '../write/models';
import { READABLE, readAsText } from '../read/open-file';
import { overall } from '../write/review';
import { TOPICS } from '../types';
import { Chips } from './chips';
import { importProblem } from './import-problem';
import { ModelRoom } from './model-room';
import { Picture } from './picture';

type Editor = typeof import('./essay-editor').EssayEditor;

type Examples = typeof import('../write/models');
const KINDS = [['', '全部'], ['2', 'Task 2'], ['1', 'Task 1'], ['fix', '改作文']] as const;

export function Essays({ library }: { library: ReadyLibrary }) {
  const { db } = library;
  const [examples, setExamples] = useState<Examples | null>(null);
  const [kind, setKind] = useState('');
  const [topic, setTopic] = useState('');
  const [model, setModel] = useState<Model | null>(null);
  const [essays, setEssays] = useState<Essay[]>([]);
  const [open, setOpen] = useState<{ essay: Essay; fresh: boolean; Editor: Editor } | null>(null);
  const [own, setOwn] = useState('');
  const [task, setTask] = useState<1 | 2>(2);
  const [problem, setProblem] = useState('');
  const [loading, setLoading] = useState('');
  const picker = useRef<HTMLDialogElement>(null);
  const refresh = async () => setEssays(await listEssays(db));
  useEffect(() => {
    void refresh();
    import('../write/models').then(setExamples, (error: unknown) => {
      console.error(error);
      setProblem('範文還沒存到這台裝置。連上網路後再打開。');
    });
  }, []);

  const enter = async (essay: Essay, fresh = false) => {
    try {
      const { EssayEditor } = await import('./essay-editor');
      picker.current?.close();
      setModel(null);
      setOpen({ essay, fresh, Editor: EssayEditor });
    } catch {
      setProblem('第一次使用要連網路。');
    }
  };
  /** 題目或寫好的作文從檔案、照片讀進來。 */
  const load = async (input: HTMLInputElement, use: (text: string) => unknown) => {
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!files.length) return;
    setProblem('');
    setLoading('讀取中');
    try {
      await use(await readAsText(files, (done, total) => setLoading(`認字中 ${done} / ${total}`)));
    } catch (error) {
      setProblem(importProblem(error));
    } finally {
      setLoading('');
    }
  };
  const start = (prompt: string) => enter(newEssay(task, prompt, new Date()), true);
  const started = new Set(essays.map(({ prompt }) => prompt));
  const shown = <T extends { topic: string }>(list: readonly T[]) => list.filter((one) => !topic || one.topic === topic);
  const fixes: readonly Fix[] = examples && (!kind || kind === 'fix') ? shown(examples.FIXES) : [];
  const models: readonly Model[] = examples && kind !== 'fix' ? shown(examples.MODELS).filter((one) => !kind || String(one.task) === kind) : [];

  return (
    <>
      <button type="button" class="button" onClick={() => picker.current?.showModal()}>寫一篇</button>
      {problem && <p class="problem" role="alert">{problem}</p>}
      {essays.length > 0 && <ul class="entries" aria-label="我的作文">
        {essays.map((essay) => {
          const name = essay.prompt.split('\n')[0] || '沒有題目';
          return (
            <li key={essay.id} class="entry">
              <button type="button" class="row" onClick={() => enter(essay)}>
                <span class="essay-name" lang="en">{name}</span>
                <span class="gloss">
                  Task {essay.task}　{countWords(essay.text)} / {TASKS[essay.task].words} 字
                </span>
                {essay.review && <strong class="band" aria-label={`約 ${overall(essay.review.scores.map(({ band }) => band))} 分`}>{overall(essay.review.scores.map(({ band }) => band)).toFixed(1)}</strong>}
              </button>
              <button
                type="button"
                class="quiet remove"
                aria-label={`刪除 ${name}`}
                onClick={async () => {
                  if (!confirm('要刪除這篇作文嗎？')) return;
                  await removeEssay(db, essay.id);
                  await refresh();
                }}
              >
                刪除
              </button>
            </li>
          );
        })}
      </ul>}
      <Chips label="題型" name="essay-kind" value={kind} onPick={setKind} options={KINDS.map(([id, text]) => ({ id, text }))} />
      <Chips label="主題" name="essay-topic" value={topic} onPick={setTopic} options={['', ...TOPICS].map((id) => ({ id, text: id || '全部主題' }))} />
      <ul class="entries examples" aria-label="範例">
        {models.map((one) => (
          <li key={one.id} class="entry">
            <button type="button" class="row article-row" onClick={() => setModel(one)}>
              <Picture name={one.pic} size={44} />
              <span>
                <span class="word">{one.zh}</span>
                <span class="gloss" lang="en">{one.prompt.split('\n')[0]}</span>
                <span class="tags"><span>Task {one.task} 範文</span>{started.has(one.prompt) && <span data-done>寫過</span>}</span>
              </span>
            </button>
          </li>
        ))}
        {fixes.map((one) => (
          <li key={one.id} class="entry">
            <button type="button" class="row article-row" onClick={() => { const own = essays.find(({ prompt }) => prompt === one.prompt); void (own ? enter(own) : enter(newEssay(2, one.prompt, new Date(), one.text), true)); }}>
              <Picture name={one.pic} size={44} />
              <span>
                <span class="word">{one.zh}</span>
                <span class="gloss" lang="en">{one.text.split(/(?<=[.?!])\s/)[0]}</span>
                <span class="tags"><span>改作文　專家評 {one.score} / 5</span>{started.has(one.prompt) && <span data-done>改過</span>}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {examples && !models.length && !fixes.length && <p class="lead">這個主題還沒有範例。</p>}
      <p class="gloss">範文由 AI 撰寫，不是官方範文。改作文取自 <a href="https://github.com/scrosseye/ELLIPSE-Corpus" target="_blank" rel="noreferrer">ELLIPSE Corpus</a>（Crossley 等，2023），<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>，只調整過空白。</p>
      <dialog ref={picker} class="quick" aria-label="選題目">
        <div class="quick-body prompts">
          <fieldset class="segmented" aria-label="題型">
            {([2, 1] as const).map((id) => (
              <label key={id}>
                <input type="radio" name="task" class="hidden" checked={task === id} onChange={() => setTask(id)} />
                Task {id}　{TASKS[id].minutes} 分鐘
              </label>
            ))}
          </fieldset>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void start(own.trim()).then(() => setOwn(''));
            }}
          >
            <label for="own-prompt">貼上自己的題目</label>
            <textarea id="own-prompt" lang="en" rows={3} value={own} onInput={(event) => setOwn(event.currentTarget.value)} />
            <button type="submit">{own.trim() ? '用這題寫' : '不用題目，直接寫'}</button>
            <div class="ways">
              <label class="button second">拍題目或選檔案<input type="file" class="hidden" multiple accept={READABLE} disabled={!!loading} onChange={({ currentTarget }) => void load(currentTarget, setOwn)} /></label>
              <label class="button second">匯入寫好的作文<input type="file" class="hidden" multiple accept={READABLE} disabled={!!loading} onChange={({ currentTarget }) => void load(currentTarget, (text) => enter(newEssay(task, own.trim(), new Date(), text)))} /></label>
            </div>
            {loading && <p role="status">{loading}</p>}
            {problem && <p class="problem">{problem}</p>}
          </form>
          <ul>
            {examples?.MODELS.filter((one) => one.task === task).map(({ topic, prompt }) => (
              <li key={prompt}>
                <button type="button" class="row" onClick={() => start(prompt)}><span class="gloss">{topic}</span><span lang="en">{prompt.split('\n\n')[0]}</span></button>
              </li>
            ))}
          </ul>
          <button type="button" class="quiet" onClick={() => picker.current?.close()}>取消</button>
        </div>
      </dialog>

      {model && examples && <ModelRoom key={model.id} library={library} model={model} choicesFor={examples.choicesFor} onClose={() => setModel(null)} onWrite={() => enter(newEssay(model.task, model.prompt, new Date(), examples.starters(model)), true)} />}
      {open && (
        <open.Editor
          key={open.essay.id}
          db={db}
          essay={open.essay}
          fresh={open.fresh}
          onClose={() => {
            setOpen(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}
