import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';

// @crxjs/vite-plugin: MV3 빌드 + HMR. manifest.json 을 단일 진실원천으로 사용.
export default defineConfig({
  plugins: [crx({ manifest })],
  resolve: {
    alias: {
      '@core': resolve(__dirname, 'src/core'),
      '@shared': resolve(__dirname, 'src/shared'),
      '@data': resolve(__dirname, 'src/data'),
    },
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        // crxjs 가 manifest 기반 엔트리를 자동 수집하지만, offscreen/sidebar 등
        // manifest 외 HTML 진입점은 명시적으로 등록한다.
        offscreen: resolve(__dirname, 'src/offscreen/offscreen.html'),
        sidebar: resolve(__dirname, 'src/sidebar/sidebar.html'),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
