import { canSpeak, speak, useVoice } from '../speech/speak';
import { isBritish } from '../speech/voice';

export function Settings() {
  const voice = useVoice();
  return (
    <>
      <h1>設定</h1>
      <h2>發音</h2>
      {canSpeak ? (
        <>
          <p>{voice ? `使用的語音：${voice.name}（${voice.lang}）` : '還沒找到英文語音，會交給系統決定。'}</p>
          {voice && !isBritish(voice) && <p class="lead">這台裝置沒有英式語音，先用其他英文口音。可到系統的文字轉語音設定下載英式英文。</p>}
          {voice && !voice.localService && <p class="lead">這個語音需要網路，離線時可能沒有聲音。</p>}
          <button onClick={() => speak('The government should mitigate the effects of climate change.')}>試聽一句</button>
        </>
      ) : (
        <p>這個瀏覽器不支援發音，請改用 Chrome、Edge 或 Safari。</p>
      )}
      <p class="lead later">新卡上限會在第 3 階段加入，匯入和備份在第 7 階段。</p>
    </>
  );
}
