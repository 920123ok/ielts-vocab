import { readdirSync, readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { WORD_PICS } from './src/data/word-pics.ts';
import { buildWordIndex } from './src/library/word-index.ts';

// GitHub Pages 的專案網址是 https://<帳號>.github.io/<repo 名稱>/
const base = '/ielts-vocab/';

/** 程式只能從自己的網站載入，匯入的書就算夾帶程式也不會執行。Podcast 的音檔散在各家主機，所以 https 都能連。開發伺服器要用行內程式，所以只在建置時加上。 */
const CSP = [
  "default-src 'self'",
  "connect-src 'self' blob: https:",
  // PDF 裡壓縮過的掃描圖要用 WebAssembly 解開
  "script-src 'self' 'wasm-unsafe-eval'",
  // Google 用來悄悄續登入
  "frame-src 'self' https://www.youtube-nocookie.com https://accounts.google.com",
  // 考題的地圖在原網站上
  "img-src 'self' data: https://*.mzstatic.com https://ieltsonlinetests.com https://*.ieltsonlinetests.com",
  "media-src 'self' blob: https:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
};

/** PDF 用到的字型、中文編碼表和圖片解碼程式，照原樣放到 dist/pdf/，用到才下載。 */
const pdfFiles: Plugin = {
  name: 'pdf-files',
  apply: 'build',
  generateBundle() {
    for (const folder of ['cmaps', 'standard_fonts', 'wasm']) {
      const from = new URL(`node_modules/pdfjs-dist/${folder}/`, import.meta.url);
      for (const name of readdirSync(from)) this.emitFile({ type: 'asset', fileName: `pdf/${folder}/${name}`, source: readFileSync(new URL(name, from)) });
    }
  },
};

/** 照片認字的程式和英文字形，放到 dist/ocr/，用到才下載。 */
const ocrFiles: Plugin = {
  name: 'ocr-files',
  apply: 'build',
  generateBundle() {
    const from = (path: string) => new URL(`node_modules/${path}`, import.meta.url);
    for (const path of ['tesseract.js/dist/worker.min.js', ...['lstm', 'simd-lstm', 'relaxedsimd-lstm'].map((kind) => `tesseract.js-core/tesseract-core-${kind}.wasm.js`), '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz']) {
      this.emitFile({ type: 'asset', fileName: `ocr/${path.split('/').at(-1)}`, source: readFileSync(from(path)) });
    }
  },
};

/** 哪個字出現在哪幾篇文章，跟著文章庫每天重做。 */
const wordIndex: Plugin = {
  name: 'word-index',
  apply: 'build',
  generateBundle() {
    const folder = new URL('public/library/', import.meta.url);
    const read = (name: string) => JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
    const articles = (read('index.json').articles as { id: string }[]).map(({ id }) => read(`${id}.json`));
    this.emitFile({ type: 'asset', fileName: 'library/words.json', source: JSON.stringify(buildWordIndex(articles)) });
  },
};

export default defineConfig({
  base,
  plugins: [
    preact(),
    csp,
    pdfFiles,
    ocrFiles,
    wordIndex,
    VitePWA({
      // 有新版時先詢問，避免複習到一半被重新整理
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        id: base,
        start_url: base,
        scope: base,
        name: '雅思單字簿',
        short_name: '單字簿',
        description: '用間隔重複背雅思單字，可離線使用',
        lang: 'zh-Hant-TW',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        // 手機在 YouTube 或瀏覽器按「分享」，可以直接選單字簿
        share_target: { action: base, method: 'GET', params: { title: 'title', text: 'text', url: 'link' } },
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 小圖有一千多張，安裝時只先存示範卡用到的，其他的看到才存
        globPatterns: ['**/*.{js,css,html,svg,png,mp3,woff2,webmanifest}', `pics/{${Object.values(WORD_PICS).join(',')}}.webp`],
        globIgnores: ['listen/**', 'pdf/**', 'ocr/**', 'assets/checker*', 'assets/whisper*', 'assets/ort-*'],
        // 文章目錄每天會變：先問網路，離線或三秒沒回應就用上次的。打開過的文章另外存在 IndexedDB
        runtimeCaching: [
          { urlPattern: ({ url }) => /\/library\/(index|words)\.json$/.test(url.pathname), handler: 'NetworkFirst', options: { cacheName: 'library', networkTimeoutSeconds: 3 } },
          { urlPattern: ({ url }) => /\/listen\/.*\.json$/.test(url.pathname), handler: 'StaleWhileRevalidate', options: { cacheName: 'listen' } },
          { urlPattern: ({ url }) => url.pathname.includes('/dictionary/'), handler: 'StaleWhileRevalidate', options: { cacheName: 'dictionary' } },
          { urlPattern: ({ url }) => url.pathname.includes('/pics/'), handler: 'CacheFirst', options: { cacheName: 'pics' } },
          { urlPattern: ({ url }) => /\/(pdf|ocr)\//.test(url.pathname) || /\.(mjs|wasm)$|\/(checker|whisper|ort-)/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'tools' } },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
