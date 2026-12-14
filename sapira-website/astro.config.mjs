import { defineConfig } from 'astro/config';

const staticSubApps = new Set(['/player', '/player/', '/drive', '/drive/', '/docs', '/docs/', '/podcast', '/podcast/']);
const legacyRedirects = {
  '/ro.html': '/ro/',
  '/it.html': '/it/',
  '/en.html': '/en/',
  '/contact.html': '/contact/',
  '/contact-ro.html': '/ro/contact/',
  '/contact-it.html': '/it/contact/',
  '/privacy.html': '/privacy/',
  '/privacy-ro.html': '/ro/privacy/',
  '/privacy-it.html': '/it/privacy/',
};

export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  vite: {
    server: {
      proxy: {
        '/_dev-radio': {
          target: 'https://radio.sapiraplayer.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/_dev-radio/, ''),
          headers: { Origin: 'https://sapiraplayer.com' },
        },
        '/_dev-jamendo': {
          target: 'https://jamendo.sapiraplayer.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/_dev-jamendo/, ''),
          headers: { Origin: 'https://sapiraplayer.com' },
        },
        '/_dev-podcast': {
          target: 'https://podcast.sapiraplayer.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/_dev-podcast/, ''),
          headers: { Origin: 'https://sapiraplayer.com' },
        },
      },
    },
    plugins: [
      {
        name: 'sapira-subapps-dev-index',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const url = (req.url || '').split('?')[0];
            if (legacyRedirects[url]) {
              res.statusCode = 302;
              res.setHeader('Location', legacyRedirects[url]);
              res.end();
              return;
            }
            if (staticSubApps.has(url)) {
              const base = url.endsWith('/') ? url : `${url}/`;
              req.url = `${base}index.html`;
            }
            next();
          });
        },
      },
    ],
  },
});
