package org.sapira.mediaplayer.model

import android.net.Uri
import androidx.compose.ui.graphics.Color

enum class MediaKind {
    AUDIO,
    VIDEO
}

data class SapiraTrack(
    val id: String,
    val uri: Uri,
    val title: String,
    val artist: String = "",
    val album: String = "",
    val durationMs: Long = 0L,
    val sizeBytes: Long = 0L,
    val ext: String = "",
    val kind: MediaKind = MediaKind.AUDIO,
    val artworkUri: Uri? = null,
    val folder: String = "",
    val isRemote: Boolean = false,
    val secondaryAudioUrl: String? = null,
    val mimeType: String? = null,
    val dashManifestXml: String? = null,
    val sourceUrl: String? = null,
    val isJamendo: Boolean = false,
    val jamendoPageUrl: String? = null,
    val jamendoLicenseUrl: String? = null
)

data class LyricLine(
    val timeMs: Long,
    val text: String
)

data class ParsedLyrics(
    val lines: List<LyricLine>,
    val synced: Boolean,
    val sourceLabel: String
)

enum class SapiraTheme(
    val id: String,
    val label: String,
    val c0: Color,
    val c1: Color,
    val c2: Color,
    val wash: Color,
    val art: Color
) {
    SAPPHIRE(
        id = "sapphire",
        label = "Sapphire",
        c0 = Color(0xFFABC9FF),
        c1 = Color(0xFF93C5FD),
        c2 = Color(0xFF6366F1),
        wash = Color(0xFF292448),
        art = Color(0xFF243469)
    ),
    VIOLET(
        id = "violet",
        label = "Violet",
        c0 = Color(0xFFE3B4FF),
        c1 = Color(0xFFD8B4FE),
        c2 = Color(0xFFA855F7),
        wash = Color(0xFF382049),
        art = Color(0xFF43265D)
    ),
    EMERALD(
        id = "emerald",
        label = "Emerald",
        c0 = Color(0xFF83F2CA),
        c1 = Color(0xFF5EEAD4),
        c2 = Color(0xFF14B8A6),
        wash = Color(0xFF163A33),
        art = Color(0xFF194739)
    ),
    AMBER(
        id = "amber",
        label = "Amber",
        c0 = Color(0xFFFFD18C),
        c1 = Color(0xFFFDE047),
        c2 = Color(0xFFF59E0B),
        wash = Color(0xFF422C1A),
        art = Color(0xFF513819)
    ),
    MONOCHROME(
        id = "monochrome",
        label = "Monochrome",
        c0 = Color(0xFFE1E7EF),
        c1 = Color(0xFFFFFFFF),
        c2 = Color(0xFF94A3B8),
        wash = Color(0xFF282D36),
        art = Color(0xFF343941)
    ),
    SOLARIS(
        id = "solaris",
        label = "Solaris",
        c0 = Color(0xFFF4A261),
        c1 = Color(0xFFC084FC),
        c2 = Color(0xFF9333EA),
        wash = Color(0xFF2E1530),
        art = Color(0xFF3B1D4A)
    );

    companion object {
        fun fromId(id: String?): SapiraTheme = when (id) {
            "amethyst" -> VIOLET
            else -> entries.find { it.id == id } ?: SAPPHIRE
        }
    }
}

enum class SapiraLanguage(val code: String, val label: String) {
    EN("en", "English"),
    RO("ro", "Română"),
    IT("it", "Italiano");

    companion object {
        fun fromCode(code: String?): SapiraLanguage = entries.find { it.code == code } ?: EN
    }
}

enum class RadioGenre(val id: String, val rbTag: String, val en: String, val ro: String, val it: String) {
    ALL("all", "", "All", "Toate", "Tutti"),
    NEWS("news", "news", "Public & News", "Știri & Public", "Pubbliche & News"),
    POP("pop", "pop", "Pop & Hits", "Pop & Hits", "Pop & Hit"),
    ROCK("rock", "rock", "Rock & Indie", "Rock & Indie", "Rock & Indie"),
    JAZZ("jazz", "jazz", "Jazz", "Jazz", "Jazz"),
    CLASSICAL("classical", "classical", "Classical", "Clasică", "Classica"),
    DANCE("dance", "dance", "Dance & Club", "Dance & Club", "Dance & Club"),
    CHILL("chill", "chillout", "Chill & Ambient", "Chill & Ambient", "Chill & Ambient");

