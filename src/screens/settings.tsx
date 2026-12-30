import { useState } from 'preact/hooks';
import { useInstall } from '../lib/install';
import { feel } from '../lib/feel';
import { applyLook, FONTS, INKS, LAYOUTS, MARKERS, STROKES, THEMES, WEIGHTS, type Look } from '../lib/look';
import { Backup } from './backup';
import { SyncSettings } from './sync';
import { ImportWords } from './import-words';
import { Sky } from './sky';
import { CalendarButton } from './calendar-button';
import { PRACTICE } from '../study/mode';
import { SHORTCUTS } from '../lib/keys';
import { useOfflineReady } from '../lib/offline';
import { SOURCE_INFO } from '../library/sources';
import { MODELS } from '../read/models';
import { geminiKey, getPrefs, setGeminiKey, setPrefs, usePrefs } from '../lib/prefs';
import { SEED_CARDS } from '../data/seed';
import { CLIP_VOICES } from '../speech/clips';
import { speak, useSpeaking, useSystemVoices, voiceProblem } from '../speech/speak';
import { ACCENTS, byAccent, EXAM_ACCENTS } from '../speech/accents';
import { MyVoices } from './my-voices';
import { Switch } from './switch';

const SAMPLE = SEED_CARDS.find((card) => card.word === 'mitigate')!.example;

function VoiceOption({ id, name, note }: { id: string; name: string; note: string }) {
  const { voice } = usePrefs();
  const speaking = useSpeaking(SAMPLE) && voice === id;
  return (
    <label class="voice" data-speaking={speaking}>
      <input
        type="radio"
        name="voice"
        checked={voice === id}
        // 點已選的聲音會再試聽一次，所以用 click
        onClick={() => {
          setPrefs({ voice: id });
          void speak(SAMPLE, id);
        }}
      />
      <span>{name}</span>
      <span class="gloss">{note}</span>
      <span class="bars" aria-hidden="true"><i /><i /><i /></span>
    </label>
  );
}

function Limit({ name, label, min, max, step }: { name: 'newLimit' | 'reviewLimit'; label: string; min: number; max: number; step: number }) {
  const value = usePrefs()[name];
  const set = (next: number) => setPrefs({ [name]: Math.min(max, Math.max(min, Math.round(next) || 0)) });
  return (
    <div class="stepper">
      <label for={name}>{label}</label>
      <div>
        <button type="button" aria-label={`減少 ${step} 個`} disabled={value === min} onClick={() => set(value - step)}>−</button>
        <input
          id={name}
          type="number"
          inputmode="numeric"
          min={min}
          max={max}
          value={value}
          onChange={(event) => {
            set(event.currentTarget.valueAsNumber);
            event.currentTarget.value = String(getPrefs()[name]);
          }}
        />
        <button type="button" aria-label={`增加 ${step} 個`} disabled={value === max} onClick={() => set(value + step)}>+</button>
      </div>
    </div>
  );
}

function Daily() {
  const { practice, exam } = usePrefs();
  return (
    <>
      <h2>複習</h2>
      <Limit name="newLimit" label="新卡上限" min={0} max={200} step={5} />
      <Limit name="reviewLimit" label="複習上限" min={10} max={500} step={10} />
      <div class="stepper">
        <label for="exam">考試日期</label>
        <input id="exam" type="date" value={exam} onChange={(event) => setPrefs({ exam: event.currentTarget.value })} />
      </div>
      <CalendarButton />
      <fieldset class="choices">
        <legend>考法</legend>
        {PRACTICE.map(({ id, label, note }) => (
          <label key={id}>
            <input type="radio" name="practice" class="hidden" checked={practice === id} onChange={() => setPrefs({ practice: id })} />
            {label}{note && <small>{note}</small>}
          </label>
        ))}
      </fieldset>
    </>
  );
}

