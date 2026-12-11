import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        injectRegister: null,
        includeAssets: ['favicon.svg', 'task2goal-app-icon.png', 'task2goal-splash-square.png', 'manifest.webmanifest'],
        manifest: {
          name: 'Task2Goal - From Tasks to Goals',
          short_name: 'Task2Goal',
          description: 'From Tasks to Goals',
          theme_color: '#ffffff',
          background_color: '#ffffff',
          display: 'standalone',
          icons: [
            {
              src: '/task2goal-app-icon.png',
              sizes: '192x192 512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,svg,woff,woff2}'],
          globIgnores: ['**/web-llm-runtime-*.js', '**/CosmicJourney-*.js'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          navigateFallback: '/index.html',
          runtimeCaching: [
            {
              urlPattern: /\/assets\/web-llm-runtime-[^/]+\.js$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'scheduly-web-llm-runtime',
                expiration: { maxEntries: 1, maxAgeSeconds: 31_536_000 },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
      proxy: {
        '/ollama': {
          target: 'http://127.0.0.1:11434',
          rewrite: (path) => path.replace(/^\/ollama/, ''),
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/@mlc-ai/web-llm/')) return 'web-llm-runtime';
            return undefined;
          },
        },
      },
    },
  };
});
