import { useEffect, useState } from 'preact/hooks';
import { geminiKey, getPrefs } from '../lib/prefs';
import { explain, type Explanation } from '../read/annotate';
import { lookUp, type Entry } from '../read/dictionary';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';
import { SpeakButton } from './speak-button';

const FIRST = 3;

function Part({ pos, senses }: Entry['parts'][number]) {
  const [all, setAll] = useState(false);
  return (
    <>
      <p class="pos" lang="en">{pos}</p>
      <ol>
        {senses.slice(0, all ? undefined : FIRST).map((sense) => (
          <li key={sense.definition} lang="en">
            {sense.definition}
            {sense.examples.map((example) => <p key={example} class="usage">{example}<SpeakButton text={example} label="播放例句" /></p>)}
            {sense.synonyms.length > 0 && <p class="gloss"><span lang="zh-Hant-TW">同義詞</span> {sense.synonyms.join(', ')}</p>}
          </li>
        ))}
      </ol>
      {!all && senses.length > FIRST && <button type="button" class="quiet" onClick={() => setAll(true)}>再看 {senses.length - FIRST} 個意思</button>}
    </>
  );
}

function Result({ word: whole }: { word: string }) {
  const [word, setWord] = useState(whole);
  const [entry, setEntry] = useState<Entry | null | 'loading' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setEntry('loading');
    lookUp(word).then((found) => alive && setEntry(found), (error) => {
      console.error(error);
      if (alive) setEntry('error');
    });
    return () => {
      alive = false;
    };
  }, [word, attempt]);
  if (entry === 'loading') return <p class="gloss">查字典中</p>;
  if (entry === 'error') return <p class="problem" role="alert">字典沒有載入，請檢查網路。<button type="button" class="quiet" onClick={() => setAttempt(attempt + 1)}>再試一次</button></p>;
  if (!entry) {
    const words = word.split(/[^\p{L}'’]+/u).filter((part) => part.length > 2);
    return (
      <>
        <p class="gloss">字典裡沒有「{word}」。{words.length > 1 && '分開查：'}</p>
        {words.length > 1 && <p>{words.map((part) => <button key={part} type="button" class="quiet split" lang="en" onClick={() => setWord(part)}>{part}</button>)}</p>}
      </>
    );
  }
  return (
    <>
      <p class="gloss" lang="en"><b>{entry.word}</b> {entry.ipa}</p>
      {entry.parts.map((part) => <Part key={part.pos} {...part} />)}
      <p class="gloss">Open English WordNet</p>
    </>
  );
}

/** 按了才問，問過的留著，不重複花用量。 */
const asked = new Map<string, Explanation>();

function Explain({ word, sentence }: { word: string; sentence: string }) {
  const id = `${word}\n${sentence}`;
  const [answer, setAnswer] = useState(asked.get(id));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const ask = async () => {
    setBusy(true);
    setProblem('');
    try {
      const reply = await explain({ key: geminiKey.get(), model: getPrefs().model }, word, sentence);
      asked.set(id, reply);
      setAnswer(reply);
    } catch (error) {
      if (!(error instanceof GeminiError)) console.error(error);
      setProblem(error instanceof GeminiError ? GEMINI_MESSAGE[error.reason] : '沒有講解出來，請再試一次。');
    } finally {
      setBusy(false);
    }
  };
  if (!answer) {
    return (
      <>
        <button type="button" class="ask" disabled={busy} onClick={ask}>{busy ? 'Gemini 講解中' : '請 Gemini 用中文講解'}</button>
        {problem && <p class="problem" role="alert">{problem}</p>}
      </>
    );
  }
  return (
    <div class="explanation">
      <p>{answer.meaning}</p>
      <p>{answer.usage}</p>
      <ul>
        {answer.examples.map(({ en, zh }) => <li key={en}><p class="usage" lang="en">{en}<SpeakButton text={en} label="播放例句" /></p><p class="gloss">{zh}</p></li>)}
      </ul>
      <p class="gloss">Gemini 講解，可能有錯。</p>
    </div>
  );
}

/** 點開才查。sentence 有給、也有金鑰時，可以再請 Gemini 講解。 */
export function Dictionary({ word, sentence, start = false }: { word: string; sentence?: string | undefined; start?: boolean }) {
  const [open, setOpen] = useState(start);
  const key = geminiKey.use();
  return (
    <details class="dictionary" open={start} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>英英字典和例句</summary>
      {open && <Result word={word} />}
      {open && key && sentence && <Explain key={word} word={word} sentence={sentence} />}
    </details>
  );
}
