/**
 * Sapira Media Player — Official Landing Page Controller
 * Configure `githubRepo` (e.g. "your-username/sapira-media-player") or
 * `customDownloadBaseUrl` (e.g. a Cloudflare R2 bucket domain) once published.
 */
const RELEASE_CONFIG = {
  version: '0.1.0',
  githubRepo: 'ValentinBorsan/sapira-media-player',
  customDownloadBaseUrl: 'https://sapira-downloads.afterluma.workers.dev/dl/v0.1.0-photo2',
  androidDownloadBaseUrl: 'https://sapira-downloads.afterluma.workers.dev/dl/v0.1.0-photo2',
  statsApiUrl: 'https://sapira-downloads.afterluma.workers.dev/stats',
  files: {
    macArm64: 'Sapira-Media-Player-0.1.0-arm64.dmg',
    macX64: 'Sapira-Media-Player-0.1.0-x64.dmg',
    winSetup: 'Sapira-Media-Player-Setup-0.1.0-x64.exe',
    winPortable: 'Sapira-Media-Player-Portable-0.1.0-x64.exe',
    linuxAppImage: 'Sapira-Media-Player-0.1.0-x86_64.AppImage',
    linuxDeb: 'Sapira-Media-Player-0.1.0-amd64.deb',
    androidFull: 'Sapira-Media-Player-Full-0.1.0-android.apk',
  },
};

