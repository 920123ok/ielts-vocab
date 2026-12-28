import { useInstall } from '../lib/install';
import { useOfflineReady, useOnline } from '../lib/offline';

const OFFLINE_HINT = window.matchMedia('(pointer: coarse)').matches
  ? '開飛航模式，關掉 app 再重開一次'
  : '關掉 Wi-Fi，結束 app 再重開一次';

function Check({ ok, title, hint }: { ok: boolean; title: string; hint: string }) {
  return (
    <li data-ok={ok}>
      <span class="mark" aria-label={ok ? '完成' : '尚未完成'}>{ok ? '✓' : '–'}</span>
      <div>
        <strong>{title}</strong>
        <p>{hint}</p>
      </div>
    </li>
  );
}

export function Today() {
  const { standalone, canInstall, install } = useInstall();
  const ready = useOfflineReady();
  const online = useOnline();

  return (
    <>
      <h1>雅思單字簿</h1>
      <p class="lead">目前有 50 張示範卡。到「卡片」點一個字，可以看解釋、左右滑和聽發音。每日複習會在第 3 階段加入。</p>
      <ul class="checks">
        <Check
          ok={ready}
          title="離線檔案"
          hint={ready ? '已存進這台裝置' : '下載中，請保持連線'}
        />
        <Check
          ok={standalone}
          title="安裝成 app"
          hint={standalone ? '正以 app 開啟' : '安裝後，從 app 圖示開啟'}
        />
        <Check
          ok={ready && !online}
          title="離線開啟"
          hint={online ? OFFLINE_HINT : '目前沒有網路'}
        />
      </ul>
      {!standalone && (
        <div class="action">
          {canInstall ? (
            <button onClick={install}>安裝到這台裝置</button>
          ) : (
            <p>沒看到安裝按鈕時，請用 Chrome 開啟，從右上角選單選「加到主畫面」或「安裝」。</p>
          )}
        </div>
      )}
    </>
  );
}
