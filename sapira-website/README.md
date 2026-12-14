# Sapira Website — Prismatic Aura 1.1

Independent, static Astro 5 project. This is a preview, NOT a replacement for the existing website. No production service, GitHub repository or Cloudflare route was modified.

## Local development (Mac)

Requires Node.js 22.12+ (recommended: Node 22 LTS) and npm. From this folder:

```sh
npm install
npm run dev
```

Open http://localhost:4321/ (English), /it/ and /ro/. Download pages are /downloads/, /it/downloads/ and /ro/downloads/. /en/ is an English alias.

For production-style local validation:

```sh
npm test
npm run build
npm run preview
```

First install creates package-lock.json; retain and commit it after checking the build, then use npm ci subsequently. Astro 5 is selected intentionally as a mature major version; actual npm resolution and compilation must be verified on your machine.

## Dependency-free demo

If npm installation is unavailable, the same render functions used by the Astro components can generate a static demo. Node.js and Python are sufficient:

```sh
npm run demo
python3 -m http.server 4321 --directory .demo
```

The offline demo is not Astro's compiled output. Do not deploy .demo as a replacement for the production website. The Astro project includes reusable header/footer/hero/showcase/download components, file-based routes and a shared translation module; the markup render functions are shared with the dependency-free demo. The initial helpers use ES modules with a strict TypeScript configuration for future TypeScript components.

## What is included

- EN, IT and RO homepage and Download Center; actual Sapira screenshots from your supplied files (Italian/ Romanian, English page uses Italian screenshot with an explicit label).
- Original Romanian promo MP4, user-controlled playback, no autoplay; poster image, compressed WebP screenshots.
- Seven known download slots: macOS ARM/Intel, Windows Setup/Portable, Linux DEB/AppImage, Android Full APK. Browser fetches the stable catalog via api.sapiraplayer.com. Only expected slot/format/name/host/version/hash metadata is accepted. SHA-256 links are displayed, not a local checksum verification of downloaded files. The last known fallback is desktop 0.2.5 / Android 0.1.10; fallback and partial states are marked. The API response can override versions, not arbitrary URLs. A coarse platform hint is shown, never auto-download; both macOS architectures remain visible. iPad desktop-mode UA may be misidentified.
- Homebrew, Flatpak and Microsoft Store options; links to production Web Player, Drive, docs, privacy and contact. Play Store listing remains out until confirmed. No new accounts, backend or tracking.
- Preview-only robots.txt, noindex metadata and Cloudflare Pages _headers with restrictive CSP. Do not remove preview restrictions until migration checks pass. The prism mark is a local vector interpretation; replace with official SVG before launch.

## Deployment (later, not now)

Create a separate preview project on Cloudflare. Static Astro build command `npm run build`; output directory `dist`. For Cloudflare Pages, no server adapter required with Astro 5 static output. Do not overwrite or deploy to the existing production project. On Workers static hosting, headers and routing must be configured equivalently and tested. Preserve production /player/, /drive/, /docs/, existing URLs, service workers, legal pages, analytics, redirects and CSP during eventual migration. EN/IT versions of the promotional film, official brand assets, feature subpages, production sitemap/canonical/hreflang, release notes, and detailed accessibility/SEO testing are future work.

## Test status

- `npm test`: four passing Node tests (seven slot validation, rejection of malicious/mismatched URL/name/duplicate/channel, platform hint, locale rendering).
- Chromium offline test: the generated HTML, CSS and JavaScript were exercised through in-memory page content with embedded images and simulated fetch; eight page routes, 1440px and 390px layout checks, seven catalog slots, error fallback, no JS exceptions. Screenshots are from this rendering.
- The environment blocked npm registry access and HTTP browser navigation. Astro build, actual HTTP/CSP/CORS integration, video playback, Safari, live API and Cloudflare deployment were NOT verified here. Run the above local steps. No package-lock was fabricated. The included video is the supplied original, not re-encoded. The web player and Drive remain on the existing production website.

## Prismatic Aura 1.1 update

The project is cumulative. New floating navigation, tinted glass surfaces, prismatic hero frame and soft breathing light (disabled for reduced motion), asymmetric feature layout, matching download cards. Romanian headlines and subtitles transcribed from the supplied video frames; English and Italian are adaptations. Four WebP crops from the actual original promotional video supplement the original screenshots. English uses the Italian desktop screenshot and Romanian promotional scenes, explicitly identified. No font files or external image dependencies included. The logo remains the Foundation vector interpretation. The video itself is unchanged, with an updated single-frame poster.

Five Node tests pass; in-memory Chromium testing confirms eight localized home/download routes, 1440/390 px layouts, image loading and simulated live/fallback catalog. Actual Astro compilation and live API/Cloudflare integration still need testing on Mac. No production edits.

## 1.2 — Prismatic Motion
- Pointer-following navigation highlight and sliding active indicator.
- Four manually controlled product tabs, keyboard Arrow/Home/End support; all four scenes remain visible without JavaScript.
- Decorative vinyl, waveform and radio/cinema pulses (simulated, not audio-reactive), paused offscreen when IntersectionObserver is available.
- Scroll reveals and reduced-motion support. No new dependencies.
- Validation: Node tests and offline Chromium interactions for home routes, mobile and navigation. Actual Astro build and live deployment remain unverified; browser network policy prevented testing via HTTP with production CSP. The extended browser run did not finish, so download routes in this release are not fully retested in browser.
