export const privacyCopy = {
  en: {
    eyebrow: 'SAPIRA / LEGAL',
    title: 'Privacy',
    desc: 'Learn how Sapira handles local files, preferences and connection data on the website and in the player.',
    updated: 'Updated December 5, 2026',
    updatedIso: '2026-12-05',
    sections: [
      {
        h: 'Website and downloads',
        p: ['Your browser remembers the language, theme and, if enabled, the Studio shortcut. When the page loads, it requests the available releases from Sapira’s release service. Cloudflare hosts the public site. Hosting and download services receive standard connection data, including IP address and browser information. The Microsoft Store link opens a Microsoft service.'],
      },
      {
        h: 'Android files and preferences',
        p: [
          'Sapira Player Mobile (org.sapira.mediaplayer) reads your audio and video library with permission. Android pickers grant access to selected files, folders, lyrics and subtitles. The app may retain that access. Photos are edited on the device and exports are saved as copies in your chosen location. Sapira does not upload local media to its servers.',
          'Preferences, playlists, favorites and history are stored in the app. The Android app has no Sapira account, analytics SDK or developer-operated cloud library. Revoke permissions or clear app storage in Android settings. Uninstalling removes app-local data. Exported files and eligible data in system backups, if enabled, are managed separately.',
        ],
      },
      {
        h: 'Web player and microphone',
        p: ['Sapira Web works without an account. Selected audio, video, images and subtitles are processed in the browser. Playback positions may be associated with the file name, size and modification time. An exported JSON backup can include preferences, radio favorites, bookmarks and playback positions. Import runs locally. In karaoke mode, with permission, the browser analyzes microphone audio locally to score pitch. Microphone audio is not uploaded.'],
      },
      {
        h: 'Radio, streams and lyrics',
        p: [
          'Online playback connects your device to the stream provider. Radio directory searches can contact Radio Browser. On desktop, the optional link resolver contacts the platform you choose. For lyrics, Android sends the title and, when available, artist and duration to LRCLIB. Desktop can also send the album name. Sapira Web sends search terms such as title and artist. Android blocks cleartext traffic.',
          'In the Google Play edition, opening a supported YouTube link in the embedded player connects to Google and YouTube. These services may process IP address, device or browser details, cookies and viewing activity. External providers have their own retention and deletion practices.',
        ],
        links: [
          ['https://policies.google.com/privacy', 'Google Privacy Policy'],
          ['https://lrclib.net/', 'LRCLIB'],
        ],
      },
      {
        h: 'Sapira Drive',
        p: [
          'Drive stores radio presets, favorites and playback positions locally. If you save music for offline playback, the browser keeps copies in IndexedDB. Remembering a USB folder stores its handle. Resume information may include the track path, size, modification time and position. Remove offline copies from the library or use Forget folder. Clearing site data can also remove Sapira Web data on the same origin.',
          'Feedback reports are prepared locally. If you continue to GitHub, the report text may be included in the URL sent to GitHub. An issue submitted publicly can be read by others.',
        ],
        links: [['/drive/privacy.html', 'Drive privacy notice']],
      },
      {
        h: 'Deleting local data',
        p: ['To remove browser preferences, clear Sapira’s site data.'],
      },
    ],
  },
  it: {
    eyebrow: 'SAPIRA / LEGALE',
    title: 'Privacy',
    desc: 'Scopri come Sapira gestisce file locali, preferenze e dati di connessione sul sito e nel player.',
    updated: 'Aggiornata il 5 dicembre 2026',
    updatedIso: '2026-12-05',
    sections: [
      {
        h: 'Sito e download',
        p: ['Il browser ricorda lingua, tema e, se attivata, la scorciatoia per Studio. Al caricamento, la pagina richiede al servizio Sapira le versioni disponibili. Il sito pubblico è ospitato su Cloudflare. I servizi di hosting e download ricevono i normali dati di connessione, inclusi indirizzo IP e informazioni sul browser. Il link a Microsoft Store apre un servizio Microsoft.'],
      },
      {
        h: 'File e preferenze su Android',
        p: [
          'Sapira Player Mobile (org.sapira.mediaplayer) legge la libreria audio e video con il tuo permesso. I selettori Android danno accesso a file, cartelle, testi e sottotitoli scelti. L’app può conservare tale accesso. Le foto vengono modificate sul dispositivo e le esportazioni sono copie salvate nella destinazione scelta. Sapira non carica i file locali sui propri server.',
          'Preferenze, playlist, preferiti e cronologia sono salvati nell’app. L’app Android non usa un account Sapira, SDK di analisi o una libreria cloud gestita dallo sviluppatore. Puoi revocare i permessi o cancellare i dati nelle impostazioni Android. La disinstallazione rimuove i dati locali dell’app. I file esportati e gli eventuali backup di sistema si gestiscono separatamente.',
        ],
      },
      {
        h: 'Player web e microfono',
        p: ['Sapira Web funziona senza account. Audio, video, immagini e sottotitoli selezionati vengono elaborati nel browser. Le posizioni di riproduzione possono essere associate a nome, dimensione e data di modifica del file. Il backup JSON esportato può contenere preferenze, radio preferite, segnalibri e posizioni. L’importazione avviene localmente. In modalità karaoke, con il tuo permesso, il browser analizza localmente il microfono per valutare l’intonazione. L’audio del microfono non viene caricato sul server.'],
      },
      {
        h: 'Radio, streaming e testi',
        p: [
          'La riproduzione online collega il dispositivo al fornitore dello stream. Le ricerche nel catalogo radio possono contattare Radio Browser. Su desktop, la risoluzione facoltativa dei link contatta la piattaforma scelta. Per i testi, Android invia a LRCLIB il titolo e, se disponibili, artista e durata. Desktop può inviare anche l’album. Sapira Web invia termini come titolo e artista. Android blocca il traffico in chiaro.',
          'Nell’edizione Google Play, aprire un link YouTube compatibile nel player integrato collega il dispositivo a Google e YouTube. Questi servizi possono trattare indirizzo IP, informazioni sul dispositivo o browser, cookie e attività di visione. I fornitori esterni hanno proprie procedure di conservazione e cancellazione.',
        ],
        links: [
          ['https://policies.google.com/privacy', 'Google Privacy Policy'],
          ['https://lrclib.net/', 'LRCLIB'],
        ],
      },
      {
        h: 'Sapira Drive',
        p: [
          'Drive salva localmente preselezioni radio, preferiti e posizioni. Se salvi musica per l’ascolto offline, il browser ne conserva copie in IndexedDB. Memorizzare una cartella USB salva il riferimento alla cartella. Per la ripresa possono essere conservati percorso, dimensione, data di modifica e posizione del brano. Puoi rimuovere le copie dalla libreria o usare l’opzione per dimenticare la cartella. Cancellare i dati del sito può eliminare anche quelli di Sapira Web sulla stessa origine.',
          'I rapporti di feedback sono preparati localmente. Se prosegui su GitHub, il testo del rapporto può essere incluso nell’URL inviato a GitHub. Una segnalazione pubblica può essere letta da altre persone.',
        ],
        links: [['/drive/privacy.html#it', 'Informativa di Drive']],
      },
      {
        h: 'Cancellazione dei dati locali',
        p: ['Per eliminare le preferenze dal browser, cancella i dati del sito Sapira.'],
      },
    ],
  },
  ro: {
    eyebrow: 'SAPIRA / LEGAL',
    title: 'Confidențialitate',
    desc: 'Află cum gestionează Sapira fișierele locale, preferințele și datele de conexiune pe site și în player.',
    updated: 'Actualizat la 5 decembrie 2026',
    updatedIso: '2026-12-05',
    sections: [
      {
        h: 'Site și descărcări',
        p: ['Browserul reține limba, tema și, dacă o activezi, scurtătura către Studio. La încărcare, pagina cere lista versiunilor disponibile de la serviciul Sapira. Site-ul public este găzduit pe Cloudflare. Serviciile de găzduire și descărcare primesc datele obișnuite ale conexiunii, inclusiv adresa IP și informații despre browser. Linkul către Microsoft Store deschide un serviciu Microsoft.'],
      },
      {
        h: 'Fișiere și preferințe pe Android',
        p: [
          'Sapira Player Mobile (org.sapira.mediaplayer) citește biblioteca audio și video cu permisiunea ta. Selectoarele Android oferă acces la fișiere, foldere, versuri și subtitrări. Aplicația poate păstra accesul acordat. Fotografiile se editează pe dispozitiv, iar exportul scrie o copie în destinația aleasă. Sapira nu încarcă fișierele tale locale pe serverele sale.',
          'Preferințele, playlisturile, favoritele și istoricul sunt păstrate în aplicație. Aplicația Android nu folosește un cont Sapira, un SDK de analiză sau o bibliotecă în cloud operată de dezvoltator. Poți revoca permisiunile și șterge datele aplicației din setările Android. Dezinstalarea elimină datele locale ale aplicației. Copiile exportate și datele incluse în backupul de sistem, dacă este activat, se gestionează separat.',
        ],
      },
      {
        h: 'Playerul web și microfonul',
        p: ['Sapira Web funcționează fără cont. Fișierele audio, video, imaginile și subtitrările selectate se procesează în browser. Pozițiile de redare pot fi asociate cu numele, dimensiunea și data modificării fișierului. Un backup JSON exportat poate conține preferințe, favorite radio, marcaje și poziții. Importul se face local. În modul karaoke, cu permisiunea ta, browserul analizează local microfonul pentru evaluarea intonației. Sunetul microfonului nu este încărcat pe server.'],
      },
      {
        h: 'Radio, streaming și versuri',
        p: [
          'Redarea online conectează dispozitivul la furnizorul fluxului. Căutarea în catalogul radio poate contacta Radio Browser. Pe desktop, rezolvarea opțională a unui link contactează platforma aleasă. Pentru versuri, Android trimite către LRCLIB titlul și, când sunt disponibile, artistul și durata. Desktop poate trimite și albumul, iar Sapira Web trimite termeni precum titlul și artistul. Android blochează traficul necriptat.',
          'În ediția Google Play, deschiderea unui link YouTube compatibil în playerul încorporat conectează dispozitivul la Google și YouTube. Aceste servicii pot procesa adresa IP, informații despre dispozitiv sau browser, cookie-uri și activitatea de vizionare. Furnizorii externi își stabilesc propriile practici de păstrare și ștergere a datelor.',
        ],
        links: [
          ['https://policies.google.com/privacy', 'Google Privacy Policy'],
          ['https://lrclib.net/', 'LRCLIB'],
        ],
      },
      {
        h: 'Sapira Drive',
        p: [
          'Drive păstrează local presetările radio, favoritele și pozițiile de redare. Dacă salvezi muzică pentru ascultare offline, browserul păstrează copii în IndexedDB. Opțiunea de memorare a unui folder USB păstrează referința la folder; pentru reluare pot fi salvate calea piesei, dimensiunea, data modificării și poziția. Poți elimina copiile din bibliotecă sau folosi opțiunea de uitare a folderului. Ștergerea datelor site-ului poate elimina și datele Sapira Web de pe aceeași origine.',
          'Rapoartele de feedback sunt pregătite local. Dacă alegi să continui către GitHub, textul raportului poate fi inclus în adresa trimisă către GitHub. Un raport publicat ca issue public poate fi citit de alte persoane.',
        ],
        links: [['/drive/privacy.html#ro', 'Detalii despre Drive']],
      },
      {
        h: 'Ștergerea datelor locale',
        p: ['Pentru a elimina preferințele din browser, șterge datele site-ului Sapira.'],
      },
    ],
  },
};
