# Sapira Desktop 0.6.0 — Security & Privacy Report

## 1. Electron & Runtime Hardening

| Verificare | Implementare verificată | Status |
|---|---|---|
| `contextIsolation` | `true` (`electron/main.ts:809`) | **PASS** |
| `nodeIntegration` | `false` (`electron/main.ts:810`) | **PASS** |
| `sandbox` | `true` (`electron/main.ts:811`) | **PASS** |
| `webSecurity` | `true` (`electron/main.ts:812`) | **PASS** |
| Content Security Policy (CSP) | `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'` (`index.html`) | **PASS** |
| Linkuri externe (`setWindowOpenHandler`) | Blochează popup-uri netrusted (`action: 'deny'`), deschide doar `https://` în browserul sistemului când frame-ul principal este app URL valid (`electron/main.ts:817`) | **PASS** |
| Navigare neautorizată (`will-navigate`) | Blochează navigarea în afara originii aplicației (`electron/main.ts:827`) | **PASS** |
| Semnare & Hardened Runtime macOS | `[Sapira Verify] PASS arm64` cu `hardenedRuntime: true` și `entitlements.mac.plist` (`scripts/sapira-mac-verify.cjs`) | **PASS** |

## 2. Validare fișiere, extensii, EPUB și servicii locale

| Verificare | Rezultat | Status |
|---|---|---|
| Extensii declarative (`electron/pluginGuard.ts`) | Validare strictă JSON (≤ 512 KB), regex ID/versiune/culori, blocare domenii comerciale/piraterie, **zero** execuție arbitrară de cod (`eval` / `Function` / scripturi externe interzise). | **PASS** |
| Sanitizare HTML EPUB (`src/utils/epubParser.ts`) | Elimină `script`, `style`, `iframe`, `object`, `embed`, `form`, `link`, `meta`, `base`, `svg`, `canvas`, și blochează atribute `javascript:` / `vbscript:` / `data:`. | **PASS** |
| Server local Connect (`tests/connect.test.mjs`) | Verificat automat: respinge origin străin (`403`), respinge path traversal `../` (`400`), nu suprascrie fișiere existente, escape HTML pe nume de fișiere. | **PASS** |
| Telecomandă QR TV (`electron/tvRemoteServer.ts`) | Legată pe IP privat LAN (`10.*` / `192.168.*` / `172.16-31.*`), rută aleatorie `randomBytes`, allowlist strict `VALID_ACTIONS`, oprire garantată pe `before-quit`/`will-quit`. | **PASS** |
| Încredere pachete release (`tests/release-trust.test.mjs`) | Verificat automat: semnături Ed25519 exact-bytes, respingere manifest modificat / URL malițios / corupere de aceeași dimensiune. | **PASS** |
| Confidențialitate căutare Command Palette | Verificat prin Network CDP: **0 cereri HTTP externe** la tastarea interogărilor locale; recențele stochează doar ID-uri de comenzi (`cmd-*`), fără căi de fișiere private. | **PASS** |
| Confidențialitate Sapira Sessions | `sanitizePublicUrl()` elimină credențiale și parametri query `token`/`auth`/`key`/`sig`/`secret`/`cookie`/`session` la export. | **PASS** |

## 3. Audit dependențe (`npm audit --omit=dev`)

- **Rezultat executat:** `0 vulnerabilities` (`critical: 0`, `high: 0`, `moderate: 0`, `low: 0`, `info: 0`) — **PASS**.
- Nu au fost aplicate upgrade-uri majore automate riscante.
