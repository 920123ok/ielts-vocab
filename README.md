# 雅思單字簿

用間隔重複（FSRS）背雅思單字的網頁 app。可以裝到手機主畫面，離線也能用。資料存在你的裝置上，沒有後端，也不用登入。

目前可以用：50 張示範卡、單字卡瀏覽（點一下看解釋、左右滑換張）、快速搜尋（按 `/`，拼錯一兩個字母也找得到）、兩種內建英式發音、離線使用，以及每日複習（FSRS 排程、可調整每日新字上限、可復原評分）。

## 開發

需要 Node.js 24 以上。

```bash
npm ci
npm run dev      # 開發伺服器
npm test         # 單元測試
npm run e2e      # 瀏覽器測試（第一次先跑 npx playwright install chromium）
npm run build    # 輸出到 dist/
```

## 重做內建發音

示範卡的錄音放在 `public/audio/`，用 Kokoro-82M 在自己的電腦上產生，不會連到語音服務。改了示範卡的單字或例句，要重做錄音。需要 ffmpeg。

```bash
cd scripts/audio
npm install
node generate.mjs bf_emma      # 英式女聲
node generate.mjs bm_george    # 英式男聲
```

腳本會用語音辨識檢查每段錄音，最後列出聽起來不對的字。

## 部署到 GitHub Pages

1. Free 帳號的 repo 要設為 Public。
2. 到 repo 的 **Settings → Pages**，把 **Source** 設為 **GitHub Actions**，只需設定一次。
3. 合併到 `main`。`.github/workflows/deploy.yml` 會先跑測試，通過後部署。
4. 網址是 `https://<帳號>.github.io/ielts-vocab/`。

repo 改名時，要同步修改 `vite.config.ts` 和 `playwright.config.ts` 裡的 `/ielts-vocab/`。

## 安裝到裝置

- **安卓手機**：用 Chrome 開啟網址，按「安裝到這台裝置」，或從選單選「加到主畫面」。
- **電腦**：用 Chrome 或 Edge 開啟網址，按「安裝到這台裝置」，或按網址列右側的安裝圖示。

## 素材來源

- 發音：[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)，Apache 2.0
- 主題動圖：改自 [Google Noto Animated Emoji](https://googlefonts.github.io/noto-emoji-animation/)，CC BY 4.0，已縮小尺寸並減少影格
- 英文字型：[Newsreader](https://github.com/productiontype/Newsreader)，SIL OFL 1.1
- 示範卡的文字由本專案自行撰寫