const I18N = {
  ro: {
    navPreview: 'Interfață',
    featureLinkCinema: 'Explorează modul Cinema',
    photoFeatureTitle: 'Vizualizează și editează fotografii',
    photoFeatureDesc: 'Explorează folderele cu miniaturi și detalii pentru fiecare imagine. Sortează fotografiile, salvează-le la Favorite sau pornește o prezentare automată.',
    photoFeatureEdit: 'Decupează, rotește, oglindește și reglează luminozitatea. Compară cu originalul, apoi salvează o copie separată în format PNG, JPG sau WebP.',
    featureLinkAudio: 'Încearcă demonstrația audio',
    featureLinkRadio: 'Explorează interfața radio',
    demoInstrumental: 'PIESĂ INSTRUMENTALĂ ORIGINALĂ',
    demoCueIntro: 'Un semnal prinde contur',
    demoCuePulse: 'Pulsul își găsește ritmul',
    demoCuePrism: 'Lumina se desparte prin prismă',
    demoCueOutro: 'Ecoul se pierde în noapte',
    demoHint: 'Apasă Redare pentru a asculta',
    demoSpectrum: 'Spectru în timp real',
    demoError: 'Sunetul nu a pornit. Apasă din nou Redare.',
    demoPlay: 'Redă piesa demo',
    demoPause: 'Pune piesa pe pauză',
    demoSeek: 'Poziția de redare',
    demoPrevious: 'Secțiunea anterioară',
    demoNext: 'Secțiunea următoare',
    heroSound: 'Sunet animație',
    pauseHero: 'Pauză animație',
    playHero: 'Pornește animația',
    navFeatures: 'Funcții',
    navDownload: 'Descărcare',
    heroTitleLead: "Filme și muzică.",
    heroTitleHighlight: "În ritmul tău.",
    heroSubtitle: "Redă filme, muzică fără pierderi și streamuri live pe macOS, Windows, Linux și Android.",
    ctaDownloadDefault: 'Descarcă Sapira',
    ctaDownloadMac: 'Alege versiunea macOS',
    ctaDownloadWin: 'Obține Sapira din Microsoft Store',
    ctaDownloadLinux: 'Alege versiunea Linux',
    ctaDownloadAndroid: 'Descarcă pentru Android (.apk)',
    ctaPreview: "Explorează interfața",
    checksumsLabel: "Sume de control SHA-256",
    privacyPolicy: "Politică de confidențialitate",
    modeAudio: 'Audio Core & Versuri',
    modeCinema: 'Cinema 4K & Ambilight',
    modeRadio: 'YouTube & 30k+ Radio',
    themeHint: 'Schimbă tema din colțul dreapta-sus pentru a testa culorile Prism HUD',
    mockSubtitle: '„Dincolo de orbită, lumina prismei deschide ultimul portal.”',
    dockPalette: 'Command Palette',
    featuresTitle: "Pentru felul în care privești și asculți.",
    feat1Title: "Formatele tale, într-un singur player",
    feat1Desc: "Redă MKV, MP4, FLAC și alte formate. FFmpeg extinde compatibilitatea cu formate video și audio mai vechi.",
    feat2Title: "Cinema cu Ambilight",
    feat2Desc: "Lumina ambientală urmărește imaginea. Ajustează cadrul și navighează cu subtitrări, capitole și avans cadru cu cadru.",
    feat3Title: "Sunet și versuri sincronizate",
    feat3Desc: "Reglează sunetul cu egalizatorul pe cinci benzi. Urmărește versurile pe măsură ce rulează piesa.",
    feat4Title: "Streamuri și radio live",
    feat4Desc: "Deschide streamuri HLS, descoperă posturi de radio sau folosește yt-dlp pentru linkuri YouTube și SoundCloud.",
    feat5Title: "Control rapid",
    feat5Desc: "Deschide paleta de comenzi din tastatură, folosește mini-playerul și organizează fișierele în playlisturi M3U.",
    shortcutsTitle: "Scurtături desktop",
    scPlay: 'Redare / Pauză',
    scPalette: 'Command Palette',
    scStream: 'Stream / YouTube / Radio',
    scAmbilight: 'Comută GPU Ambilight',
    scLyrics: 'Versuri sincronizate',
    scSleep: 'Sleep Timer cu fade-out',
    scMini: 'Mod Mini-Player',
    scLoop: 'Buclă A–B',
    scFrame: 'Pas cadru înapoi / înainte',
    scRotate: 'Rotește video 90°',
    scPip: 'Picture-in-Picture / Captură',
    scVol: 'Volum până la 200% Boost',
    downloadTitle: "Descarcă Sapira",
    downloadSub: "Alege versiunea pentru macOS, Windows, Linux sau Android.",
    downloadsTotalLabel: "descărcări totale",
    downloadRecommended: "Pentru dispozitivul tău",
    downloadsOsSuffix: "descărcări",
    macDesc: 'Optimizat nativ pentru Apple Silicon (M1–M4) și procesoare Intel.',
    macGatekeeperNote: 'Prima rulare pe macOS (build open-source nesemnat Apple):',
    winDesc: 'Instalează din Microsoft Store sau descarcă direct instalatorul ori versiunea portabilă.',
    winStore: 'Obține Sapira Media Player din Microsoft Store',
    optionalToolsNote: 'Opțional (pentru linkuri YouTube & transcodare AC3/DTS):',
    linuxDesc: 'AppImage universal pentru orice distribuție și pachet nativ .deb pentru Ubuntu, Debian & Mint.',
    linuxInstallNote: 'Fă executabil fișierul AppImage (suport Wayland & VA-API activ):',
    androidDesc: 'APK nativ Kotlin + Media3 cu redare în fundal, MKV/FLAC și YouTube 1080p fără reclame.',
    androidFullBtn: 'Sapira Full (.apk)',
    androidFullSub: 'ARM64 / Universal · YouTube 1080p & Fundal',
    androidPlayBtn: 'Google Play Store',
    androidPlaySub: 'În curând · Ediția oficială Play',
    androidInstallNote: 'APK semnat RSA-4096 · Poți trimite linkuri direct prin Share din YouTube către Sapira Full.',
    footerLicense: 'Licență MIT Open-Source',
    footerProduct: 'Produs',
    footerResources: 'Resurse',
    footerReleases: 'Versiuni',
    footerBackToTop: 'Înapoi sus',
    navAndroid: "Android",
    skipLink: "Sari la conținut",
    heroKicker: "PLAYER MEDIA OPEN-SOURCE",
    heroNote: "Gratuit sub licența MIT. Fără cont sau telemetrie.",
    specCinema: "Cinema 4K",
    specAudio: "Audio fără pierderi",
    specLight: "Ambilight GPU",
    specOpen: "MIT · fără telemetrie",
    eyebrowPreview: "Interfață",
    eyebrowFeatures: "Playerul",
    eyebrowAndroid: "În mișcare",
    eyebrowDownload: "Descarcă",
    footerLine: "Un player liniștit pentru filme, muzică fără pierderi și radio live.",
    previewTitle: "Descoperă playerul.",
    previewIntro: "Explorează interfața desktop în această demonstrație interactivă.",
    showShortcuts: "Vezi comenzile rapide",
    androidTitle: "Sapira pe Android.",
    androidPrismPlay: "Redă animația prismei",
    androidIntro: "Ia biblioteca cu tine. Reia un film de unde ai rămas, folosește gesturile în ecran complet sau ascultă cu ecranul blocat.",
    androidSource: "Explorează proiectul Android",
    installHelp: "Note de instalare",
    copy: "Copiază",
    copied: "Copiat!",
    copyFailed: "Copiază manual",
  },
  en: {
    navPreview: 'Interface',
    featureLinkCinema: 'Explore Cinema mode',
    photoFeatureTitle: 'View and edit photos',
    photoFeatureDesc: 'Browse folders with thumbnails and image details. Sort photos, save favorites, or play a slideshow.',
    photoFeatureEdit: 'Crop, rotate, mirror and adjust brightness. Compare with the original, then export a separate copy as PNG, JPG or WebP.',
    featureLinkAudio: 'Try the audio demo',
    featureLinkRadio: 'Explore the radio interface',
    demoInstrumental: 'ORIGINAL INSTRUMENTAL',
    demoCueIntro: 'A quiet signal emerges',
    demoCuePulse: 'The pulse finds its rhythm',
    demoCuePrism: 'Light splits through the prism',
    demoCueOutro: 'The echo fades into the night',
    demoHint: 'Press play to hear the demo',
    demoSpectrum: 'Live spectrum',
    demoError: 'Audio could not start. Try pressing play again.',
    demoPlay: 'Play demo',
    demoPause: 'Pause demo',
    demoSeek: 'Playback position',
    demoPrevious: 'Previous section',
    demoNext: 'Next section',
    heroSound: 'Animation sound',
    pauseHero: 'Pause animation',
    playHero: 'Play animation',
    navFeatures: 'Features',
    navDownload: 'Download',
    heroTitleLead: "Your media.",
    heroTitleHighlight: "In its element.",
    heroSubtitle: "An open-source player for films, lossless music and live streams on macOS, Windows, Linux and Android.",
    ctaDownloadDefault: 'Download Sapira',
    ctaDownloadMac: 'Choose macOS build',
    ctaDownloadWin: 'Get Sapira from Microsoft Store',
    ctaDownloadLinux: 'Choose Linux build',
    ctaDownloadAndroid: 'Download for Android (.apk)',
    ctaPreview: "Explore the interface",
    checksumsLabel: "SHA-256 checksums",
    privacyPolicy: "Privacy Policy",
    modeAudio: 'Audio Core & Lyrics',
    modeCinema: '4K Cinema & Ambilight',
    modeRadio: 'YouTube & 30k+ Radio',
    themeHint: 'Switch themes in the top-right bar to preview live Prism HUD palettes',
    mockSubtitle: '“Beyond the orbit, prism light unlocks the final horizon.”',
    dockPalette: 'Command Palette',
    featuresTitle: "Made for the way you watch and listen.",
    feat1Title: "Your formats, one player",
    feat1Desc: "Play MKV, MP4, FLAC and more. FFmpeg extends compatibility with legacy video and audio formats.",
    feat2Title: "Cinema with Ambilight",
    feat2Desc: "Ambient light follows the picture. Adjust the frame and explore films with subtitles, chapters and frame-by-frame playback.",
    feat3Title: "Sound and synced lyrics",
    feat3Desc: "Fine-tune your sound with the five-band equalizer. Follow the lyrics as the song plays.",
    feat4Title: "Streams and live radio",
    feat4Desc: "Open HLS streams, discover radio stations or use yt-dlp with YouTube and SoundCloud links.",
    feat5Title: "Keep playback within reach",
    feat5Desc: "Open the command palette from your keyboard, switch to the mini-player and organize files in M3U playlists.",
    shortcutsTitle: "Desktop shortcuts",
    scPlay: 'Play / Pause',
    scPalette: 'Command Palette',
    scStream: 'Stream / YouTube / Radio',
    scAmbilight: 'Toggle GPU Ambilight',
    scLyrics: 'Synchronized Lyrics',
    scSleep: 'Sleep Timer with fade-out',
    scMini: 'Mini-Player Mode',
    scLoop: 'A–B Segment Loop',
    scFrame: 'Frame Step Back / Forward',
    scRotate: 'Rotate Video 90°',
    scPip: 'Picture-in-Picture / Screenshot',
    scVol: 'Volume up to 200% Boost',
    downloadTitle: "Download Sapira",
    downloadSub: "Choose the build for macOS, Windows, Linux, or Android.",
    downloadsTotalLabel: "total downloads",
    downloadRecommended: "For your device",
    downloadsOsSuffix: "downloads",
    macDesc: 'Natively compiled for Apple Silicon (M1–M4) and Intel Macs.',
    macGatekeeperNote: 'First launch on macOS (unsigned open-source build):',
    winDesc: 'Install from Microsoft Store or download the standalone installer or portable edition.',
    winStore: 'Get Sapira Media Player from the Microsoft Store',
    optionalToolsNote: 'Optional power tools (for YouTube links & AC3/DTS remux):',
    linuxDesc: 'Universal AppImage for any distro and native .deb package for Ubuntu, Debian & Mint.',
    linuxInstallNote: 'Make AppImage executable (Wayland & VA-API enabled):',
    androidDesc: 'Native Kotlin + Media3 APK with background play, MKV/FLAC and ad-free 1080p YouTube.',
    androidFullBtn: 'Sapira Full (.apk)',
    androidFullSub: 'ARM64 / Universal · YouTube 1080p & Background',
    androidPlayBtn: 'Google Play Store',
    androidPlaySub: 'Coming soon · Official Play edition',
    androidInstallNote: 'Signed RSA-4096 release APK · Share links directly from YouTube to Sapira Full.',
    footerLicense: 'MIT Open-Source License',
    footerProduct: 'Product',
    footerResources: 'Resources',
    footerReleases: 'Releases',
    footerBackToTop: 'Back to top',
    navAndroid: "Android",
    skipLink: "Skip to content",
    heroKicker: "OPEN-SOURCE MEDIA PLAYER",
    heroNote: "Free under the MIT license. No account or telemetry.",
    specCinema: "4K cinema",
    specAudio: "Lossless audio",
    specLight: "GPU Ambilight",
    specOpen: "MIT · no telemetry",
    eyebrowPreview: "Interface",
    eyebrowFeatures: "The player",
    eyebrowAndroid: "On the go",
    eyebrowDownload: "Get Sapira",
    footerLine: "A quiet player for films, lossless music, and live radio.",
    previewTitle: "Meet the player.",
    previewIntro: "Explore the desktop interface in this interactive preview.",
    showShortcuts: "View keyboard shortcuts",
    androidTitle: "Sapira on Android.",
    androidPrismPlay: "Play prism animation",
    androidIntro: "Play your library on the go. Resume a film where you left off, use fullscreen gestures, or keep listening with the screen locked.",
    androidSource: "Explore the Android project",
    installHelp: "Installation notes",
    copy: "Copy",
    copied: "Copied!",
    copyFailed: "Copy manually",
  },
};