    fun label(lang: SapiraLanguage): String = when (lang) {
        SapiraLanguage.EN -> en
        SapiraLanguage.RO -> ro
        SapiraLanguage.IT -> it
    }
}

data class RadioStation(
    val id: String,
    val name: String,
    val url: String,
    val country: String = "",
    val subtitle: String = "",
    val codec: String = "",
    val bitrate: Int = 0,
    val faviconUrl: String? = null,
    val homepageUrl: String? = null,
    val badge: String = ""
)

data class SapiraStrings(
    val stageTab: String,
    val libraryTab: String,
    val queueTab: String,
    val settingsTitle: String,
    val musicMode: String,
    val radioMode: String,
    val emptyEyebrow: String,
    val emptyTitle: String,
    val emptySubtitle: String,
    val openFiles: String,
    val openStream: String,
    val liveRadioTab: String,
    val urlStreamTab: String,
    val favoritesTab: String,
    val allCountries: String,
    val countryLabel: String,
    val curatedBroadcasters: String,
    val liveDirectory: String,
    val searchStationHint: String,
    val noStationsFound: String,
    val noFavoritesYet: String,
    val radioLegalNote: String,
    val enterFullscreen: String,
    val exitFullscreen: String,
    val libraryTitleSort: String,
    val libraryArtistSort: String,
    val libraryAlbumGroup: String,
    val libraryFolderGroup: String,
    val unknownGroup: String,
    val lockControls: String,
    val unlockControls: String,
    val savedPlaylists: String,
    val saveQueue: String,
    val playlistName: String,
    val deletePlaylist: String,
    val reorderTrack: String,
    val savePlaylist: String,
    val subtitleDelay: String,
    val resumePlayback: String,
    val startOver: String,
    val trackPicker: String,
    val videoQuality: String,
    val audioTracks: String,
    val subtitleTracks: String,
    val automaticTrack: String,
    val subtitlesOff: String,
    val openSubtitleFile: String,
    val unsupportedSubtitleFile: String,
    val scanLibrary: String,
    val grantPermission: String,
    val permissionHint: String,
    val searchPlaceholder: String,
    val allFilter: String,
    val audioFilter: String,
    val videoFilter: String,
    val lyricsLabel: String,
    val fetchOnline: String,
    val loadLrc: String,
    val noLyricsYet: String,
    val equalizerLabel: String,
    val loudnessBoost: String,
    val sleepTimer: String,
    val themeLabel: String,
    val languageLabel: String,
    val queueEmpty: String,
    val clearQueue: String,
    val streamDialogTitle: String,
    val streamUrlHint: String,
    val streamAudioOnly: String,
    val resolvingStream: String,
    val youtubeEmbedNote: String,
    val invalidStreamUrl: String,
    val playNow: String,
    val cancel: String,
    val signalActive: String,
    val signalStandby: String
)

