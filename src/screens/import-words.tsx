import { useState } from 'preact/hooks';
import { addCards, findCard, useLibrary } from '../db/library';
import { decode, parseWords, type Imported } from '../lib/import';

const SHOWN = 3;
const MAX_BYTES = 20_000_000;

export function ImportWords() {
  const library = useLibrary();
  const [found, setFound] = useState<Imported | null>(null);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  if (library.status !== 'ready') return null;

  const read = async (file: File) => {
    setFound(null);
    setMessage('');
    setProblem('');
    try {
      const bytes = new Uint8Array(await file.slice(0, MAX_BYTES + 1).arrayBuffer());
      if (bytes.length > MAX_BYTES) return setProblem('檔案超過 20 MB，請分成幾個檔案。');
      // .apkg 和 .xlsx 都是壓縮檔
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) return setProblem('讀不了這種檔案。Anki 請匯出成「純文字筆記」（.txt），Excel 請另存成 CSV。');
      const words = parseWords(decode(bytes), file.name);
      if (words.cards.length === 0) return setProblem('找不到單字。請確認有一欄英文單字、一欄意思，CSV 的第一列寫欄位名稱。');
      setFound(words);
    } catch (error) {
      console.error(error);
      setProblem('檔案讀不出來，請再試一次。');
    }
  };
  const fresh = found?.cards.filter((card) => !findCard(library.cards, card.word)) ?? [];
  const known = (found?.cards.length ?? 0) - fresh.length;
  const add = async () => {
    // 先收起來再存：存的時候可能已經選了下一個檔案，不能把新的預覽關掉
    setFound(null);
    try {
      const count = await addCards(fresh);
      setMessage(`加入了 ${count} 張卡。`);
    } catch (error) {
      console.error(error);
      setFound((next) => next ?? found);
      setProblem('沒有存下來，請再試一次。');
    }
  };

  return (
    <>
      <h2>匯入單字表</h2>
      <p class="lead">可以選 CSV，或 Anki 匯出的純文字筆記。</p>
      <div class="import">
        <label class="button">
          選單字檔
          <input
            type="file"
            class="hidden"
            accept=".csv,.txt,.tsv,text/csv,text/plain,text/tab-separated-values"
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (file) void read(file).finally(() => (input.value = ''));
            }}
          />
        </label>
      </div>
      {found && (
        <section class="found" aria-label="檔案裡的單字">
          <p>
            <strong>{fresh.length > 0 ? `可以加入 ${fresh.length} 個字` : '這些字你都有了'}</strong>
            {known > 0 && fresh.length > 0 && `，${known} 個已經有`}
            {found.skipped > 0 && `，${found.skipped} 列沒有單字、沒有意思或重複，會略過`}。
          </p>
          {fresh.length > 0 && <p class="gloss">先看前幾個對不對：</p>}
          <ul>
            {fresh.slice(0, SHOWN).map((card) => (
              <li key={card.word}>
                <span class="word" lang="en">{card.word}</span>
                <span class="gloss">{[card.zh, card.en].filter(Boolean).join('　')}</span>
                {card.example && <span class="gloss" lang="en">{card.example}</span>}
              </li>
            ))}
          </ul>
          <div class="import">
            {fresh.length > 0 && <button type="button" onClick={add}>加入 {fresh.length} 張卡</button>}
            <button type="button" class="quiet" onClick={() => setFound(null)}>取消</button>
          </div>
        </section>
      )}
      <p role="status">{message}</p>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <details class="fields">
        <summary>檔案怎麼準備</summary>
        <p>CSV 的第一列寫欄位名稱，認得這些：單字、音標、詞性、英文釋義、中文、例句、例句翻譯、搭配詞、同義詞、主題、程度。單字和意思一定要有，其他可以不寫。同一格要放好幾個，用分號隔開。</p>
        <p>Anki：在電腦上按「檔案」→「匯出」，格式選「純文字筆記（.txt）」。複習進度和圖片不會帶過來。</p>
      </details>
    </>
  );
}
