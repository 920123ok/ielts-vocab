import { useInstall } from '../lib/install';
import { useOfflineReady, useOnline } from '../lib/offline';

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
      <p class="lead">目前是第 1 階段的試用版，還沒有單字。請先確認安裝和離線可以用。</p>
      <ul class="checks">
        <Check
          ok={ready}
          title="離線檔案"
          hint={ready ? '已存進這台裝置' : '下載中，請保持連線'}
        />
        <Check
          ok={standalone}
          title="加到主畫面"
          hint={standalone ? '正從主畫面開啟' : '安裝後，從主畫面的圖示開啟'}
        />
        <Check
          ok={ready && !online}
          title="飛航模式"
          hint={online ? '開飛航模式，關掉 app 再重開一次' : '目前沒有網路'}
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