object SapiraI18n {
    private val EN = SapiraStrings(
        stageTab = "Stage",
        libraryTab = "Library",
        queueTab = "Queue",
        settingsTitle = "Studio & Audio FX",
        musicMode = "Music",
        radioMode = "Radio",
        emptyEyebrow = "SAPIRA · AURORA GLASS",
        emptyTitle = "What shall we play?",
        emptySubtitle = "Open local audio or cinema files, explore your device library, or tune into verified live radio stations from around the world.",
        openFiles = "Open",
        openStream = "Live Radio & URL",
        liveRadioTab = "Live Radio",
        urlStreamTab = "URL / Stream",
        favoritesTab = "Saved",
        allCountries = "🌍 All countries (Global Top)",
        countryLabel = "Country",
        curatedBroadcasters = "Official Public & National Broadcasters",
        liveDirectory = "Verified Radio Browser Directory",
        searchStationHint = "Search station by name…",
        noStationsFound = "No stations found. Try another country, genre, or keyword.",
        noFavoritesYet = "No saved stations yet. Tap ★ next to any station to keep it here.",
        radioLegalNote = "Streams play directly from each broadcaster’s public free-to-air feed (no hosting, rebroadcasting, or recording).",
        enterFullscreen = "Enter fullscreen",
        exitFullscreen = "Exit fullscreen",
        libraryTitleSort = "Title",
        libraryArtistSort = "Artist",
        libraryAlbumGroup = "Album",
        libraryFolderGroup = "Folder",
        unknownGroup = "Unknown",
        lockControls = "Lock controls",
        unlockControls = "Unlock controls",
        savedPlaylists = "Saved playlists",
        saveQueue = "Save queue",
        playlistName = "Playlist name",
        deletePlaylist = "Delete playlist",
        reorderTrack = "Reorder track",
        savePlaylist = "Save",
        subtitleDelay = "Subtitle delay",
        resumePlayback = "Resume playback",
        startOver = "Start over",
        trackPicker = "Quality, audio & subtitles",
        videoQuality = "Video quality",
        audioTracks = "Audio tracks",
        subtitleTracks = "Subtitles",
        automaticTrack = "Automatic",
        subtitlesOff = "Off",
        openSubtitleFile = "Open .srt or .vtt",
        unsupportedSubtitleFile = "Choose an SRT or VTT subtitle file.",
        scanLibrary = "Refresh Library",
        grantPermission = "Allow Media Access",
        permissionHint = "Grant permission to browse music and videos stored on your device, or use Open without permissions.",
        searchPlaceholder = "Search tracks, artists, formats…",
        allFilter = "All",
        audioFilter = "Audio",
        videoFilter = "Video",
        lyricsLabel = "LYRICS",
        fetchOnline = "Online",
        loadLrc = ".LRC",
        noLyricsYet = "No lyrics loaded yet. Tap Online (LRCLIB) or load a local .LRC file.",
        equalizerLabel = "5-Band Equalizer",
        loudnessBoost = "Volume Boost",
        sleepTimer = "Sleep Timer",
        themeLabel = "Aurora Glass Theme",
        languageLabel = "Language",
        queueEmpty = "Your playback queue is empty.",
        clearQueue = "Clear",
        streamDialogTitle = "Live Radio & Network Stream",
        streamUrlHint = "https://… (YouTube, .m3u8, .mp3, .mp4, radio)",
        streamAudioOnly = "Audio only (background music)",
        resolvingStream = "Extracting YouTube stream…",
        youtubeEmbedNote = "Official YouTube Player · Google Play edition",
        invalidStreamUrl = "Enter a valid YouTube or HTTPS stream URL.",
        playNow = "Play URL",
        cancel = "Cancel",
        signalActive = "NOW PLAYING",
        signalStandby = "PAUSED"
    )

    private val RO = SapiraStrings(
        stageTab = "Scenă",
        libraryTab = "Bibliotecă",
        queueTab = "Coadă",
        settingsTitle = "Studio & Audio FX",
        musicMode = "Muzică",
        radioMode = "Radio",
        emptyEyebrow = "SAPIRA · AURORA GLASS",
        emptyTitle = "Ce deschidem?",
        emptySubtitle = "Deschide fișiere audio sau video locale, explorează biblioteca telefonului sau ascultă posturi radio live din România, Italia și toată lumea.",
        openFiles = "Deschide",
        openStream = "Radio Live & URL",
        liveRadioTab = "Radio Live",
        urlStreamTab = "URL / Stream",
        favoritesTab = "Salvate",
        allCountries = "🌍 Toate țările (Top Global)",
        countryLabel = "Țară",
        curatedBroadcasters = "Posturi Oficiale Publice & Naționale",
        liveDirectory = "Director Verificat Radio Browser",
        searchStationHint = "Caută un post după nume…",
        noStationsFound = "Nicio stație găsită. Încearcă altă țară, alt gen sau alt termen.",
        noFavoritesYet = "Nu ai salvat încă posturi favorite. Apasă pe ★ lângă orice post radio.",
        radioLegalNote = "Redare directă din fluxurile publice free-to-air ale radiodifuzorilor (fără găzduire, retransmitere sau înregistrare).",
        enterFullscreen = "Intră în ecran complet",
        exitFullscreen = "Ieși din ecran complet",
        libraryTitleSort = "Titlu",
        libraryArtistSort = "Artist",
        libraryAlbumGroup = "Album",
        libraryFolderGroup = "Dosar",
        unknownGroup = "Necunoscut",
        lockControls = "Blochează comenzile",
        unlockControls = "Deblochează comenzile",
        savedPlaylists = "Playlisturi salvate",
        saveQueue = "Salvează coada",
        playlistName = "Numele playlistului",
        deletePlaylist = "Șterge playlistul",
        reorderTrack = "Reordonează pista",
        savePlaylist = "Salvează",
        subtitleDelay = "Decalaj subtitrare",
        resumePlayback = "Continuă redarea",
        startOver = "Pornește de la început",
        trackPicker = "Calitate, audio și subtitrări",
        videoQuality = "Calitate video",
        audioTracks = "Piste audio",
        subtitleTracks = "Subtitrări",
        automaticTrack = "Automat",
        subtitlesOff = "Dezactivate",
        openSubtitleFile = "Deschide .srt sau .vtt",
        unsupportedSubtitleFile = "Alege un fișier de subtitrare SRT sau VTT.",
        scanLibrary = "Actualizează",
        grantPermission = "Permite Acces Media",
        permissionHint = "Acordă acces pentru a afișa muzica și clipurile de pe dispozitiv sau folosește Deschide fără permisiuni.",
        searchPlaceholder = "Caută piese, artiști, formate…",
        allFilter = "Toate",
        audioFilter = "Audio",
        videoFilter = "Video",
        lyricsLabel = "VERSURI",
        fetchOnline = "Online",
        loadLrc = ".LRC",
        noLyricsYet = "Niciun vers încărcat. Apasă Online (LRCLIB) sau încarcă un fișier .LRC.",
        equalizerLabel = "Egalizator 5 Benzi",
        loudnessBoost = "Amplificare Volum",
        sleepTimer = "Temporizator Somn",
        themeLabel = "Temă Aurora Glass",
        languageLabel = "Limbă",
        queueEmpty = "Coada de redare este goală.",
        clearQueue = "Golește",
        streamDialogTitle = "Radio Live & Stream Rețea",
        streamUrlHint = "https://… (YouTube, .m3u8, .mp3, .mp4, radio)",
        streamAudioOnly = "Doar audio (muzică în fundal)",
        resolvingStream = "Se extrage fluxul YouTube…",
        youtubeEmbedNote = "Player oficial YouTube · ediția Google Play",
        invalidStreamUrl = "Introdu un link YouTube sau HTTPS valid.",
        playNow = "Redă URL",
        cancel = "Anulează",
        signalActive = "ÎN REDARE",
        signalStandby = "ÎN PAUZĂ"
    )

