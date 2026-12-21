import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  worker: { format: 'es' },
  // Relativer Pfad, damit der Build auch in Unterordnern (z. B. GitHub Pages) läuft.
  base: './',
  // Stand der App, steht beim Feedback dabei
  define: { __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Schreibstube',
        short_name: 'Schreibstube',
        description: 'Ablenkungsfreie Schreib-App, die offline funktioniert.',
        lang: 'de',
        start_url: '.',
        display: 'standalone',
        background_color: '#f7f4ee',
        theme_color: '#f7f4ee',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'],
        // Wörterbücher erst bei Bedarf laden und dann offline vorhalten
        runtimeCaching: [{
          urlPattern: /\.(aff|dic)$/,
          handler: 'CacheFirst',
          options: { cacheName: 'woerterbuecher', expiration: { maxEntries: 60 } },
        }],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
});
