# 雅思單字簿

用間隔重複（FSRS）背雅思單字的網頁 app。可以裝到手機主畫面，離線也能用。資料存在你的裝置上，沒有後端，也不用登入。

目前完成第 2 階段：app 外殼、離線、部署、50 張示範卡、卡片庫、發音。

## 開發

需要 Node.js 24 以上。

```bash
npm ci
npm run dev      # 開發伺服器
npm test         # 單元測試
npm run e2e      # 瀏覽器測試（第一次先跑 npx playwright install chromium）
npm run build    # 輸出到 dist/
```

## 部署到 GitHub Pages

1. Free 帳號的 repo 要設為 Public。
2. 到 repo 的 **Settings → Pages**，把 **Source** 設為 **GitHub Actions**，只需設定一次。
3. 合併到 `main`。`.github/workflows/deploy.yml` 會先跑測試，通過後部署。
4. 網址是 `https://<帳號>.github.io/ielts-vocab/`。

repo 改名時，要同步修改 `vite.config.ts` 和 `playwright.config.ts` 裡的 `/ielts-vocab/`。

## 安裝到裝置

- **安卓手機**：用 Chrome 開啟網址，按「安裝到這台裝置」，或從選單選「加到主畫面」。
- **電腦**：用 Chrome 或 Edge 開啟網址，按「安裝到這台裝置」，或按網址列右側的安裝圖示。