    private val IT = SapiraStrings(
        stageTab = "Scena",
        libraryTab = "Libreria",
        queueTab = "Coda",
        settingsTitle = "Studio ed effetti audio",
        musicMode = "Musica",
        radioMode = "Radio",
        emptyEyebrow = "SAPIRA · AURORA GLASS",
        emptyTitle = "Cosa apriamo?",
        emptySubtitle = "Apri file audio o video locali, esplora la libreria del telefono o ascolta le radio in diretta dall’Italia, Romania e dal mondo.",
        openFiles = "Apri",
        openStream = "Radio Live e URL",
        liveRadioTab = "Radio Live",
        urlStreamTab = "URL / Flusso",
        favoritesTab = "Salvati",
        allCountries = "🌍 Tutti i paesi (Top Globale)",
        countryLabel = "Paese",
        curatedBroadcasters = "Emittenti Ufficiali Pubbliche e Nazionali",
        liveDirectory = "Directory Verificata Radio Browser",
        searchStationHint = "Cerca stazione per nome…",
        noStationsFound = "Nessuna stazione trovata. Prova un altro paese, genere o termine.",
        noFavoritesYet = "Nessuna stazione salvata. Tocca ★ accanto a una radio per salvarla qui.",
        radioLegalNote = "I flussi vengono riprodotti direttamente dai server pubblici free-to-air delle emittenti (nessun hosting, ritrasmissione o registrazione).",
        enterFullscreen = "Schermo intero",
        exitFullscreen = "Esci da schermo intero",
        libraryTitleSort = "Titolo",
        libraryArtistSort = "Artista",
        libraryAlbumGroup = "Album",
        libraryFolderGroup = "Cartella",
        unknownGroup = "Sconosciuto",
        lockControls = "Blocca comandi",
        unlockControls = "Sblocca comandi",
        savedPlaylists = "Playlist salvate",
        saveQueue = "Salva coda",
        playlistName = "Nome playlist",
        deletePlaylist = "Elimina playlist",
        reorderTrack = "Riordina traccia",
        savePlaylist = "Salva",
        subtitleDelay = "Ritardo sottotitoli",
        resumePlayback = "Riprendi",
        startOver = "Ricomincia",
        trackPicker = "Qualità, audio e sottotitoli",
        videoQuality = "Qualità video",
        audioTracks = "Tracce audio",
        subtitleTracks = "Sottotitoli",
        automaticTrack = "Automatico",
        subtitlesOff = "Disattivati",
        openSubtitleFile = "Apri .srt o .vtt",
        unsupportedSubtitleFile = "Scegli un file SRT o VTT.",
        scanLibrary = "Aggiorna libreria",
        grantPermission = "Consenti accesso ai media",
        permissionHint = "Consenti l’accesso per sfogliare i media sul dispositivo oppure scegli Apri.",
        searchPlaceholder = "Cerca tracce, artisti, formati…",
        allFilter = "Tutti",
        audioFilter = "Audio",
        videoFilter = "Video",
        lyricsLabel = "TESTO",
        fetchOnline = "Online",
        loadLrc = ".LRC",
        noLyricsYet = "Nessun testo caricato. Cerca su LRCLIB o apri un file .LRC.",
        equalizerLabel = "Equalizzatore a 5 bande",
        loudnessBoost = "Aumento volume",
        sleepTimer = "Timer di spegnimento",
        themeLabel = "Tema Aurora Glass",
        languageLabel = "Lingua",
        queueEmpty = "La coda è vuota.",
        clearQueue = "Svuota",
        streamDialogTitle = "Radio Live e flussi di rete",
        streamUrlHint = "https://… (YouTube, .m3u8, .mp3, .mp4, radio)",
        streamAudioOnly = "Solo audio (in sottofondo)",
        resolvingStream = "Apertura del flusso YouTube…",
        youtubeEmbedNote = "Lettore YouTube ufficiale · Edizione Google Play",
        invalidStreamUrl = "Inserisci un URL YouTube o HTTPS valido.",
        playNow = "Riproduci",
        cancel = "Annulla",
        signalActive = "IN RIPRODUZIONE",
        signalStandby = "IN PAUSA"
    )

