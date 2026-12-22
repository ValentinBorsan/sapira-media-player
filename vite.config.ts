import fs from 'node:fs';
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

export default defineConfig({
  plugins: [react(), devCspPlugin],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '0.6.4'),
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 700,
  },
});
