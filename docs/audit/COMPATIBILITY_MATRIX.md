# Sapira Desktop 0.6.0 — Compatibility Matrix

## 1. Platforme și pachete de distribuție

| Platformă / Format | Configurație `0.6.0` | Verificare executată | Status |
|---|---|---|---|
| **macOS ARM64** (`.app` / DMG / ZIP) | `package.json: 0.6.0`, `electron-builder.json`, Hardened Runtime | Build local `electron-builder --mac dir --arm64` + `[Sapira Verify] PASS arm64` + `Info.plist`: `CFBundleShortVersionString=0.6.0`, `CFBundleVersion=0.6.0`, `CFBundleIdentifier=org.sapira.mediaplayer` | **PASS** |
| **macOS x64** (DMG) | Configurat în `electron-builder.json` (`arch: ["arm64", "x64"]`) | Validat static în config; nerulat pe hardware Intel în această sesiune | **NOT TESTED** |
| **Windows 10/11 x64** (NSIS + Portable) | `Sapira-Media-Player-Setup-${version}-${arch}.exe` (`0.6.0`) | Testele scriptului de stilizare installer (`tests/installer-style.test.mjs`) PASS; build binar Windows necesită host Windows/Wine | **NOT TESTED** |
| **Microsoft Store** (APPX) | `electron-builder.json` (`appx.identityName: ValentinBorsan.SapiraMediaPlayer`, `electron-builder` generează automat `0.6.0.0`); `AppUpdate.tsx` păstrează modul `store` fără descărcare directă | UI Store testat în Edge CDP; packaging `.appx` necesită host Windows cu SDK | **NOT TESTED** (packaging) / **PASS** (UI & guard) |
| **Linux x64** (AppImage, `.deb`, Flatpak) | `electron-builder.json` + `packaging/flatpak/com.sapiraplayer.Sapira.metainfo.xml` (`0.6.0`) | Metainfo actualizat la `0.6.0`; build binar Linux necesită host Linux | **NOT TESTED** |

## 2. Rezoluții, DPI și redimensionare

| Scenariu | Verificare | Status |
|---|---|---|
| 1440×900 (Classic Amber EN) | Verificat vizual în Edge CDP, fără overflow | **PASS** |
| 1280×720 / 1280×800 (Pure Sapphire RO, Classic Emerald RO) | Verificat vizual în Edge CDP | **PASS** |
| 1024×768 (Pure Emerald IT) | Verificat vizual în Edge CDP | **PASS** |
| Compact 680×760 (Pure IT & Classic Ruby RO) | Bass ascuns automat în What's New (`< 720px`), footer vizibil, fără overflow | **PASS** |
| 4K (3840×2160) & Multi-monitor OS scaling 125–200% | Layout fluid pe unități relative (`min()`, `clamp()`, flex/grid); netestat pe monitor fizic 4K | **NOT TESTED** |
| Migrare `0.5.0 → 0.6.0` | Verificat live: păstrează `sapira.settings.v1`, `sapira.playlists.v1`, `sapira.radio.favorites.v1`, Seasons rămâne OFF, What's New `0.6.0` se deschide o singură dată | **PASS** |
