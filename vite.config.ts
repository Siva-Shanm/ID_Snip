import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { APP_NAME } from './src/config/app.ts';

export default defineConfig({
  build: { target: 'es2022' },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@jsquash/jpeg', '@jsquash/oxipng', '@jsquash/png', '@jsquash/webp'] },
  test: { include: ['tests/unit/**/*.test.ts'] },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts', injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{html,js,css,wasm,png,webp,webmanifest}'], globIgnores: ['vendor/**', 'models/**'], maximumFileSizeToCacheInBytes: 4_000_000 },
      manifest: {
        id: '/', name: APP_NAME, short_name: APP_NAME, description: 'ID and passport photos, made on your device.',
        start_url: '/', scope: '/', display: 'standalone', background_color: '#FFFFFF', theme_color: '#FFFFFF', lang: 'en',
        icons: [192, 512].map((n) => ({ src: `/icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })),
        share_target: {
          action: '/share-target', method: 'POST', enctype: 'multipart/form-data',
          params: { files: [{ name: 'photo', accept: ['image/*'] }] },
        },
      },
    }),
  ],
});
