# Audit funcțional Sapira Desktop 0.6.0

**Data:** 2026-12-21. **Ramură:** `release/v0.5.0-desktop-candidate`. **Mediu:** macOS arm64, Node 24.19.0, npm 11.17.0, Electron 45.5.0. **Obiect:** aplicația Electron (`electron/`, `src/`), nu Android sau site-ul. Codul avea modificări necomise la începutul auditului; constatările se referă la starea din workspace.

## Verdict

**Nu este pregătită pentru semnarea QA.** Compilarea și testele automate disponibile trec, însă analiza traseelor funcționale a găsit două defecte P1 și patru P2 care afectează restaurarea sesiunilor, recuperarea radio, backupul și persistența bibliotecii. „PASS” din raportul anterior este tratat ca rezultat istoric, nu ca dovadă că toate fluxurile au fost retestate acum.

Niveluri de evidență: **AUTOMAT** = comandă rulată acum; **COD** = traseu verificat static, cu defect confirmat logic; **NEEXECUTAT** = necesită GUI, dispozitiv, fișiere media ori serviciu extern. Un build reușit nu validează redarea reală sau interacțiunile GUI.

## Rezultate reproductibile

| Verificare | Rezultat | Evidență |
| --- | --- | --- |
| `npm run typecheck` | **PASS** | TypeScript pentru renderer și Electron: 0 erori. |
| `npm run build` | **PASS** | Vite și Electron construite; avertisment de dimensiune pentru chunkul PDF de 1.832 kB. |
| `node --test tests/*.test.mjs` | **13 PASS, 1 blocat în sandbox** | Testul Connect a primit `listen EPERM` pe `127.0.0.1`. |
| `node --test tests/connect.test.mjs` cu acces local | **PASS** | Testul Connect a trecut separat, 1/1; toate cele 14 teste disponibile au trecut. |
| GUI Electron / redare media reală | **NEEXECUTAT** | Auditul curent nu a pornit o sesiune GUI instrumentată și nu a folosit o matrice de fișiere media. |
| Windows, Linux, x64, instalatoare, soak ≥2h | **NEEXECUTAT** | Necesită sisteme sau runner-e native și teste dedicate. |

## Inventar și acoperire funcțională

| Domeniu | Funcții incluse | Verificare curentă | Stare |
| --- | --- | --- | --- |
| Pornire și fereastră | single instance, open-file, mini player, fullscreen, always on top, meniu, update | build + inspecție `electron/main.ts` și IPC | **COD**, GUI neexecutat |
| Media locală | dialog fișiere/director, drag & drop, audio/video/imagini, URL media, probing, FFmpeg fallback | build + trasare `preload`/protocol/renderer | **COD**, codecuri neexecutate |
| Redare | play/pause, seek, viteză, volum, EQ, shuffle, repeat, sleep timer, coadă | trasare `src/App.tsx` | **COD**, playback neexecutat |
| Cinema | subtitrări locale/online/embedded, piste audio, A–B, PiP, captură, capitole, Cinema+ | implementare prezentă și compilată | **NEEXECUTAT** funcțional |
| Radio și streamuri | HLS, radio browser, oglinzi radio, Jamendo, YouTube/yt-dlp, metadate live | trasare cazului de eroare | **DEFECT P1** la failover; restul neexecutat |
| Bibliotecă | indexare, rescan, favorite, sortare, PDF, playlisturi M3U, recents | inspecție cod și persistență | **DEFECT P2** la erori de salvare; restul neexecutat |
| Stories | podcast, audiobook, istoric, sesiuni și reluare | inspecție cod de restaurare | **DEFECT P1/P2** la Sessions; redare neexecutată |
| Documente | PDF, EPUB, PPTX, Gutenberg; citire și progres | build, implementare prezentă | **NEEXECUTAT** funcțional |
| Media creation | editare imagini, audio/video local, Voice Memo, Video Recorder, export | build, implementare prezentă | **NEEXECUTAT** hardware/export |
| Personalizare | teme, Pure/Classic, 3 limbi, Command Palette, extensii, Seasons | build + test automat pentru căutare/migrare | **PARȚIAL AUTOMAT**, GUI neexecutat |
| Date și transfer | backup JSON, Quick Transfer, Connect, telecomandă TV | test Connect, analiză backup/IPC | **DEFECT P2** la import; celelalte parțial verificate |
| Securitate | sandbox, context isolation, CSP, autorizare fișiere, manifest release | test automat invariants/trust + inspecție | **PARȚIAL AUTOMAT**, fără pentest |
| Accesibilitate | tastatură, focus, ARIA, contrast, reduced motion | implementare prezentă; fără test cu cititor de ecran | **NEEXECUTAT** funcțional |

## Defecte confirmate prin cod

### AUD-07 · P1 · Sessions: fișierele locale restaurate nu se pot reda

`restoreSessionPaused()` creează `sapira-file://local...` pentru fișiere locale (`src/App.tsx:2740-2745`). Aplicația înregistrează doar protocolul `sapira-media` (`electron/main.ts:180-192`, `:498-499`), iar deschiderea normală folosește `window.sapira.toMediaUrl()` (`electron/preload.ts:85-87`, `src/utils/format.ts:108-116`). Pași: salvează o sesiune cu un MP3 local, restaureaz-o și apasă Play. URL-ul restaurat nu are handler. **Corecție:** construirea URL-ului prin `toMediaUrl()`/`createTrackFromScanned()`, apoi test de restaurare cu fișier real.

