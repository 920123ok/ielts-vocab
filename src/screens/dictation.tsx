import { useEffect, useRef, useState } from 'preact/hooks';
import { compare } from '../listen/transcript';
import { feel } from '../lib/feel';

const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** 聽寫一句：每個字一格，寫對的馬上浮出來，卡住就點那一格。 */
export function Dictation({ text, last, onReplay, onDone, onNext }: { text: string; last: boolean; onReplay: () => void; onDone: () => void; onNext: () => void }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [heard, setHeard] = useState('');
  const [hints, setHints] = useState<ReadonlySet<number>>(new Set());
  const [shown, setShown] = useState(false);
  const words = compare(heard, text);
  const score = words.filter(({ right }, at) => right && !hints.has(at)).length;
  const complete = words.every(({ right }, at) => right || hints.has(at));
  const done = shown || complete;

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (!done) return;
    onDone();
    feel(score === words.length ? 'right' : 'wrong');
  }, [done]);

  return (
    <form
      class="dictate"
      onSubmit={(event) => {
        event.preventDefault();
        if (!done) setShown(true);
        else if (!last) onNext();
      }}
    >
      <p class="slots" lang="en" {...(done && { role: 'status' })}>
        {words.map((word, at) => {
          const right = word.right && !hints.has(at);
          if (done) return right ? <span key={at}>{word.text}</span> : <mark key={at}>{word.text}</mark>;
          if (word.right || hints.has(at)) return <span key={at} data-hint={!right}>{word.text}</span>;
          return <button key={at} type="button" aria-label={`提示第 ${at + 1} 個字`} style={{ width: `${Math.max(2, bare(word.text).length)}ch` }} onClick={() => { setHints(new Set([...hints, at])); input.current?.focus(); }} />;
        })}
      </p>
      {done ? (
        <p class="score"><b>{score}</b> / {words.length}</p>
      ) : (
        <textarea
          ref={input} lang="en" rows={2} aria-label="寫下聽到的句子" placeholder="聽到什麼就寫什麼" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck={false} enterkeyhint="done" value={heard}
          onInput={(event) => setHeard(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            if (event.shiftKey) onReplay();
            else setShown(true);
          }}
        />
      )}
      {!(done && last) && <button key={String(done)} ref={(button) => { if (done) button?.focus(); }} type="submit">{done ? '下一句' : '看答案'}<kbd aria-hidden="true">Enter</kbd></button>}
    </form>
  );
}
