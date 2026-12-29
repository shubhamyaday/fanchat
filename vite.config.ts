import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'demo' ? [viteSingleFile(), { name: 'demo-head', transformIndexHtml: (h: string) => h.replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '') }] : [])],
  define: { __DEMO__: JSON.stringify(mode === 'demo') },
  publicDir: mode === 'demo' ? false : 'public',
  build: mode === 'demo' ? { outDir: 'demo-dist' } : { chunkSizeWarningLimit: 1500 },
  server: { proxy: { ...Object.fromEntries(['/privacy', '/terms', '/child-safety', '/delete-account'].map((p) => [p, 'http://localhost:8787'])), '/api': 'http://localhost:8787', '/live': { target: 'ws://localhost:8787', ws: true } } },
}));
