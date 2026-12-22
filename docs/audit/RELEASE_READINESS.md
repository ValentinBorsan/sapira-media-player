# Sapira Desktop 0.6.0 — Release Readiness Assessment

- **Versiune pregătită:** `0.6.0` (APPX: `0.6.0.0`)
- **Publicare automată:** **NU** (oprită conform politicii; pregătit exclusiv pentru validare finală manuală)
- **Decizie curentă (reaudit 2026-12-21):** **BLOCAT PENTRU QA SIGN-OFF**. Buildul și testele trec, însă AUD-07 și AUD-08 sunt P1; AUD-09–AUD-12 sunt P2 deschise. Detalii în `SAPIRA_FULL_AUDIT.md`.

## Checklist pre-lansare

| Criteriu | Status | Dovezi |
|---|---|---|
| Sursă unică de versionare (`0.6.0`) fără versiuni hardcodate | **PASS** | `package.json`, `package-lock.json`, `vite.config.ts` → `APP_VERSION`, `electron/onlineSubtitles.ts` → `app.getVersion()`, `SettingsModal.tsx`, `releaseNotes.ts`, Flatpak metainfo |
| `npm run typecheck` (web + Electron) | **PASS** | 0 erori TypeScript |
| `npm run build` (web + Electron) | **PASS** | Vite 1.7s + `tsc -p tsconfig.electron.json` 0 erori |
| Suite de teste automate Node (`tests/*.test.mjs`) | **PASS cu rulare separată Connect** | 13/14 în sandbox; Connect a trecut 1/1 cu acces la `127.0.0.1`. Toate cele 14 teste disponibile au trecut. |
| Test prototip Command Palette (`test-prototype.cjs`) | **PASS** | PASS |
| Verificare live migrare `0.5.0 → 0.6.0` & What's New | **PASS** | Auto-open `v0.6.0`, păstrare date utilizator, Sapira Seasons OFF implicit, confirmare salvează `0.6.0` |
| Audit securitate producție (`npm audit --omit=dev`) | **PASS** | 0 vulnerabilități |
| Build local macOS arm64 + verificare semnătură/Hardened Runtime & `Info.plist` | **PASS** | `[Sapira Verify] PASS arm64`, `CFBundleShortVersionString=0.6.0`, `CFBundleIdentifier=org.sapira.mediaplayer` |
| Build-uri native Windows (NSIS/Portable/APPX) & Linux (AppImage/deb/Flatpak) | **NOT TESTED** | Necesită rulare pe runner-e Windows și Linux (nu sunt disponibile pe această stație macOS) |
| Soak test redare continuă ≥ 2 ore & matrice hardware audio/video | **NOT TESTED** | Recomandat pe stație QA înainte de publicarea finală |
| Funcții critice Sessions și Radio failover | **FAIL (cod)** | AUD-07 și AUD-08; trasee logice defecte, scenarii GUI pregătite, neexecutate. |
| Persistență date și import backup | **FAIL (cod)** | AUD-09–AUD-12; necesită corecții și teste de regresie. |

## Pași recomandați pentru publicare (după aprobarea ta manuală)

1. Rulează o verificare manuală rapidă pe macOS (`npm run dist:mac`) și pe runner-ele Windows (`npm run dist:win`, `npm run dist:msstore`) și Linux (`npm run dist:linux`).
2. Execută `npm run sync:dist -- --version 0.6.0` doar după ce pachetele finale semnate sunt generate și verificate.
3. Execută un test manual de redare audio/video (FLAC, MKV cu subtitrări, Radio live, Podcast, Audiobook, PDF/EPUB/PPTX) înainte de publicarea în canalele oficiale.