const THEME_COLORS = {
  sapphire: ['#a855f7', '#38bdf8'],
  violet: ['#ec4899', '#818cf8'],
  emerald: ['#059669', '#5eead4'],
  amber: ['#ea580c', '#fde047'],
  monochrome: ['#94a3b8', '#ffffff'],
};

(function initSapiraLanding() {
  let currentLang = (localStorage.getItem('sapira.landing.lang') || 'en') === 'ro' ? 'ro' : 'en';
  let currentTheme = localStorage.getItem('sapira.landing.theme') || 'sapphire';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.hero-inner');
  const heroMotionToggle = document.getElementById('hero-motion-toggle');

  function updateHeroMotionLabel() {
    if (!hero || !heroMotionToggle) return;
    const dict = I18N[currentLang];
    heroMotionToggle.hidden = reducedMotion.matches;
    heroMotionToggle.textContent = hero.hasAttribute('data-motion-paused') ? dict.playHero : dict.pauseHero;
  }

  if (hero && heroMotionToggle) {
    heroMotionToggle.addEventListener('click', () => {
      hero.toggleAttribute('data-motion-paused');
      updateHeroMotionLabel();
    });
    reducedMotion.addEventListener('change', updateHeroMotionLabel);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        hero.toggleAttribute('data-motion-offscreen', !entry.isIntersecting);
      });
      observer.observe(hero);
    }
  }


  const detectedOs = (() => {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('android')) return 'android';
    if (/iphone|ipad|ipod/.test(ua)) return 'other';
    if (ua.includes('win')) return 'windows';
    if (ua.includes('mac')) return 'mac';
    if (ua.includes('linux')) return 'linux';
    return 'other';
  })();

  function applyTheme(theme) {
    if (!THEME_COLORS[theme]) theme = 'sapphire';
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sapira.landing.theme', theme);
    if (spectrumFrame === null) renderSpectrum();
    document.querySelectorAll('.theme-dot').forEach((btn) => {
      const active = btn.getAttribute('data-set-theme') === theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function applyLanguage(lang) {
    currentLang = lang === 'en' ? 'en' : 'ro';
    document.documentElement.lang = currentLang;
    updateHeroMotionLabel();
    updatePreviewControls();
    localStorage.setItem('sapira.landing.lang', currentLang);
    const dict = I18N[currentLang];

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && dict[key]) {
        el.textContent = dict[key];
      }
    });

    const primaryLabel = document.getElementById('primary-download-label');
    if (primaryLabel) {
      if (detectedOs === 'mac') primaryLabel.textContent = dict.ctaDownloadMac;
      else if (detectedOs === 'windows') primaryLabel.textContent = dict.ctaDownloadWin;
      else if (detectedOs === 'linux') primaryLabel.textContent = dict.ctaDownloadLinux;
      else if (detectedOs === 'android') primaryLabel.textContent = dict.ctaDownloadAndroid;
      else primaryLabel.textContent = dict.ctaDownloadDefault;
    }

    renderDownloadCounts();

    const langBtn = document.getElementById('lang-toggle');
    if (langBtn) {
      langBtn.textContent = currentLang === 'ro' ? 'RO · EN' : 'EN · RO';
    }
  }

  function wireDownloadLinks() {
    const base = RELEASE_CONFIG.customDownloadBaseUrl.replace(/\/$/, '');
    const repo = RELEASE_CONFIG.githubRepo.trim();
    const ghBase = repo ? `https://github.com/${repo}` : '';

    const buildUrl = (fileName, downloadBase = base) => {
      if (downloadBase) return `${downloadBase}/${fileName}`;
      if (ghBase) return `${ghBase}/releases/latest/download/${fileName}`;
      return '#download';
    };

    const macArm = document.getElementById('dl-mac-arm64');
    const macX64 = document.getElementById('dl-mac-x64');
    const winSetup = document.getElementById('dl-win-setup');
    const winPort = document.getElementById('dl-win-portable');
    const linuxAppImage = document.getElementById('dl-linux-appimage');
    const linuxDeb = document.getElementById('dl-linux-deb');
    const androidFull = document.getElementById('dl-android-full');
    const androidHero = document.getElementById('dl-android-hero');
    const primaryCta = document.getElementById('primary-download-btn');

    if (macArm) macArm.href = buildUrl(RELEASE_CONFIG.files.macArm64);
    if (macX64) macX64.href = buildUrl(RELEASE_CONFIG.files.macX64);
    if (winSetup) winSetup.href = buildUrl(RELEASE_CONFIG.files.winSetup);
    if (winPort) winPort.href = buildUrl(RELEASE_CONFIG.files.winPortable);
    if (linuxAppImage) linuxAppImage.href = buildUrl(RELEASE_CONFIG.files.linuxAppImage);
    if (linuxDeb) linuxDeb.href = buildUrl(RELEASE_CONFIG.files.linuxDeb);
    if (androidFull) androidFull.href = buildUrl(RELEASE_CONFIG.files.androidFull, RELEASE_CONFIG.androidDownloadBaseUrl);
    if (androidHero) androidHero.href = buildUrl(RELEASE_CONFIG.files.androidFull, RELEASE_CONFIG.androidDownloadBaseUrl);

    if (detectedOs === 'mac') {
      document.getElementById('card-mac')?.classList.add('recommended');
      if (primaryCta) primaryCta.href = '#card-mac';
    } else if (detectedOs === 'windows') {
      document.getElementById('card-win')?.classList.add('recommended');
      if (primaryCta) primaryCta.href = document.getElementById('dl-win-store')?.href ?? '#card-win';
    } else if (detectedOs === 'linux') {
      document.getElementById('card-linux')?.classList.add('recommended');
      if (primaryCta) primaryCta.href = '#card-linux';
    } else if (detectedOs === 'android') {
      document.getElementById('card-android')?.classList.add('recommended');
      if (primaryCta) primaryCta.href = RELEASE_CONFIG.androidDownloadBaseUrl || ghBase ? buildUrl(RELEASE_CONFIG.files.androidFull, RELEASE_CONFIG.androidDownloadBaseUrl) : '#card-android';
    }

    if (ghBase) {
      ['github-nav-link', 'github-footer-link'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.href = ghBase;
      });
      const rel = document.getElementById('releases-footer-link');
      if (rel) rel.href = `${ghBase}/releases`;

      // Automatically fetch latest GitHub Release asset URLs when no custom R2 CDN base is set
      if (!base) {
        fetch(`https://api.github.com/repos/${repo}/releases/latest`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!data || !Array.isArray(data.assets)) return;
            const findAsset = (suffix) =>
              data.assets.find((a) => typeof a.name === 'string' && a.name.endsWith(suffix))
                ?.browser_download_url;
            const armUrl = findAsset('arm64.dmg');
            const x64Url = findAsset('x64.dmg');
            const setupUrl = data.assets.find((a) => /Setup.*\.exe$/i.test(a.name))?.browser_download_url;
            const portUrl = data.assets.find((a) => /Portable.*\.exe$/i.test(a.name))?.browser_download_url;

            if (armUrl && macArm) macArm.href = armUrl;
            if (x64Url && macX64) macX64.href = x64Url;
            if (setupUrl && winSetup) winSetup.href = setupUrl;
            if (portUrl && winPort) winPort.href = portUrl;
          })
          .catch(() => {});
      }
    }
  }

  // Theme buttons
  document.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.getAttribute('data-set-theme'));
    });
  });

  // Language switch
  document.getElementById('lang-toggle')?.addEventListener('click', () => {
    applyLanguage(currentLang === 'ro' ? 'en' : 'ro');
  });

  // Showcase mode tabs
  const codecBadge = document.getElementById('mock-codec-badge');
  const ambilightHalo = document.getElementById('ambilight-halo');
  const modeTabs = [...document.querySelectorAll('.mode-tab')];
  modeTabs.forEach((tab, index) => {
    tab.addEventListener('keydown', (event) => {
      const target = {
        ArrowLeft: (index - 1 + modeTabs.length) % modeTabs.length,
        ArrowRight: (index + 1) % modeTabs.length,
        Home: 0,
        End: modeTabs.length - 1,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      modeTabs[target].focus();
      modeTabs[target].click();
    });
    tab.addEventListener('click', () => {
      const mode = tab.getAttribute('data-mode');
      modeTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
        t.tabIndex = active ? 0 : -1;
      });
      document.querySelectorAll('.stage-panel').forEach((panel) => {
        const active = panel.getAttribute('data-panel') === mode;
        panel.classList.toggle('active', active);
        panel.hidden = !active;
      });
      if (previewDock) previewDock.hidden = mode !== 'audio';
      if (mode !== 'audio') previewAudio?.pause();
      if (codecBadge) {
        codecBadge.textContent =
          mode === 'cinema'
            ? 'MKV · HEVC 4K HDR · 24 FPS'
            : mode === 'radio'
              ? 'HLS / ICECAST · 256 KBPS LIVE'
              : 'MP3 · STEREO';
      }
      if (ambilightHalo) {
        ambilightHalo.classList.toggle('cinema-boost', mode === 'cinema');
      }
    });
  });

  document.querySelectorAll('[data-preview-mode]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      modeTabs.find(tab => tab.dataset.mode === link.dataset.previewMode)?.click();
    });
  });
  document.querySelector('[data-open-shortcuts]')?.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const shortcuts = document.querySelector('.shortcut-disclosure');
    if (shortcuts) shortcuts.open = true;
  });

  const androidVisual = document.querySelector('.android-visual');
  const androidPrismButton = androidVisual?.querySelector('.android-prism-button');
  androidPrismButton?.addEventListener('click', () => {
    const expanded = androidVisual.classList.toggle('android-visual--zoomed');
    androidPrismButton.setAttribute('aria-pressed', String(expanded));
  });
  if (androidVisual && 'IntersectionObserver' in window && !reducedMotion.matches) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      androidVisual.classList.add('android-visual--entered');
      observer.disconnect();
    }, { threshold: 0.25 });
    observer.observe(androidVisual);
  }

  const previewDock = document.getElementById('preview-audio-controls');
  const previewAudio = document.getElementById('preview-audio');
  const playBtn = document.getElementById('mock-play-btn');
  const seek = document.getElementById('preview-seek');
  const previous = document.getElementById('preview-previous');
  const next = document.getElementById('preview-next');
  const previewTime = document.getElementById('preview-time');
  const previewDuration = document.getElementById('preview-duration');
  const previewError = document.getElementById('preview-audio-error');
  const lyricLines = [...document.querySelectorAll('#panel-audio .lyric-line')];
  const cues = [0, 8 * 60 / 104, 16 * 60 / 104, 24 * 60 / 104];
  const heroSound = document.getElementById('hero-sound-toggle');
  let audioContext;
  let analyser;
  let frequencyData;
  let spectrumFrame = null;

  function formatPreviewTime(time) {
    const seconds = Math.floor(time || 0);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function updatePreviewControls() {
    if (!previewAudio || !playBtn) return;
    const dict = I18N[currentLang];
    const playing = !previewAudio.paused && !previewAudio.ended;
    playBtn.textContent = playing ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', playing ? dict.demoPause : dict.demoPlay);
    seek?.setAttribute('aria-label', dict.demoSeek);
    previous?.setAttribute('aria-label', dict.demoPrevious);
    next?.setAttribute('aria-label', dict.demoNext);
  }

  function updatePreviewPosition() {
    if (!previewAudio || !seek) return;
    const { currentTime, duration } = previewAudio;
    const active = cues.reduce((index, cue, i) => currentTime >= cue ? i : index, 0);
    const ready = Number.isFinite(duration) && duration > 0;
    seek.disabled = !ready;
    if (ready) seek.max = String(duration);
    seek.value = String(currentTime);
    seek.setAttribute('aria-valuetext', formatPreviewTime(currentTime));
    if (previewTime) previewTime.textContent = formatPreviewTime(currentTime);
    if (previewDuration && ready) previewDuration.textContent = formatPreviewTime(duration);
    if (previous) previous.disabled = !ready || (active === 0 && currentTime < 1);
    if (next) next.disabled = !ready || active === cues.length - 1;
    lyricLines.forEach((line, i) => {
      line.classList.toggle('active', i === active);
      line.classList.toggle('past', i < active);
      if (i === active) line.setAttribute('aria-current', 'true');
      else line.removeAttribute('aria-current');
    });
  }

  if (previewAudio && playBtn) {
    playBtn.addEventListener('click', async () => {
      if (!previewAudio.paused) {
        previewAudio.pause();
        return;
      }
      if (previewError) previewError.hidden = true;
      try {
        if (heroSound?.getAttribute('aria-pressed') === 'true') heroSound.click();
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext && !audioContext) {
          audioContext = new AudioContext();
          analyser = audioContext.createAnalyser();
          analyser.fftSize = 2048;
          analyser.smoothingTimeConstant = 0.72;
          frequencyData = new Uint8Array(analyser.frequencyBinCount);
          audioContext.createMediaElementSource(previewAudio).connect(analyser);
          analyser.connect(audioContext.destination);
        }
        if (previewAudio.ended) previewAudio.currentTime = 0;
        await Promise.all([audioContext?.resume(), previewAudio.play()]);
      } catch {
        if (previewAudio.paused && previewError) previewError.hidden = false;
      }
    });
    seek?.addEventListener('input', () => { previewAudio.currentTime = Number(seek.value); });
    previous?.addEventListener('click', () => {
      previewAudio.currentTime = cues.filter(cue => cue < previewAudio.currentTime - 0.75).at(-1) ?? 0;
    });
    next?.addEventListener('click', () => {
      previewAudio.currentTime = cues.find(cue => cue > previewAudio.currentTime + 0.01) ?? previewAudio.currentTime;
    });
    ['loadedmetadata', 'timeupdate', 'seeked'].forEach(event => previewAudio.addEventListener(event, updatePreviewPosition));
    ['play', 'pause', 'ended'].forEach(event => previewAudio.addEventListener(event, () => {
      updatePreviewControls();
      if (spectrumFrame === null) renderSpectrum();
    }));
    heroSound?.addEventListener('click', () => {
      if (heroSound.getAttribute('aria-pressed') === 'true') previewAudio.pause();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) previewAudio.pause();
    });
  }

  // Copy CLI helper buttons
  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cmd = btn.getAttribute('data-copy');
      if (!cmd) return;
      try {
        await navigator.clipboard.writeText(cmd);
        btn.textContent = I18N[currentLang].copied;
      } catch {
        btn.textContent = I18N[currentLang].copyFailed;
      }
      setTimeout(() => { btn.textContent = I18N[currentLang].copy; }, 1400);
    });
  });

  // Animated Radial Spectrum Canvas in Audio Core preview
  const canvas = document.getElementById('spectrum-canvas');
  const ctx = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;


  function renderSpectrum() {
    spectrumFrame = null;
    const active = analyser && previewAudio && !previewAudio.paused && !reducedMotion.matches;
    if (active) analyser.getByteFrequencyData(frequencyData);
    if (ctx && canvas instanceof HTMLCanvasElement) {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      const [c1, c2] = THEME_COLORS[currentTheme] || THEME_COLORS.sapphire;
      const grad = ctx.createLinearGradient(40, 40, w - 40, h - 40);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, c2);

      const bars = 64;
      const innerR = 92;

      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';

      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const mirrored = Math.min(i, bars - i) / (bars / 2);
        const bin = Math.round(2 * 155 ** mirrored);
        const wave = active ? (frequencyData[bin] / 255) ** 1.35 : 0.06;
        const len = 8 + Math.max(2, wave * 34);
        const x1 = cx + Math.cos(angle) * innerR;
        const y1 = cy + Math.sin(angle) * innerR;
        const x2 = cx + Math.cos(angle) * (innerR + len);
        const y2 = cy + Math.sin(angle) * (innerR + len);

        ctx.globalAlpha = 0.42 + wave * 0.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (active) spectrumFrame = requestAnimationFrame(renderSpectrum);
  }

  reducedMotion.addEventListener('change', () => {
    if (spectrumFrame === null) renderSpectrum();
  });

  let downloadStats = null;

  function classifyAssetPlatform(name) {
    const lower = String(name || '').toLowerCase();
    if (lower.endsWith('.dmg')) return 'mac';
    if (lower.endsWith('.exe')) return 'windows';
    if (lower.endsWith('.apk')) return 'android';
    if (lower.endsWith('.appimage') || lower.endsWith('.deb') || lower.endsWith('.rpm')) return 'linux';
    return null;
  }

  function renderDownloadCounts() {
    if (!downloadStats) return;
    const dict = I18N[currentLang];
    const fmt = new Intl.NumberFormat(currentLang === 'ro' ? 'ro-RO' : 'en-US');

    const pill = document.getElementById('download-stats-pill');
    const totalVal = document.getElementById('download-total-value');
    const totalLbl = document.getElementById('download-total-label');
    if (pill && totalVal && totalLbl) {
      totalVal.textContent = fmt.format(downloadStats.total || 0);
      totalLbl.textContent = dict.downloadsTotalLabel;
      pill.hidden = false;
    }

    const byPlat = downloadStats.byPlatform || {};
    document.querySelectorAll('[data-os-count]').forEach((badge) => {
      const osKey = badge.getAttribute('data-os-count');
      const count = osKey ? Number(byPlat[osKey]) || 0 : 0;
      if (count > 0) {
        badge.textContent = `${fmt.format(count)} ${dict.downloadsOsSuffix}`;
        badge.hidden = false;
      } else {
        badge.hidden = true;
      }
    });
  }

  async function loadDownloadStats() {
    try {
      if (RELEASE_CONFIG.statsApiUrl) {
        const res = await fetch(RELEASE_CONFIG.statsApiUrl);
        if (res.ok) {
          downloadStats = await res.json();
          renderDownloadCounts();
          return;
        }
      }
    } catch {
      // Fallback to GitHub Releases API below
    }

    const repo = RELEASE_CONFIG.githubRepo.trim();
    if (!repo) return;
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=20`);
      if (!res.ok) return;
      const releases = await res.json();
      if (!Array.isArray(releases)) return;
      const byPlatform = { mac: 0, windows: 0, linux: 0, android: 0 };
      let total = 0;
      for (const rel of releases) {
        if (!Array.isArray(rel.assets)) continue;
        for (const asset of rel.assets) {
          const plat = classifyAssetPlatform(asset.name);
          const cnt = Number(asset.download_count) || 0;
          if (plat) {
            byPlatform[plat] += cnt;
            total += cnt;
          }
        }
      }
      downloadStats = { total, byPlatform };
      renderDownloadCounts();
    } catch {
      // Silent if offline
    }
  }

  // Optimistic live increment when clicking a direct package download link
  document.addEventListener('click', (e) => {
    const anchor = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    if (href.startsWith('#')) return;
    const plat = classifyAssetPlatform(href.split('?')[0]);
    if (!plat) return;
    if (!downloadStats) {
      downloadStats = { total: 0, byPlatform: { mac: 0, windows: 0, linux: 0, android: 0 } };
    }
    downloadStats.total = (Number(downloadStats.total) || 0) + 1;
    downloadStats.byPlatform[plat] = (Number(downloadStats.byPlatform[plat]) || 0) + 1;
    renderDownloadCounts();
  });

  applyTheme(currentTheme);
  applyLanguage(currentLang);
  wireDownloadLinks();
  loadDownloadStats();
  updatePreviewPosition();
})();
