# Sapira Desktop 0.6.0 — Performance Report

## Metrici măsurate (Edge Headless CDP + Node 22 pe macOS arm64)

| Metrică | Valoare măsurată | Țintă | Status |
|---|---|---|---|
| `DOMContentLoaded` (cold renderer load, `dist/`) | **28 ms** | < 500 ms | **PASS** |
| `loadEventEnd` (cold renderer load, `dist/`) | **28 ms** | < 1000 ms | **PASS** |
| JS Heap inițial (idle, Welcome + What's New) | **3.29 MB** | < 50 MB | **PASS** |
| JS Heap după 10 cicluri deschidere/închidere Command Palette | **5.25 MB** (include chunk-ul lazy `CommandPalette` 21.8 KB) | Stabil, fără creștere necontrolată | **PASS** |
| Timp total 10 cicluri deschidere/închidere Command Palette | **1151 ms** (~115 ms/ciclu incluzând pauzele de test) | Fluid | **PASS** |
| Căutare + normalizare diacritice + grupare pe 2.000 itemi locali | **1.04 ms** | < 25 ms | **PASS** |
| Plafon randare Command Palette (`MAX_RENDERED_ITEMS`) | **80 rânduri** | Virtualizat / plafonat | **PASS** |
| Dimensiune bundle inițial (`dist/assets/index-*.js`) | **506.0 KB** (155.5 KB gzip) | Rezonabil pentru Desktop | **PASS** |
| Dimensiune CSS total (`dist/assets/index-*.css`) | **336.4 KB** (58.3 KB gzip) | — | **PASS** |
| Asset Bass Welcome (`Bass-Welcome-small.webp`) | **54 KB** | < 100 KB | **PASS** |
| Build web + Electron (`npm run build`) | **~1.7 s** (Vite) + tsc | — | **PASS** |
| Redare continuă ≥ 2 ore (soak test CPU/RAM/GPU) | — | Fără creștere necontrolată | **NOT TESTED** (necesită execuție dedicată de 2h pe stație QA) |

## Optimizări active verificate

- **Code splitting / Lazy loading:** peste 20 de panouri (`CommandPalette`, `SettingsModal`, `AudioLabModal`, `CinemaPlusModal`, `StoriesModal`, `PdfReaderModal`, `EpubReaderModal`, `PptxViewerModal`, `LibraryModal`, `QueueDrawer`, `PluginManagerModal`, etc.) se încarcă exclusiv la cerere.
- **Zero scanare pe disc la tastare în Command Palette:** căutarea operează strict pe starea din memorie (`queue`, `playlists`, `recents`, posturi radio salvate local).
- **Miniaturi PPTX & PDF virtualizate:** randare lazy cu `IntersectionObserver` pentru documente mari.
- **Reduced Motion:** toate animațiile CSS (`release-panels.css`, `command-palette.css`, `seasons.css`, `resonance-tokens.css`) respectă `@media (prefers-reduced-motion: reduce)`.
