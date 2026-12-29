import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// GitHub Pages 的專案網址是 https://<帳號>.github.io/<repo 名稱>/
const base = '/ielts-vocab/';

export default defineConfig({
  base,
  plugins: [
    preact(),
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
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,mp3,woff2,webmanifest}'] },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
