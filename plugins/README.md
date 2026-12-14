# Sapira Official & Sample Plugins

Acest folder conține exemple de pluginuri declarative (`.json`) pentru **Sapira Media Player Desktop** pe care le poți instala din **Studio → Pluginuri → Instalează plugin (.json)**.

## Pluginuri incluse
- `nasa-science-plugin.json` — Plugin de tip `source` (100% Public Domain: podcasturi oficiale NASA).
- `emerald-aurora-theme.json` — Plugin de tip `theme` (paletă Emerald Aurora Glass).
- `amber-vinyl-theme.json` — Plugin de tip `theme` (paletă caldă Amber Studio, ideală cu `Analog VU`).
- `blocked-piracy-test.json` — Fișier de test care trebuie **respins automat** de filtrul anti-piraterie / drepturi de autor.

## Reguli pentru pluginuri comunitare
- Format exclusiv declarativ (`.json`, max 512 KB, fără cod executabil).
- Trebuie să declare `"rightsDeclaration": "legal-and-authorized"` și o licență validă (`MIT`, `CC0`, `CC-BY`, `Public Domain`).
- Doar URL-uri `https://` publice (fără torrente, DRM-bypass, ripperi sau scraping de platforme comerciale).
