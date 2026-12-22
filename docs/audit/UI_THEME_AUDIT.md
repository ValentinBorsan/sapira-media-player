# Sapira Desktop 0.6.0 — UI, Theme & Accessibility Audit

## 1. Identități vizuale (Sapira Pure & Sapira Classic)

| Criteriu | Pure | Classic | Status |
|---|---|---|---|
| Diferențiere reală de identitate | Ivory cald luminos (`#fffefa` / `#f4f2eb`), borduri fine, umbre aerisite | Grafit/bleumarin profund (`#151e2c` / `#101724`), iluminare discretă | **PASS** |
| Palete cromatice (5 teme) | Sapphire, Emerald, Amber, Ruby, Violet verificate pe tokeni | Sapphire, Emerald, Amber, Ruby, Violet verificate pe tokeni | **PASS** |
| Sisteme tipografice (3) | Editorial, Modern, Technical (cu suport complet diacritice RO/IT) | Editorial, Modern, Technical (cu suport complet diacritice RO/IT) | **PASS** |
| Contrast text/suprafață & butoane | Fără text întunecat pe fundal întunecat sau text deschis pe fundal deschis | Contrast lizibil în stări implicit, hover, focus, selected, disabled | **PASS** |
| Branding & mascote | Zero bufniță în interfața activă; Bass opțional doar în Welcome & What's New | Zero bufniță; zero mascote în Updates & Command Palette | **PASS** |

## 2. Panouri verificate vizual prin capturi comparative (Edge CDP)

- **Welcome Screen (Pure & Classic, Bass ON/OFF, Seasons, 1024px IT):** **PASS**
- **Release Panels — What's New (`0.6.0` / `0.5.0`):** Pure Sapphire RO (Bass ON), Classic Amber EN (Bass OFF), compact 680px Pure IT (Bass ascuns automat): **PASS**
- **Release Panels — AppUpdate:** Pure disponibil + note pliabile, Classic descărcare activă 64% cu bytes reali, Classic Microsoft Store (fără installer direct), Pure eroare/offline cu reîncercare: **PASS**
- **Command Palette v1.0:** Pure Sapphire RO (1280×720, Recente + Acces rapid), Classic Amber EN (1440×900, căutare `pdf`), Pure Emerald Technical IT (1024×768, filtru `Documenti`), Classic Ruby RO (680×760, stare goală `Niciun rezultat`): **PASS**
- **Document Viewers (PDF, EPUB, PPTX, Gutenberg):** verificate în Pure & Classic, cu moduri de lectură independente care nu alterează conținutul documentelor: **PASS**
- **Audio Lab & Video Editor:** contrast Pure corectat anterior și verificat în capturi: **PASS**

## 3. Accesibilitate verificată

- `role="dialog"`, `aria-modal="true"`, `role="combobox"`, `aria-activedescendant`, `role="listbox"` / `role="option"`, `aria-live="polite"` în Command Palette și Release Panels: **PASS**
- Navigare tastatură (`⌘K`/`Ctrl+K`, `↑`/`↓`, `Enter`, `Esc`, `Tab`/`Shift+Tab` focus trap, restore focus, protecție IME `isComposing`): **PASS**
- `@media (prefers-reduced-motion: reduce)` respectat în toate panourile și animațiile: **PASS**
- Testare cu cititor de ecran nativ (VoiceOver / NVDA): **NOT TESTED** (verificat doar prin arborele ARIA/DOM).
