# Sapira Drive Aurora — shell 33

Reconstrucție a paginii index.html pentru directorul Drive, pe baza modulelor Drive furnizate și a structurii artwork din Sapira Web. Include CSS Aurora și patch-ul Shared Radio Gateway existent.

## Instalare
1. Fă o copie a directorului Drive existent. Copiază toate fișierele din acest director în directorul `drive/` al site-ului, nu în rădăcina Sapira Web. Nu șterge alte fișiere existente.
2. Publică pe Cloudflare Pages. Deschide ruta `/drive/` (cu slash la final) și testează mai întâi într-o fereastră privată. Închide celelalte file Drive înainte de activarea actualizării PWA din System.
3. Nu este necesar un Worker nou. Gateway-ul existent de la `https://radio.sapiraplayer.com` trebuie să fie publicat și să aibă stațiile autorizate activate. Dacă nu răspunde, Drive folosește fallback-ul existent.
4. Dacă site-ul are reguli CSP, permite gateway-ul în `connect-src` și `media-src`. Dacă ruta Drive este generată de un framework, integrează pagina în configurația de build în loc să înlocuiești alt index.html.

## Verificări
- Sintaxa tuturor fișierelor JS trece `node --check`.
- 255 identificatori HTML unici, 22 resurse cache prezente, liste SW/connectivity identice.
- Chromium: inițializare și navigare Radio/Music/Library/Playlists/USB, setări Design/Audio/System, Ambient și Parking, fără erori JavaScript observate; lățime 390 px fără overflow orizontal. Testul a injectat scripturi și CSS local și a simulat fetch/storage; navigarea HTTP/file reală a fost blocată în mediul de test. Nu au fost validate streaming-ul real, instalarea PWA, stocarea persistentă, hardware USB, audio DSP sau redarea pe telefon.
- `feedback.js` nu a fost furnizat. Nu este inclus în pagina reconstruită sau precache; exportul de diagnostic System rămâne disponibil. Păstrează eventualul fișier existent, fără a-l șterge. Iconițele PWA și manifestul au fost regenerate din prisma Sapira.
