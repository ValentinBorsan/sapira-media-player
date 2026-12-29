import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version?: string;
};

const devCspPlugin: Plugin = {
  name: 'sapira-dev-csp',
  apply: 'serve',
  transformIndexHtml(html) {
    return html
      .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
      .replace(
        "connect-src 'self'",
        "connect-src 'self' ws://localhost:5173 http://localhost:5173"
      );
  },
};

const desk = JSON.parse(fs.readFileSync(new URL('./electron/deskIdentity.json', import.meta.url), 'utf8'));

export default defineConfig(({ mode }) => ({
  plugins: [react(), devCspPlugin],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(mode === 'desk' ? desk.version : pkg.version || '0.6.4'),
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: mode === 'desk' ? 'dist-desk' : 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: {
        ...(mode === 'desk' ? {} : { player: fileURLToPath(new URL('./index.html', import.meta.url)) }),
        desk: fileURLToPath(new URL('./desk.html', import.meta.url)),
      },
    },
  },
}));
