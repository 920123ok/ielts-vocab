import type { ReadyLibrary } from '../db/library';
import { geminiKey, getPrefs } from '../lib/prefs';
import { Dictionary } from './dictionary';
import { LocalZh } from './local-zh';
import { SpeakButton } from './speak-button';
import { AddCard } from './word-sheet';

/** 聽力裡點一個字：手機從底部升起，電腦浮在旁邊。 */
export function WordPeek({ library, title, word, sentence, onClose }: { library: ReadyLibrary; title: string; word: string; sentence: string; onClose: () => void }) {
  const key = geminiKey.use();
  return (
    <section class="sheet peek" aria-label="單字解釋">
      <button type="button" class="sheet-close quiet" onClick={onClose}>收起</button>
      <div class="sheet-word">
        <p class="word" lang="en">{word}</p>
        <SpeakButton text={word} label={`播放 ${word}`} />
      </div>
      <LocalZh key={word} text={word} label="翻譯這個字" />
      <Dictionary key={`dictionary ${word}`} word={word} start />
      <AddCard key={`add ${word}`} from={{ title }} library={library} word={word} sentence={sentence} unit={undefined} note={undefined} access={key ? { key, model: getPrefs().model } : null} />
      {key && <p class="gloss">做卡片時，這個字和這一句會傳給 Google 的 Gemini。</p>}
    </section>
  );
}