function Gemini() {
  const saved = geminiKey.use();
  const { model, noteWords, thinking } = usePrefs();
  const [draft, setDraft] = useState('');
  return (
    <>
      <h2>Gemini 註解</h2>
      <p class="lead">
        到{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a> 建立金鑰，貼在這裡。
      </p>
      {saved ? (
        <div class="stepper">
          <span>金鑰已存在這台裝置（…{saved.slice(-4)}）</span>
          <button type="button" class="wide" onClick={() => setGeminiKey('')}>移除</button>
        </div>
      ) : (
        <form
          class="api-key"
          onSubmit={(event) => {
            event.preventDefault();
            setGeminiKey(draft.trim());
            setDraft('');
          }}
        >
          <input type="password" aria-label="Gemini 金鑰" placeholder="貼上金鑰" autocomplete="off" value={draft} onInput={(event) => setDraft(event.currentTarget.value)} />
          <button type="submit" disabled={!draft.trim()}>儲存</button>
        </form>
      )}
      <h3>模型</h3>
      {MODELS.map(({ id, name, hint }) => (
        <label key={id} class="voice">
          <input type="radio" name="model" checked={model === id} onChange={() => setPrefs({ model: id })} />
          <span>{name}</span>
          <span class="gloss">{hint}</span>
        </label>
      ))}
      <h3>速度和用量</h3>
      <Switch on={noteWords === 'key'} onFlip={(on) => setPrefs({ noteWords: on ? 'key' : 'all' })}>只註解難字</Switch>
      <Switch on={thinking} onFlip={(on) => setPrefs({ thinking: on })}>深入思考<span class="gloss">（較慢、較貴）</span></Switch>
      <p class="gloss">金鑰只存在這台裝置，不會進備份檔。</p>
    </>
  );
}

function Device() {
  const { standalone, canInstall, install } = useInstall();
  const ready = useOfflineReady();
  return (
    <>
      <h2>這台裝置</h2>
      <p class="lead">{ready ? '可以離線使用' : '正在下載離線檔案…'}</p>
      {!standalone &&
        (canInstall ? (
          <button type="button" onClick={install}>安裝到這台裝置</button>
        ) : (
          <p class="gloss">想放到主畫面：用 Chrome 開啟，從右上角選單選「加到主畫面」或「安裝」。</p>
        ))}
    </>
  );
}

function changeLook(change: Partial<Look>) {
  const look = { ...getPrefs().look, ...change };
  setPrefs({ look });
  applyLook(look);
}

function Choice<K extends keyof Look>({ name, legend, options }: { name: K; legend: string; options: readonly { id: Look[K]; label: string; note?: string }[] }) {
  const { look } = usePrefs();
  return (
    <fieldset class="choices">
      <legend>{legend}</legend>
      {options.map(({ id, label, note }) => (
        <label key={id} data-sample={`${name}-${id}`}>
          <input type="radio" name={`look-${name}`} class="hidden" checked={look[name] === id} onChange={() => changeLook({ [name]: id })} />
          {label}{note && <small>{note}</small>}
        </label>
      ))}
    </fieldset>
  );
}

const LIGHTS: { label: string; set: Pick<Look, 'mode'> & Partial<Pick<Look, 'auto'>> }[] = [
  { label: '自訂', set: { mode: 'system', auto: 'clock' } },
  { label: '跟隨系統', set: { mode: 'system', auto: 'phone' } },
  { label: '常亮', set: { mode: 'light' } },
  { label: '常暗', set: { mode: 'dark' } },
];

/** 天空永遠看得到；拉了把手就等於選「自訂」。 */
function Light() {
  const { look } = usePrefs();
  return (
    <section>
      <h2>開燈關燈</h2>
      <Sky />
      <fieldset class="choices">
        <legend class="hidden">明暗</legend>
        {LIGHTS.map(({ label, set }) => {
          const choose = () => {
            const next = { ...look, ...set };
            setPrefs({ look: next });
            applyLook(next);
          };
          return (
            <label key={label}>
              <input type="radio" name="light" class="hidden" checked={look.mode === set.mode && (!set.auto || look.auto === set.auto)} onChange={choose} />
              {label}
            </label>
          );
        })}
      </fieldset>
    </section>
  );
}

function Appearance() {
  const { look } = usePrefs();
  return (
    <section class="appearance">
      <h2>外觀</h2>
      <p class="specimen" lang="en">
        {/* 換了選項就重畫這行，讓它彈一下 */}
        <span key={[look.theme, look.layout, look.font, look.weight, look.marker, look.stroke, look.ink].join()} class="bounce">Trees <span class="marked">mitigate</span> the heat.</span>
      </p>
      <Choice name="theme" legend="配色" options={THEMES} />
      <Choice name="layout" legend="卡片排版" options={LAYOUTS} />
      <Choice name="font" legend="英文字型" options={FONTS} />
      <Choice name="weight" legend="英文字粗細" options={WEIGHTS} />
      <Choice name="marker" legend="螢光筆" options={MARKERS} />
      <Choice name="stroke" legend="筆畫粗細" options={STROKES} />
      <Choice name="ink" legend="筆畫濃淡" options={INKS} />
    </section>
  );
}

const BUZZES = [['crisp', '清脆'], ['soft', '輕柔'], ['heavy', '厚實'], ['bouncy', '彈跳']] as const;
const TONES = [['default', '木頭玻璃'], ['mech', '機械'], ['bubble', '泡泡'], ['press', '觸控板']] as const;

/** 選了就馬上試一次；data-feel 讓整頁共用的點擊回饋不要疊上來。 */
function Samples<T extends string>({ legend, name, options, value, onPick }: { legend: string; name: string; options: readonly (readonly [T, string])[]; value: T; onPick: (id: T) => void }) {
  return (
    <fieldset class="choices" data-feel="own">
      <legend>{legend}</legend>
      {options.map(([id, label]) => (
        <label key={id}><input type="radio" name={name} class="hidden" checked={value === id} onClick={() => { onPick(id); feel('right'); }} />{label}</label>
      ))}
    </fieldset>
  );
}

function WordCards() {
  const { autoSpeak, cardPics, look } = usePrefs();
  return (
    <>
      <h2>單字卡</h2>
      <Switch on={autoSpeak} onFlip={(on) => setPrefs({ autoSpeak: on })}>自動發音</Switch>
      <Switch on={cardPics} onFlip={(on) => setPrefs({ cardPics: on })}>顯示提示</Switch>
      <Switch on={look.turn === 'flip'} onFlip={(on) => changeLook({ turn: on ? 'flip' : 'unfold' })}>翻面</Switch>
    </>
  );
}

function Touch() {
  const { haptics, sounds, buzz, tone, volume, look } = usePrefs();
  return (
    <>
      <h2>手感</h2>
      <Switch on={look.motion === 'on'} onFlip={(on) => changeLook({ motion: on ? 'on' : 'off' })}>動畫</Switch>
      <Switch on={haptics} onFlip={(on) => { setPrefs({ haptics: on }); feel('right'); }}>震動</Switch>
      {haptics && <Samples legend="震動手感" name="buzz" options={BUZZES} value={buzz} onPick={(id) => setPrefs({ buzz: id })} />}
      <Switch on={sounds} onFlip={(on) => { setPrefs({ sounds: on }); feel('right'); }}>音效</Switch>
      {sounds && (
        <>
          <Samples legend="音色" name="tone" options={TONES} value={tone} onPick={(id) => setPrefs({ tone: id })} />
          <label class="volume">音量
            <input type="range" min="10" max="100" step="10" value={volume} onChange={(event) => { setPrefs({ volume: Number(event.currentTarget.value) }); feel('right'); }} />
          </label>
        </>
      )}
    </>
  );
}

export function Settings() {
  const { slow, voice, bestVoice, readyVoice } = usePrefs();
  const system = useSystemVoices();
  const key = geminiKey.use();
  const problem = voiceProblem.use();
  const [british, ...others] = [...byAccent(system)].sort((a, b) => Number(b.label === '英國') - Number(a.label === '英國'));
  const hasBritish = british?.label === '英國';
  const rest = hasBritish || !british ? others : [british, ...others];
  const row = (v: SpeechSynthesisVoice) => (
    <VoiceOption key={v.voiceURI} id={`system:${v.voiceURI}`} name={v.name} note={v.localService ? v.lang : `${v.lang}，需要網路`} />
  );

  return (
    <>
      <h1>設定</h1>
      <Light />
      <WordCards />
      <Appearance />
      <Touch />
      <Daily />
      <h2>發音</h2>
      <fieldset>
        <legend>口音輪流</legend>
        <VoiceOption id="exam" name="雅思 4 種" note="英、澳、紐、美" />
        <VoiceOption id="mix" name="全部 8 種" note="" />
      </fieldset>
      {key ? (
        <fieldset>
          <legend>Gemini 真人感語音</legend>
          {ACCENTS.map(({ id, label }) => <VoiceOption key={id} id={`gemini:${id}`} name={label} note={EXAM_ACCENTS.includes(id) ? '雅思會考' : ''} />)}
          {problem && <p class="problem" role="alert">{problem}這次先用裝置語音唸。</p>}
          <p class="gloss">唸的文字會傳給 Google。</p>
          <Switch on={readyVoice} onFlip={(on) => setPrefs({ readyVoice: on })}>預先載入</Switch>
          <Switch on={bestVoice} onFlip={(on) => setPrefs({ bestVoice: on })}>音質優先<span class="gloss">（較慢、較貴）</span></Switch>
          <MyVoices option={(id, name) => <VoiceOption key={id} id={`my:${id}`} name={name} note="自訂" />} />
        </fieldset>
      ) : <p class="gloss">貼上 Gemini 金鑰，就有八種口音的真人感語音。</p>}
      <fieldset>
        <legend>內建</legend>
        {CLIP_VOICES.map((v) => <VoiceOption key={v.id} id={v.id} name={v.label} note={v.note} />)}
      </fieldset>
      {hasBritish && <fieldset><legend>這台裝置的英式語音</legend>{british.voices.map(row)}</fieldset>}
      {rest.length > 0 && (
        <details open={rest.some((group) => group.voices.some((v) => voice === `system:${v.voiceURI}`))}>
          <summary>其他英文口音（{rest.reduce((sum, group) => sum + group.voices.length, 0)}）</summary>
          {rest.map((group) => <fieldset key={group.label}><legend>{group.label}</legend>{group.voices.map(row)}</fieldset>)}
        </details>
      )}
      <Switch on={slow} onFlip={(on) => setPrefs({ slow: on })}>放慢語速</Switch>
      <Gemini />
      <ImportWords />
      <SyncSettings />
      <Backup />
      <Device />
      <div class="shortcuts">
        <h2>鍵盤快捷鍵</h2>
        <dl>
          {SHORTCUTS.map(([keys, action]) => <div key={action}><dt>{keys.map((key) => <kbd key={key}>{key}</kbd>)}</dt><dd>{action}</dd></div>)}
        </dl>
      </div>

      <details class="credits">
      <summary>素材來源</summary>
      <p class="gloss">
        內建聲音由 <a href="https://huggingface.co/hexgrad/Kokoro-82M">Kokoro-82M</a>（Apache 2.0）產生。單字和文章旁的小圖是{' '}
        <a href="https://github.com/googlefonts/noto-emoji">Google Noto Emoji</a>（Apache 2.0）。文法檢查用 <a href="https://github.com/automattic/harper">Harper</a>，看題本用{' '}
        <a href="https://github.com/mozilla/pdf.js">PDF.js</a>（都是 <a href="https://www.apache.org/licenses/LICENSE-2.0">Apache 2.0</a>）。詞形變化取自{' '}
        <a href="https://github.com/bonaysoft/engra">engra</a>（MIT）。英英字典是{' '}
        <a href="https://en-word.net/">Open English WordNet 2025</a>（<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>，取自 Princeton WordNet，這裡只收部分字義和例句）。英文字型是{' '}
        <a href="https://github.com/productiontype/Newsreader">Newsreader</a>、<a href="https://github.com/googlefonts/literata">Literata</a>、<a href="https://github.com/cyrealtype/Lora-Cyrillic">Lora</a>、<a href="https://github.com/googlefonts/nunito">Nunito</a> 和{' '}
        <a href="https://github.com/googlefonts/atkinson-hyperlegible-next">Atkinson Hyperlegible Next</a>（都是 SIL OFL 1.1）。音效用 <a href="https://github.com/danielwh2/cuelume">Cuelume</a>（MIT），紙花用{' '}
        <a href="https://github.com/catdad/canvas-confetti">canvas-confetti</a>（ISC）。
      </p>
      <p class="gloss">
        單字等級來自 <a href="https://www.cefr-j.org/">The CEFR-J Wordlist Version 1.5</a>（Compiled by Yukio Tono, Tokyo University of Foreign Studies）和{' '}
        <a href="https://github.com/openlanguageprofiles/olp-en-cefrj">Octanove Vocabulary Profile</a>（<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>）。
      </p>
      <p class="gloss">
        文章庫的文章來自{' '}
        {Object.values(SOURCE_INFO).map(({ name, home, licence }, index) => <>{index > 0 && '、'}<a href={home}>{name}</a>（{licence}）</>)}
        。每篇文末有作者和原文連結。
      </p>
      </details>
    </>
  );
}
