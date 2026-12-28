import { setPrefs, usePrefs } from '../lib/prefs';
import { SEED_CARDS } from '../data/seed';
import { CLIP_VOICES } from '../speech/clips';
import { speak, useSpeaking, useSystemVoices } from '../speech/speak';
import { isBritish } from '../speech/voice';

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
          void setPrefs({ voice: id });
          void speak(SAMPLE, id);
        }}
      />
      <span>{name}</span>
      <span class="gloss">{note}</span>
      <span class="bars" aria-hidden="true"><i /><i /><i /></span>
    </label>
  );
}

export function Settings() {
  const { slow, voice } = usePrefs();
  const system = useSystemVoices();
  const british = system.filter(isBritish);
  const others = system.filter((v) => !isBritish(v));
  const row = (v: SpeechSynthesisVoice) => (
    <VoiceOption key={v.voiceURI} id={`system:${v.voiceURI}`} name={v.name} note={v.localService ? v.lang : `${v.lang}，需要網路`} />
  );

  return (
    <>
      <h1>設定</h1>
      <h2>發音</h2>
      <p class="lead">點一個聲音就會試聽，並設為預設。</p>
      <fieldset>
        <legend>內建</legend>
        {CLIP_VOICES.map((v) => <VoiceOption key={v.id} id={v.id} name={v.label} note={v.note} />)}
        <p class="gloss">50 張示範卡使用。其他文字會改用這台裝置的英式語音。</p>
      </fieldset>
      {british.length > 0 && <fieldset><legend>這台裝置的英式語音</legend>{british.map(row)}</fieldset>}
      {others.length > 0 && (
        <details open={others.some((v) => voice === `system:${v.voiceURI}`)}>
          <summary>其他英文口音（{others.length}）</summary>
          <fieldset><legend class="hidden">其他英文口音</legend>{others.map(row)}</fieldset>
        </details>
      )}
      <label class="switch">
        <input type="checkbox" role="switch" checked={slow} onChange={(event) => void setPrefs({ slow: event.currentTarget.checked })} />
        放慢語速
      </label>
      <h2>素材來源</h2>
      <p class="gloss">
        內建聲音由 <a href="https://huggingface.co/hexgrad/Kokoro-82M">Kokoro-82M</a>（Apache 2.0）產生。主題動圖改自{' '}
        <a href="https://googlefonts.github.io/noto-emoji-animation/">Google Noto Animated Emoji</a>（
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>），已縮小尺寸並減少影格。英文字型是{' '}
        <a href="https://github.com/productiontype/Newsreader">Newsreader</a>（SIL OFL 1.1）。
      </p>
      <p class="lead later">新卡上限會在第 3 階段加入，匯入和備份在第 7 階段。</p>
    </>
  );
}
