import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { geminiKey, getPrefs, setPrefs } from '../lib/prefs';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';
import { makeVoice, removeVoice } from '../speech/gemini-voice';
import { IDEAS, myVoices, setMyVoices } from '../speech/my-voices';

/** 用文字描述做出自己的聲音。 */
export function MyVoices({ option }: { option: (id: string, name: string) => ComponentChildren }) {
  const voices = myVoices.use();
  const [name, setName] = useState('');
  const [input, setInput] = useState('');
  const [status, setStatus] = useState('');
  const busy = status === '製作中';

  const make = async (event: Event) => {
    event.preventDefault();
    setStatus('製作中');
    try {
      const id = await makeVoice(geminiKey.get(), name.trim(), input.trim());
      setMyVoices([...myVoices.get(), { id, name: name.trim() }]);
      setName('');
      setInput('');
      setStatus('做好了，點上面的名字試聽。');
    } catch (error) {
      console.error(error);
      setStatus(error instanceof GeminiError ? GEMINI_MESSAGE[error.reason] : '沒有做出來，請再試一次。');
    }
  };
  const remove = (id: string) => {
    setMyVoices(myVoices.get().filter((voice) => voice.id !== id));
    if (getPrefs().voice === `my:${id}`) setPrefs({ voice: 'gemini:GB' });
    // 這台裝置先拿掉；Google 那邊沒刪成，一年沒用也會自動刪
    void removeVoice(geminiKey.get(), id).catch(console.warn);
  };

  return (
    <>
      {voices.map(({ id, name: label }) => (
        <div key={id} class="my-voice">
          {option(id, label)}
          <button type="button" class="local-ask" aria-label={`刪除 ${label}`} onClick={() => remove(id)}>刪除</button>
        </div>
      ))}
      <details class="make-voice">
        <summary>做一個自己的聲音</summary>
        <p class="gloss">點一個範例，或自己描述口音、年紀和語氣，中英文都可以。</p>
        <p>{IDEAS.map((idea) => <button key={idea.name} type="button" class="local-ask" onClick={() => { setName(idea.name); setInput(idea.input); }}>{idea.name}</button>)}</p>
        <form onSubmit={make}>
          <label for="voice-name">名稱</label>
          <input id="voice-name" required maxLength={40} value={name} onInput={(event) => setName(event.currentTarget.value)} />
          <label for="voice-input">描述</label>
          <textarea id="voice-input" required rows={3} maxLength={600} value={input} onInput={(event) => setInput(event.currentTarget.value)} />
          <button type="submit" disabled={busy}>{busy ? '製作中' : '做出這個聲音'}</button>
        </form>
        <p class="gloss" role="status">{status}</p>
      </details>
    </>
  );
}