    fun strings(lang: SapiraLanguage): SapiraStrings = when (lang) {
        SapiraLanguage.EN -> EN
        SapiraLanguage.RO -> RO
        SapiraLanguage.IT -> IT
    }
}

enum class EqPreset(val id: String, val label: String, val gainsDb: List<Float>) {
    FLAT("flat", "Flat", listOf(0f, 0f, 0f, 0f, 0f)),
    BASS_BOOST("bass", "Bass", listOf(6f, 4.5f, 0f, -1f, 1f)),
    WARM("warm", "Warm", listOf(3.5f, 1.5f, 0f, -1f, -2f)),
    VOCAL("vocal", "Vocal", listOf(-2f, 1f, 4.5f, 3.5f, 1f)),
    ACOUSTIC("acoustic", "Acoustic", listOf(2f, 1f, 0.5f, 2.5f, 3f)),
    CINEMA("cinema", "Cinema", listOf(5f, 2.5f, -1f, 3f, 4.5f)),
    TREBLE("treble", "Sparkle", listOf(-1f, 0f, 2f, 4.5f, 6f)),
    CUSTOM("custom", "Custom", listOf(0f, 0f, 0f, 0f, 0f));

    companion object {
        fun fromId(id: String?): EqPreset = entries.find { it.id == id } ?: FLAT
    }
}

enum class SleepTimerOption(val minutes: Int, val label: String, val endOfTrack: Boolean = false) {
    OFF(0, "Off"),
    MIN_15(15, "15m"),
    MIN_30(30, "30m"),
    MIN_45(45, "45m"),
    MIN_60(60, "60m"),
    END_OF_TRACK(-1, "End of Track", endOfTrack = true)
}

enum class VideoAspectMode(val label: String) {
    FIT("Fit"),
    FILL("Zoom"),
    STRETCH("Stretch")
}

enum class AudioScene(val en: String, val ro: String, val it: String) {
    PRISM("Prism", "Prismă", "Prisma"),
    VINYL("Vinyl", "Vinil", "Vinile"),
    CASSETTE("Cassette", "Casetă", "Cassetta"),
    REEL("Reel", "Bobină", "Bobina"),
    CD("CD", "CD", "CD"),
    AURORA("Aurora", "Auroră", "Aurora"),
    ANALOG_VU("Analog VU", "Analog VU", "Analog VU"),
    SPECTRUM_RACK("Spectrum Rack", "Spectrum Rack", "Spectrum Rack");

    fun label(language: SapiraLanguage): String = when (language) {
        SapiraLanguage.EN -> en
        SapiraLanguage.RO -> ro
        SapiraLanguage.IT -> it
    }
}
