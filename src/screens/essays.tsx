import { useEffect, useRef, useState } from 'preact/hooks';
import { ESSAY_PROMPTS } from '../data/essay-prompts';
import type { ReadyLibrary } from '../db/library';
import { listEssays, newEssay, removeEssay, TASKS, type Essay } from '../write/essays';
import { countWords } from '../write/issues';
import { overall } from '../write/review';

type Editor = typeof import('./essay-editor').EssayEditor;

export function Essays({ library: { db } }: { library: ReadyLibrary }) {
  const [essays, setEssays] = useState<Essay[]>([]);
  const [open, setOpen] = useState<{ essay: Essay; Editor: Editor } | null>(null);
  const [own, setOwn] = useState('');
  const [task, setTask] = useState<1 | 2>(2);
  const [problem, setProblem] = useState('');
  const picker = useRef<HTMLDialogElement>(null);
  const refresh = async () => setEssays(await listEssays(db));
  useEffect(() => void refresh(), []);

  const enter = async (essay: Essay) => {
    try {
      const { EssayEditor } = await import('./essay-editor');
      picker.current?.close();
      setOpen({ essay, Editor: EssayEditor });
    } catch {
      setProblem('第一次使用要連網路。');
    }
  };
  const start = (prompt: string) => enter(newEssay(task, prompt, new Date()));

  return (
    <>
      <button type="button" class="button" onClick={() => picker.current?.showModal()}>寫一篇</button>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <ul class="entries">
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
      </ul>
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
          </form>
          <ul>
            {ESSAY_PROMPTS.filter((one) => one.task === task).map(({ topic, prompt }) => (
              <li key={prompt}>
                <button type="button" class="row" onClick={() => start(prompt)}><span class="gloss">{topic}</span><span lang="en">{prompt.split('\n\n')[0]}</span></button>
              </li>
            ))}
          </ul>
          <button type="button" class="quiet" onClick={() => picker.current?.close()}>取消</button>
        </div>
      </dialog>

      {open && (
        <open.Editor
          db={db}
          essay={open.essay}
          onClose={() => {
            setOpen(null);
            void refresh();
          }}
        />
      )}
    </>
  );
}
