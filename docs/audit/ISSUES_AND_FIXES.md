# Sapira Desktop 0.6.0 — Issues & Fixes

## Probleme deschise identificate la reauditurile din 2026-12-21

Constatările de mai jos provin din trasarea codului curent. Scenariile GUI de reproducere sunt pregătite, dar nu au fost executate în această sesiune; detaliile și matricea sunt în `SAPIRA_FULL_AUDIT.md`. Problemele AUD-01–AUD-06 de mai jos rămân istoric al corecțiilor anterioare.

| ID | Prioritate | Domeniu | Impact | Cauză și referință | Remediere propusă | Status |
| --- | --- | --- | --- | --- | --- | --- |
| AUD-07 | **P1** | Sessions | Media locală din sesiunea restaurată nu se poate reda | `src/App.tsx:2744` folosește `sapira-file`, dar numai `sapira-media` este înregistrat în `electron/main.ts:180` | Construiește URL prin `toMediaUrl()`; test de restaurare | **DESCHIS** |
| AUD-08 | **P1** | Radio | Failoverul afișează succes, dar rămâne pe sursa eșuată | `src/App.tsx:4028-4065` schimbă URL-ul fără a declanșa efectul de playback | Reîncarcă sursa / actualizează `streamRetry`; test URL defect + oglindă validă | **DESCHIS** |
| AUD-09 | **P2** | Sessions/legacy | Restaurarea pornește automat și pierde poziția snapshotului | `src/App.tsx:1091-1124` ignoră `pausedRestore` în ramura probe/transcode | Respectă pauza și poziția în toate ramurile | **DESCHIS** |
| AUD-10 | **P2** | Backup | Istoricul și punctele de reluare nu revin la import | `src/utils/backup.ts:69-77` exportă `positions`/`recent`; importul `:152-245` le ignoră | Import validat + test round-trip | **DESCHIS** |
| AUD-11 | **P2** | Bibliotecă | Modificările pot părea salvate, apoi se pierd la restart | `electron/main.ts:1067-1071` returnează `false`; `src/utils/library.ts:131-135` ignoră | Propagă eroarea și actualizează cache-ul după succes | **DESCHIS** |
| AUD-12 | **P2** | Sessions | Fișierele lipsă sunt raportate ca restaurate | `src/App.tsx:2734-2739` verifică șirul căii, nu fișierul | Verificare nativă + remapare index | **DESCHIS** |

## Probleme identificate și remediate în acest audit

| ID | Prioritate | Modul | Cauză tehnică | Soluție implementată | Fișiere modificate | Status |
|---|---|---|---|---|---|---|
| AUD-01 | **P1** | Versionare globală | Versiunea `0.5.0` era hardcodată separat în `SettingsModal.tsx`, `releaseNotes.ts` și `electron/onlineSubtitles.ts` (`USER_AGENT`), existând risc de desincronizare la trecerea la `0.6.0`. | Introdus sursă unică de adevăr: `package.json` (`0.6.0`) → `vite.config.ts` (`define.__APP_VERSION__`) → `src/utils/appVersion.ts` (`APP_VERSION`), iar în Electron `app.getVersion()`. Sincronizat `package-lock.json` și `packaging/flatpak/com.sapiraplayer.Sapira.metainfo.xml`. | `package.json`, `package-lock.json`, `vite.config.ts`, `src/vite-env.d.ts`, `src/utils/appVersion.ts`, `electron/onlineSubtitles.ts`, `src/utils/releaseNotes.ts`, `src/components/SettingsModal.tsx`, `packaging/flatpak/com.sapiraplayer.Sapira.metainfo.xml` | **PASS** |
| AUD-02 | **P1** | Release Notes 0.6.0 | Lipseau notele reale pentru ediția `0.6.0` în RO/EN/IT pentru declanșarea corectă a „What's New” după upgrade-ul de la `0.5.0`. | Adăugat intrarea completă `0.6.0` în `DESKTOP_RELEASES` (RO/EN/IT) bazată exclusiv pe funcționalitățile confirmate; verificat upgrade live `0.5.0 → 0.6.0`. | `src/utils/releaseNotes.ts`, `tests/desktop-audit-060.test.mjs` | **PASS** |
| AUD-03 | **P2** | Command Palette — Focus vizual | Regula globală `.sapira-shell input:focus-visible` din `resonance-tokens.css` avea specificitate mai mare decât `.cp-input:focus-visible`, desenând un chenar strident în interiorul câmpului de căutare. | Suprascris cu selector specific `.sapira-shell .cp-dialog input.cp-input:focus-visible`, păstrând indicatorul discret de focus pe `.cp-search:focus-within`. | `src/styles/command-palette.css` | **PASS** |
| AUD-04 | **P2** | Command Palette — Claritate UI | Când utilizatorul introducea text, apăreau două iconuri identice `×` alăturate (Șterge căutarea + Închide). | Înlocuit butonul de ștergere cu un buton compact localizat (`Șterge` / `Clear` / `Pulisci`). | `src/components/CommandPalette.tsx`, `src/styles/command-palette.css` | **PASS** |
| AUD-05 | **P2** | Release Panels CSS | Nepotrivire de clase între `release-panels.css` și markup-ul `WhatsNewModal.tsx` / `AppUpdate.tsx` (footer tăiat, rânduri nealiniate, Bass vizibil la 680 px). | Unificat complet clasele CSS (`.rel-body`, `.rel-item`, `.rel-meta-row`, `.rel-foot`, `.rel-progress-track`, `@media (max-width: 720px)` ascunde `.rel-bass-wrap`). | `src/styles/release-panels.css` | **PASS** |
| AUD-06 | **P3** | Cod rezidual `App.tsx` | Importul neutilizat `PLUGIN_ID_LIBRIVOX` în `src/App.tsx` după migrarea Audiobooks în `Sapira Stories`. | Eliminat importul mort și conectat Command Palette direct la `openStories('podcast')` / `openStories('audiobook')`. | `src/App.tsx` | **PASS** |

## Probleme rămase / limitări cunoscute

| ID | Prioritate | Descriere | Recomandare |
|---|---|---|---|
| REM-01 | **P3** | `src/components/AudioStage.tsx` (nefolosit de `App.tsx`, înlocuit de `DesktopMusicStage.tsx`) păstrează referința istorică la `owlArtPlugin`. | Poate fi arhivat/șters într-un PR separat de cleanup după confirmarea că niciun script extern nu îl importă. |
| REM-02 | **P3** | `dist/assets/PdfReaderModal-*.js` are ~1,83 MB (include worker/parser PDF.js), fiind însă încărcat exclusiv lazy la deschiderea unui PDF. | Acceptabil pentru bugetul de pornire la rece (nu intră în bundle-ul inițial `index-*.js`). |
| REM-03 | **P3** | `electron-builder` raportează în log 2 referințe duplicate din devDependencies (`string-width@4.2.3`, `strip-ansi@6.0.1`). | Fără impact runtime sau securitate (`npm audit --omit=dev` = 0). |