### AUD-08 · P1 · Radio: comutarea la oglindă nu repornește fluxul

La eroare, handlerul schimbă `track.url` și `isHls` în coadă fără să schimbe ID-ul sau `streamRetry` (`src/App.tsx:4024-4043`, `:4053-4065`). Efectul care încarcă sursa are dependențe doar `[currentTrack?.id, streamRetry]` (`src/App.tsx:1230-1231`); sursa elementului `<video>` rămâne cea defectă. Mesajul „Switched…” este afișat fără comutare efectivă. **Corecție:** reîncărcarea explicită a sursei sau incrementarea controlată a `streamRetry`; test cu primul URL defect și oglindă validă.

### AUD-09 · P2 · Sessions: restaurarea „paused” pornește automat formatele legacy

Ramura `mustAwaitProbeBeforePlay` ignoră `pausedRestore` și cheamă `el.play()` atât la transcodare, cât și la redare directă (`src/App.tsx:1091-1124`). Pentru transcodare, poziția din snapshot este ignorată; se folosește numai poziția salvată de auto-resume (`:1093-1097`). Pași: salvează sesiune cu AVI/WMA/AC3, restaurează. **Corecție:** aplică poziția și starea paused în toate ramurile de încărcare, inclusiv HLS/transcode.

### AUD-10 · P2 · Backup: exportă poziții și recents, importul nu le restaurează

Exportul include `positions` și `recent` (`src/utils/backup.ts:69-77`), dar `importPortableBackupJson()` nu citește aceste câmpuri (`:152-245`). După import, istoricul și punctele de reluare lipsesc, deși fișierul le conține. **Corecție:** validare și import explicit, cu politică de îmbinare documentată și test round-trip.

### AUD-11 · P2 · Bibliotecă: eroarea de scriere pe disc este raportată implicit ca succes

IPC `library:save` returnează `false` când scrierea eșuează (`electron/main.ts:1060-1072`). `persistDiskState()` ignoră rezultatul și actualizează cache-ul înainte de scriere (`src/utils/library.ts:131-135`). UI poate arăta modificarea în sesiunea curentă, iar după restart ea dispare. **Corecție:** verifică valoarea `false`, aruncă eroare și actualizează cache-ul doar după salvare; test cu eșec injectat al scrierii.

### AUD-12 · P2 · Sessions: fișiere locale lipsă raportate ca restaurate

`hasLocal` verifică numai existența unui șir `path`, nu existența/autorizarea fișierului (`src/App.tsx:2734-2739`). `missingCount` nu crește pentru fișiere șterse sau mutate, iar sesiunea poate selecta un element imposibil de redat. **Corecție:** validează fișierul prin IPC înainte de reconstruirea cozii și păstrează maparea indicelui curent după eliminarea intrărilor lipsă.

## Matrice pentru validarea finală în GUI

Pentru fiecare rând se verifică deschiderea, operația principală, eroarea, închiderea și repornirea aplicației. Se păstrează captură/log și fișier de test reproductibil.

| Scenariu | Date / acțiuni minime | Criteriu |
| --- | --- | --- |
| Audio local | MP3, FLAC, WAV, WMA; seek, EQ, volum 200%, repeat, auto-resume | redare, durată, fără salt sau blocaj |
| Video local | MP4/H.264, MKV/HEVC, AVI; piste, subtitrări SRT/ASS, PiP, screenshot, transcode | imagine/sunet sincronizate, fallback corect |
| Coada și biblioteca | 2.000 fișiere, rescan, mutare/ștergere, favorite, M3U, restart | ordine și metadate persistente, limită clară |
| Radio/online | HLS, Icecast, oglindă defectă+validă, Jamendo, yt-dlp absent/prezent | failover real, mesaje de eroare corecte |
| Stories și Sessions | podcast/audiobook, sesiune locală/remote, fișier mutat, format legacy | poziție și pauză restaurate corect |
| Documente | PDF mare, EPUB cu HTML malițios, PPTX cu imagini/video | afișare, navigare, fără execuție de script |
| Captură/editare | microfon, cameră, ecran, editare imagine/video, anulare export | permisiuni, cleanup, fișier rezultat valid |
| Backup/transfer | export/import JSON, Quick Transfer, Connect, TV Remote | round-trip de date și oprire servicii |
| UI și accesibilitate | RO/EN/IT, Pure/Classic, teme, zoom, tastatură, VoiceOver | text vizibil, focus și acțiuni accesibile |
| Distribuție | macOS arm64/x64, Windows, Linux, upgrade, dezinstalare | lansare și date păstrate pe fiecare OS |

## Ordinea recomandată

1. Repară AUD-07 și AUD-08; ambele blochează funcții de bază.
2. Repară AUD-09–AUD-12 și adaugă teste de regresie pentru traseele respective.
3. Rulează matricea GUI cu media reală, apoi pachetele native Windows/Linux și soak testul.
4. Actualizează verdictul de release numai după ce există rezultate pentru aceste verificări.
