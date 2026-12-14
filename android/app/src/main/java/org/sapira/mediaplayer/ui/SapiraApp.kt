package org.sapira.mediaplayer.ui

import android.app.Activity
import android.content.Context
import android.media.AudioManager
import androidx.activity.compose.BackHandler
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.rounded.AspectRatio
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ContentCut
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.DragHandle
import androidx.compose.material.icons.rounded.Equalizer
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.Forward10
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.FullscreenExit
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Lyrics
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.PictureInPictureAlt
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Replay10
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.Subtitles
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material.icons.rounded.Extension
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material3.Slider
import androidx.compose.material.icons.rounded.Extension
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import org.sapira.mediaplayer.data.CuratedStationSpec
import org.sapira.mediaplayer.data.cinemaFilms
import org.sapira.mediaplayer.data.JamendoRepository
import org.sapira.mediaplayer.data.RadioRepository
import org.sapira.mediaplayer.data.SavedPlaylist
import org.sapira.mediaplayer.model.AudioScene
import org.sapira.mediaplayer.model.EqPreset
import org.sapira.mediaplayer.model.MediaKind
import org.sapira.mediaplayer.model.RadioGenre
import org.sapira.mediaplayer.model.RadioStation
import org.sapira.mediaplayer.model.SapiraI18n
import org.sapira.mediaplayer.model.SapiraLanguage
import org.sapira.mediaplayer.model.SapiraStrings
import org.sapira.mediaplayer.model.SapiraTheme
import org.sapira.mediaplayer.model.SapiraTrack
import org.sapira.mediaplayer.model.SleepTimerOption
import org.sapira.mediaplayer.model.VideoAspectMode
import org.sapira.mediaplayer.ui.components.AudioSceneArt
import org.sapira.mediaplayer.ui.components.PrismAudioCore
import org.sapira.mediaplayer.ui.components.SapiraEmblemCanvas
import org.sapira.mediaplayer.ui.components.YouTubeEmbedStage
import org.sapira.mediaplayer.youtube.YouTubeLinks
import org.sapira.mediaplayer.youtube.YouTubeSupport
import java.text.Normalizer
import kotlin.math.abs

private enum class NavSection { STAGE, LIBRARY, QUEUE }
private enum class StreamSheetTab { RADIO, JAMENDO, CINEMA, URL, FAVORITES }

// Aurora Glass Design Tokens (aligned 1:1 with Desktop & Web)
private val ObsidianBg = Color(0xFF04050A)
private val Surface1 = Color(0xFF0A0C16)
private val Surface2 = Color(0xFF111421)
private val Surface3 = Color(0xFF1A1E2E)
private val GlassSurface = Color(0xE80A0C16)
private val GlassBorder = Color.White.copy(alpha = 0.12f)
private val GlassBorderStrong = Color.White.copy(alpha = 0.18f)
private val PrimaryText = Color(0xFFF5F3FF)
private val MutedText = Color(0xFFB4B8CC)
private val FaintText = Color(0xFF6B7080)
private val DarkInk = Color(0xFF0A0C16)

@androidx.annotation.OptIn(UnstableApi::class)
@kotlin.OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SapiraApp(
    viewModel: SapiraViewModel,
    hasMediaPermission: Boolean,
    inPipMode: Boolean,
    onRequestMediaPermission: () -> Unit,
    onPickMediaFiles: () -> Unit,
    onPickLrcFile: () -> Unit,
    onPickSubtitleFile: (String) -> Unit,
    onEnterPip: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val t = SapiraI18n.strings(state.language)
    val theme = state.theme
    val currentTrack = state.currentTrack

    var photosOpen by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    var pdfReaderOpen by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    var trimEditorOpen by remember { mutableStateOf(false) }
    var section by remember { mutableStateOf(NavSection.STAGE) }
    var settingsSheetOpen by remember { mutableStateOf(false) }
    var streamModalOpen by remember { mutableStateOf(false) }
    var streamInitialTab by remember { mutableStateOf(StreamSheetTab.RADIO) }
    var streamUrlInput by remember { mutableStateOf("") }

    val context = LocalContext.current
    var pluginState by remember { mutableStateOf(loadAndroidPluginState(context)) }
    var pluginsSheetOpen by remember { mutableStateOf(false) }
    var audiobooksSheetOpen by remember { mutableStateOf(false) }

    val visibleAudioScenes = remember(pluginState) {
        AudioScene.entries.filter { sc ->
            when (sc) {
                AudioScene.ANALOG_VU -> pluginState.analogVu
                AudioScene.SPECTRUM_RACK -> pluginState.spectrumRack
                else -> true
            }
        }
    }

    fun applyPluginState(next: AndroidPluginState) {
        val prev = pluginState
        pluginState = next
        saveAndroidPluginState(context, next)
        if (!prev.solarisTheme && next.solarisTheme) {
            viewModel.setTheme(SapiraTheme.SOLARIS)
        } else if (prev.solarisTheme && !next.solarisTheme && state.theme == SapiraTheme.SOLARIS) {
            viewModel.setTheme(SapiraTheme.SAPPHIRE)
        }
        if (!next.analogVu && state.audioScene == AudioScene.ANALOG_VU) {
            viewModel.setAudioScene(AudioScene.PRISM)
        }
        if (!next.spectrumRack && state.audioScene == AudioScene.SPECTRUM_RACK) {
            viewModel.setAudioScene(AudioScene.PRISM)
        }
    }

    fun playPluginAudio(url: String, title: String, subtitle: String) {
        viewModel.playCatalogTrack(
            SapiraTrack(
                id = "plugin:${url.hashCode()}",
                uri = android.net.Uri.parse(url),
                title = title,
                artist = subtitle,
                album = "Sapira Plugin",
                kind = MediaKind.AUDIO,
                isRemote = true,
                sourceUrl = url
            )
        )
        section = NavSection.STAGE
    }

    var fullscreen by remember { mutableStateOf(false) }
    val hasVideo = currentTrack?.kind == MediaKind.VIDEO
    val fullscreenActive = fullscreen && hasVideo && !inPipMode
    var updateCheck by remember { mutableStateOf(0) }
    AndroidUpdates(
        state.language,
        theme.c0,
        state.isPlaying || settingsSheetOpen || streamModalOpen || pluginsSheetOpen || audiobooksSheetOpen || fullscreenActive || inPipMode,
        updateCheck
    )
    val view = LocalView.current
    var trackPickerOpen by remember(currentTrack?.id) { mutableStateOf(false) }

    val isJamendoPlaying = currentTrack?.isJamendo == true
    val isRadioPlaying = currentTrack?.isRemote == true && !isJamendoPlaying && currentTrack.kind == MediaKind.AUDIO
    val isLocalMusicPlaying = currentTrack != null && !currentTrack.isRemote && currentTrack.kind == MediaKind.AUDIO

    if (!inPipMode && currentTrack?.kind == MediaKind.VIDEO) {
        if (trackPickerOpen) {
            VideoTrackPicker(
                state = state,
                strings = t,
                onSelect = viewModel::selectTrack,
                onAdjustSubtitleOffset = viewModel::changeSubtitleOffset,
                onPickFile = {
                    trackPickerOpen = false
                    onPickSubtitleFile(currentTrack.id)
                },
                onDismiss = { trackPickerOpen = false }
            )
        }
        if (state.invalidSubtitleFile) {
            AlertDialog(
                containerColor = Surface2,
                titleContentColor = PrimaryText,
                textContentColor = MutedText,
                onDismissRequest = viewModel::dismissSubtitleFileError,
                text = { Text(t.unsupportedSubtitleFile) },
                confirmButton = {
                    TextButton(onClick = viewModel::dismissSubtitleFileError) { Text("OK", color = theme.c0) }
                }
            )
        }
    }

    if (!inPipMode) {
        state.resumePrompt?.let { prompt ->
            AlertDialog(
                containerColor = Surface2,
                titleContentColor = PrimaryText,
                textContentColor = MutedText,
                onDismissRequest = { viewModel.resolveResumePrompt(null) },
                title = {
                    Text(
                        t.resumePlayback,
                        fontFamily = FontFamily.Serif,
                        fontStyle = FontStyle.Italic,
                        fontSize = 24.sp
                    )
                },
                text = { Text("${prompt.title} · ${formatDurationMs(prompt.positionMs)}") },
                confirmButton = {
                    Button(
                        onClick = { viewModel.resolveResumePrompt(true) },
                        shape = RoundedCornerShape(99.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = theme.c0, contentColor = DarkInk)
                    ) {
                        Text(t.resumePlayback, fontWeight = FontWeight.SemiBold)
                    }
                },
                dismissButton = {
                    TextButton(onClick = { viewModel.resolveResumePrompt(false) }) {
                        Text(t.startOver, color = MutedText)
                    }
                }
            )
        }
    }

    LaunchedEffect(hasVideo) {
        if (!hasVideo) fullscreen = false
    }

    if (fullscreenActive) {
        BackHandler { fullscreen = false }
        DisposableEffect(view) {
            val window = (view.context as? Activity)?.window
            val controller = window?.let { WindowCompat.getInsetsController(it, view) }
            val previousBehavior = controller?.systemBarsBehavior
            controller?.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller?.hide(WindowInsetsCompat.Type.systemBars())
            onDispose {
                controller?.show(WindowInsetsCompat.Type.systemBars())
                if (previousBehavior != null) controller.systemBarsBehavior = previousBehavior
            }
        }
        VideoStage(
            player = viewModel.mediaController,
            aspectMode = state.aspectMode,
            fullscreen = true,
            fullscreenLabel = t.exitFullscreen,
            lockLabel = t.lockControls,
            unlockLabel = t.unlockControls,
            trackPickerLabel = t.trackPicker,
            onOpenTrackPicker = { trackPickerOpen = true },
            onToggleFullscreen = { fullscreen = false },
            onCycleAspect = viewModel::cycleAspectMode,
            onEnterPip = onEnterPip
        )
        return
    }

    // Picture-in-Picture minimal video surface
    if (inPipMode && currentTrack?.kind == MediaKind.VIDEO) {
        Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
            AndroidView(
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        useController = false
                        resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
                        player = viewModel.mediaController
                    }
                },
                onRelease = { it.player = null },
                update = { pv -> pv.player = viewModel.mediaController },
                modifier = Modifier.fillMaxSize()
            )
        }
        return
    }

    if (photosOpen) {
        PhotoLibrary(
            language = state.language,
            theme = theme,
            onClose = { photosOpen = false }
        )
        return
    }

    if (pdfReaderOpen) {
        PdfReaderScreen(
            language = state.language,
            theme = theme,
            activeTrackTitle = currentTrack?.title,
            isPlaying = state.isPlaying,
            onTogglePlay = viewModel::togglePlayPause,
            onClose = { pdfReaderOpen = false }
        )
        return
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(ObsidianBg)
            .background(
                Brush.radialGradient(
                    colors = listOf(theme.wash.copy(alpha = 0.65f), Color.Transparent),
                    center = Offset(180f, 160f),
                    radius = 960f
                )
            )
            .background(
                Brush.radialGradient(
                    colors = listOf(theme.art.copy(alpha = 0.45f), Color.Transparent),
                    center = Offset(820f, 1380f),
                    radius = 1100f
                )
            )
    ) {
        // Ambient blurred cover aura when playing audio
        if (currentTrack?.artworkUri != null && currentTrack.kind == MediaKind.AUDIO) {
            AsyncImage(
                model = currentTrack.artworkUri,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                alpha = 0.22f,
                modifier = Modifier
                    .fillMaxSize()
                    .blur(54.dp)
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            // Aurora Glass Editorial Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SapiraEmblemCanvas(theme = theme, size = 24.dp)
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(
                            text = "SAPIRA",
                            color = PrimaryText,
                            fontFamily = FontFamily.Serif,
                            fontSize = 20.sp,
                            letterSpacing = 0.8.sp
                        )
                        Spacer(Modifier.width(4.dp))
                        Text(
                            text = "PLAYER",
                            color = MutedText,
                            fontSize = 8.sp,
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = 1.6.sp,
                            modifier = Modifier.padding(bottom = 2.dp)
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    HeaderCircleAction(
                        icon = Icons.Rounded.FolderOpen,
                        description = t.openFiles,
                        tint = PrimaryText,
                        onClick = onPickMediaFiles
                    )
                    HeaderCircleAction(
                        icon = Icons.Rounded.PhotoLibrary,
                        description = "Photos",
                        tint = PrimaryText,
                        onClick = { photosOpen = true }
                    )
                    HeaderCircleAction(
                        icon = Icons.Rounded.Description,
                        description = "PDF Reader",
                        tint = PrimaryText,
                        onClick = { pdfReaderOpen = true }
                    )
                    HeaderCircleAction(
                        icon = Icons.Rounded.Radio,
                        description = t.openStream,
                        tint = if (isRadioPlaying) theme.c0 else PrimaryText,
                        onClick = {
                            streamInitialTab = StreamSheetTab.RADIO
                            streamModalOpen = true
                        }
                    )
                    HeaderCircleAction(
                        icon = Icons.Rounded.Tune,
                        description = t.settingsTitle,
                        tint = theme.c0,
                        onClick = { settingsSheetOpen = true }
                    )
                }
            }

            Row(
                modifier = Modifier
                    .align(Alignment.CenterHorizontally)
                    .padding(bottom = 6.dp)
                    .horizontalScroll(rememberScrollState())
                    .clip(RoundedCornerShape(99.dp))
                    .background(Surface1)
                    .border(1.dp, GlassBorder, RoundedCornerShape(99.dp))
                    .padding(2.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ModeSwitchPill(
                    label = t.musicMode,
                    active = isLocalMusicPlaying,
                    theme = theme,
                    onClick = {
                        section = NavSection.STAGE
                        viewModel.switchListeningMode(targetRadio = false) {
                            onPickMediaFiles()
                        }
                    }
                )
                ModeSwitchPill(
                    label = t.radioMode,
                    active = isRadioPlaying,
                    theme = theme,
                    onClick = {
                        section = NavSection.STAGE
                        if (isRadioPlaying) {
                            streamInitialTab = StreamSheetTab.RADIO
                            streamModalOpen = true
                        } else {
                            viewModel.switchListeningMode(targetRadio = true) {
                                streamInitialTab = StreamSheetTab.RADIO
                                streamModalOpen = true
                            }
                        }
                    }
                )
                ModeSwitchPill(
                    label = "Jamendo",
                    active = isJamendoPlaying,
                    theme = theme,
                    onClick = {
                        section = NavSection.STAGE
                        streamInitialTab = StreamSheetTab.JAMENDO
                        streamModalOpen = true
                    }
                )
                ModeSwitchPill(
                    label = "Cinema",
                    active = currentTrack?.id?.startsWith("cinema:") == true,
                    theme = theme,
                    onClick = {
                        section = NavSection.STAGE
                        streamInitialTab = StreamSheetTab.CINEMA
                        streamModalOpen = true
                    }
                )
            }

            // Main Section Body
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                when (section) {
                    NavSection.STAGE -> StageScreen(
                        state = state,
                        onOpenFiles = onPickMediaFiles,
                        onOpenStream = {
                            streamInitialTab = StreamSheetTab.RADIO
                            streamModalOpen = true
                        },
                        onOpenLibrary = { section = NavSection.LIBRARY },
                        onPlayLastRadio = { st -> viewModel.playRadioStation(st) },
                        onCycleScene = {
                            val scenes = visibleAudioScenes
                            val curIdx = scenes.indexOf(state.audioScene).coerceAtLeast(0)
                            val next = scenes[(curIdx + 1) % scenes.size]
                            viewModel.setAudioScene(next)
                        },
                        onOpenTrimEditor = { trimEditorOpen = true },
                        onSeek = viewModel::seekTo,
                        onFetchOnlineLyrics = viewModel::fetchOnlineLyrics,
                        onPickLrcFile = onPickLrcFile,
                        onCloseLyrics = viewModel::toggleLyrics,
                        onCloseEmbeddedYouTube = viewModel::closeEmbeddedYouTube,
                        onCycleAspect = viewModel::cycleAspectMode,
                        onEnterPip = onEnterPip,
                        onEnterFullscreen = { fullscreen = true },
                        onOpenTrackPicker = { trackPickerOpen = true },
                        mediaController = viewModel.mediaController
                    )

                    NavSection.LIBRARY -> LibraryScreen(
                        state = state,
                        hasPermission = hasMediaPermission,
                        onRequestPermission = onRequestMediaPermission,
                        onRefresh = viewModel::scanDeviceLibrary,
                        onOpenFiles = onPickMediaFiles,
                        onPlayTrackList = { list, idx ->
                            viewModel.playTracks(list, idx)
                            section = NavSection.STAGE
                        }
                    )

                    NavSection.QUEUE -> QueueScreen(
                        state = state,
                        onSelectIndex = { idx ->
                            viewModel.selectQueueIndex(idx)
                            section = NavSection.STAGE
                        },
                        onClear = viewModel::clearQueue,
                        onSelectSleep = viewModel::setSleepTimer,
                        onSavePlaylist = viewModel::saveQueueAsPlaylist,
                        onDeletePlaylist = viewModel::deletePlaylist,
                        onMovePlaylistTrack = viewModel::movePlaylistTrack,
                        onPlayPlaylist = { playlist, index ->
                            viewModel.playTracks(playlist.tracks, index)
                            section = NavSection.STAGE
                        }
                    )
                }
            }

            // Aurora Glass Transport Dock
            if (currentTrack != null && state.embeddedYouTubeId == null) {
                PrismPlayerDock(
                    state = state,
                    onTogglePlay = viewModel::togglePlayPause,
                    onPrev = viewModel::skipPrev,
                    onNext = viewModel::skipNext,
                    onReplay10 = { viewModel.seekRelative(-10_000L) },
                    onForward10 = { viewModel.seekRelative(10_000L) },
                    onSeek = viewModel::seekTo,
                    onToggleShuffle = viewModel::toggleShuffle,
                    onCycleRepeat = viewModel::cycleRepeatMode,
                    onToggleLyrics = {
                        section = NavSection.STAGE
                        viewModel.toggleLyrics()
                    },
                    onOpenRadioHub = {
                        streamInitialTab = StreamSheetTab.RADIO
                        streamModalOpen = true
                    },
                    onCycleSpeed = viewModel::cyclePlaybackSpeed
                )
            }

            // Sleek Bottom Section Switcher
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                NavPill(
                    selected = section == NavSection.STAGE,
                    icon = Icons.Rounded.GraphicEq,
                    label = t.stageTab,
                    theme = theme,
                    onClick = { section = NavSection.STAGE }
                )
                NavPill(
                    selected = section == NavSection.LIBRARY,
                    icon = Icons.Rounded.LibraryMusic,
                    label = t.libraryTab,
                    theme = theme,
                    onClick = { section = NavSection.LIBRARY }
                )
                NavPill(
                    selected = section == NavSection.QUEUE,
                    icon = Icons.AutoMirrored.Rounded.QueueMusic,
                    label = if (state.queue.isNotEmpty()) "${t.queueTab} (${state.queue.size})" else t.queueTab,
                    theme = theme,
                    onClick = { section = NavSection.QUEUE }
                )
            }
        }
    }

    // Unified Live Radio Hub + Network Stream / YouTube BottomSheet
    if (streamModalOpen) {
        StreamAndRadioSheet(
            state = state,
            initialTab = streamInitialTab,
            streamUrlInput = streamUrlInput,
            onStreamUrlChange = {
                streamUrlInput = it
                viewModel.clearStreamError()
            },
            onPlayUrl = { audioOnly ->
                viewModel.openNetworkStream(
                    rawInput = streamUrlInput,
                    audioOnly = audioOnly,
                    onSuccess = {
                        streamUrlInput = ""
                        streamModalOpen = false
                        section = NavSection.STAGE
                    }
                )
            },
            onPlayStation = { station ->
                viewModel.playRadioStation(station) {
                    streamModalOpen = false
                    section = NavSection.STAGE
                }
            },
            onPlayCatalog = { track ->
                viewModel.playCatalogTrack(track)
                streamModalOpen = false
                section = NavSection.STAGE
            },
            onPlayCurated = { spec ->
                viewModel.playCuratedRadio(spec) { ok ->
                    if (ok) {
                        streamModalOpen = false
                        section = NavSection.STAGE
                    }
                }
            },
            onToggleFavorite = viewModel::toggleFavoriteRadio,
            onDismiss = {
                if (!state.isResolvingStream) {
                    viewModel.clearStreamError()
                    streamModalOpen = false
                }
            }
        )
    }

    // Native Media3 Transformer Audio & Video Trim Editor
    if (trimEditorOpen && currentTrack != null && !currentTrack.isRemote) {
        MediaTrimSheet(
            track = currentTrack,
            durationMs = state.durationMs,
            currentPositionMs = state.positionMs,
            language = state.language,
            theme = theme,
            onPreviewFrom = { pos ->
                viewModel.seekTo(pos)
                if (!state.isPlaying) viewModel.togglePlayPause()
            },
            onPausePlayer = {
                if (state.isPlaying) viewModel.togglePlayPause()
            },
            onDismiss = { trimEditorOpen = false }
        )
    }

    // Studio & Audio FX Bottom Sheet
    if (settingsSheetOpen) {
        ModalBottomSheet(
            onDismissRequest = { settingsSheetOpen = false },
            containerColor = Surface1,
            contentColor = PrimaryText
        ) {
            SettingsSheetContent(
                state = state,
                pluginState = pluginState,
                canTrimCurrentTrack = currentTrack != null && !currentTrack.isRemote,
                onOpenTrimEditor = {
                    settingsSheetOpen = false
                    trimEditorOpen = true
                },
                onOpenPhotos = {
                    settingsSheetOpen = false
                    photosOpen = true
                },
                onOpenPdf = {
                    settingsSheetOpen = false
                    pdfReaderOpen = true
                },
                onOpenPlugins = {
                    settingsSheetOpen = false
                    pluginsSheetOpen = true
                },
                onOpenAudiobooks = {
                    settingsSheetOpen = false
                    audiobooksSheetOpen = true
                },
                onSelectPreset = { p -> viewModel.setEqualizerPreset(p, state.eqEnabled) },
                onToggleEq = { en -> viewModel.setEqualizerPreset(state.eqPreset, en) },
                onBandGainChange = viewModel::setEqualizerBandGain,
                onBassBoostChange = viewModel::setBassBoost,
                onBoostChange = viewModel::setLoudnessBoost,
                onSelectTheme = viewModel::setTheme,
                onSelectLang = viewModel::setLanguage,
                onSelectScene = viewModel::setAudioScene,
                onCheckUpdates = {
                    settingsSheetOpen = false
                    updateCheck++
                }
            )
        }
    }

    if (pluginsSheetOpen) {
        AndroidPluginsSheet(
            language = state.language,
            theme = theme,
            pluginState = pluginState,
            onUpdatePluginState = ::applyPluginState,
            onOpenLibriVox = {
                pluginsSheetOpen = false
                audiobooksSheetOpen = true
            },
            onPlayStream = { url, title ->
                pluginsSheetOpen = false
                playPluginAudio(url, title, "Plugin")
            },
            onDismiss = { pluginsSheetOpen = false }
        )
    }

    if (audiobooksSheetOpen && pluginState.librivox) {
        AndroidAudiobooksSheet(
            language = state.language,
            theme = theme,
            onPlayChapter = { url, title ->
                audiobooksSheetOpen = false
                playPluginAudio(url, title, "LibriVox")
            },
            onDismiss = { audiobooksSheetOpen = false }
        )
    }
}

@Composable
private fun ModeSwitchPill(
    label: String,
    active: Boolean,
    theme: SapiraTheme,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(99.dp))
            .background(if (active) Surface3 else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(horizontal = 11.dp, vertical = 5.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = if (active) theme.c0 else MutedText,
            fontSize = 11.5.sp,
            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium
        )
    }
}

@Composable
private fun HeaderCircleAction(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    description: String,
    tint: Color,
    onClick: () -> Unit
) {
    IconButton(
        onClick = onClick,
        modifier = Modifier.size(34.dp)
    ) {
        Icon(
            imageVector = icon,
            contentDescription = description,
            tint = tint,
            modifier = Modifier.size(19.dp)
        )
    }
}

@kotlin.OptIn(ExperimentalLayoutApi::class)
@OptIn(UnstableApi::class)
@Composable
private fun StageScreen(
    state: SapiraUiState,
    onOpenFiles: () -> Unit,
    onOpenStream: () -> Unit,
    onOpenLibrary: () -> Unit,
    onPlayLastRadio: (RadioStation) -> Unit,
    onCycleScene: () -> Unit,
    onOpenTrimEditor: () -> Unit,
    onSeek: (Long) -> Unit,
    onFetchOnlineLyrics: () -> Unit,
    onPickLrcFile: () -> Unit,
    onCloseLyrics: () -> Unit,
    onCloseEmbeddedYouTube: () -> Unit,
    onCycleAspect: () -> Unit,
    onEnterPip: () -> Unit,
    onEnterFullscreen: () -> Unit,
    onOpenTrackPicker: () -> Unit,
    mediaController: Player?
) {
    val t = SapiraI18n.strings(state.language)
    val track = state.currentTrack
    val theme = state.theme

    if (state.embeddedYouTubeId != null) {
        YouTubeEmbedStage(
            videoId = state.embeddedYouTubeId,
            theme = theme,
            note = t.youtubeEmbedNote,
            onClose = onCloseEmbeddedYouTube
        )
        return
    }

    if (track == null) {
        // Aurora Glass Editorial Empty Stage (.record-sleeve + Instrument Serif mood)
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Box(
                modifier = Modifier
                    .widthIn(max = 224.dp)
                    .fillMaxWidth(0.68f)
                    .aspectRatio(1f)
                    .clip(RoundedCornerShape(18.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(theme.wash, Surface1, theme.art.copy(alpha = 0.72f))
                        )
                    )
                    .border(1.dp, GlassBorderStrong, RoundedCornerShape(18.dp)),
                contentAlignment = Alignment.Center
            ) {
                PrismAudioCore(
                    isPlaying = false,
                    artworkUri = null,
                    theme = theme,
                    size = 186.dp
                )
            }

            Spacer(Modifier.height(18.dp))

            Text(
                text = t.emptyEyebrow,
                color = theme.c0,
                fontSize = 10.sp,
                fontFamily = FontFamily.Monospace,
                letterSpacing = 2.sp
            )

            Spacer(Modifier.height(6.dp))

            Text(
                text = t.emptyTitle,
                color = PrimaryText,
                fontFamily = FontFamily.Serif,
                fontStyle = FontStyle.Italic,
                fontSize = 36.sp,
                textAlign = TextAlign.Center,
                lineHeight = 40.sp
            )

            Spacer(Modifier.height(8.dp))

            Text(
                text = t.emptySubtitle,
                color = MutedText,
                fontSize = 13.sp,
                textAlign = TextAlign.Center,
                lineHeight = 19.sp
            )

            Spacer(Modifier.height(20.dp))

            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // High-contrast .bright primary CTA
                Button(
                    onClick = onOpenFiles,
                    shape = RoundedCornerShape(99.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = theme.c0,
                        contentColor = DarkInk
                    )
                ) {
                    Icon(Icons.Rounded.FolderOpen, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(t.openFiles, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                }

                Surface(
                    onClick = onOpenLibrary,
                    shape = RoundedCornerShape(99.dp),
                    color = Surface2,
                    modifier = Modifier.border(1.dp, GlassBorder, RoundedCornerShape(99.dp))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.LibraryMusic, contentDescription = null, tint = theme.c0, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(t.libraryTab, color = PrimaryText, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, softWrap = false)
                    }
                }

                Surface(
                    onClick = onOpenStream,
                    shape = RoundedCornerShape(99.dp),
                    color = Surface2,
                    modifier = Modifier.border(1.dp, GlassBorder, RoundedCornerShape(99.dp))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.Radio, contentDescription = null, tint = theme.c0, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(t.radioMode, color = PrimaryText, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, softWrap = false)
                    }
                }
            }

            state.lastRadio?.let { lastRadio ->
                Spacer(Modifier.height(12.dp))
                Surface(
                    onClick = { onPlayLastRadio(lastRadio) },
                    shape = RoundedCornerShape(99.dp),
                    color = theme.c0.copy(alpha = 0.11f),
                    modifier = Modifier.border(1.dp, theme.c0.copy(alpha = 0.32f), RoundedCornerShape(99.dp))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = theme.c0, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(5.dp))
                        Text(
                            text = "${t.radioMode}: ${lastRadio.name}",
                            color = theme.c0,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
        return
    }

    // Video Cinema Stage
    if (track.kind == MediaKind.VIDEO) {
        VideoStage(
            player = mediaController,
            aspectMode = state.aspectMode,
            fullscreen = false,
            canEditLocal = !track.isRemote,
            fullscreenLabel = t.enterFullscreen,
            trackPickerLabel = t.trackPicker,
            onOpenTrackPicker = onOpenTrackPicker,
            onOpenTrimEditor = onOpenTrimEditor,
            onToggleFullscreen = onEnterFullscreen,
            onCycleAspect = onCycleAspect,
            onEnterPip = onEnterPip
        )
        return
    }

    // Audio Stage + Integrated Synchronized Lyrics View
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 18.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (!state.lyricsOpen) {
            Spacer(Modifier.weight(0.4f))

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(99.dp))
                        .background(
                            if (track.isRemote) Color(0x28FB7185) else theme.c0.copy(alpha = 0.12f)
                        )
                        .border(
                            1.dp,
                            if (track.isRemote) Color(0x66FB7185) else theme.c0.copy(alpha = 0.30f),
                            RoundedCornerShape(99.dp)
                        )
                        .padding(horizontal = 10.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = if (track.isJamendo) "JAMENDO · CC"
                        else if (track.isRemote) {
                            val ext = track.ext.trim()
                            if (ext.isEmpty() || ext.equals("LIVE", ignoreCase = true)) "● LIVE"
                            else "● LIVE · $ext"
                        }
                        else "${if (state.isPlaying) t.signalActive else t.signalStandby} · ${track.ext}",
                        color = if (track.isRemote) Color(0xFFFB7185) else theme.c0,
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 1.2.sp
                    )
                }

                Surface(
                    onClick = onCycleScene,
                    shape = RoundedCornerShape(99.dp),
                    color = Surface2,
                    modifier = Modifier.border(1.dp, GlassBorder, RoundedCornerShape(99.dp))
                ) {
                    Text(
                        text = state.audioScene.label(state.language),
                        color = MutedText,
                        fontSize = 10.5.sp,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }

                if (!track.isRemote) {
                    Surface(
                        onClick = onOpenTrimEditor,
                        shape = RoundedCornerShape(99.dp),
                        color = Surface2,
                        modifier = Modifier.border(1.dp, GlassBorder, RoundedCornerShape(99.dp))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Rounded.ContentCut, contentDescription = null, tint = theme.c0, modifier = Modifier.size(12.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(
                                text = when (state.language) {
                                    SapiraLanguage.RO -> "Taie"
                                    SapiraLanguage.IT -> "Taglia"
                                    SapiraLanguage.EN -> "Trim"
                                },
                                color = PrimaryText,
                                fontSize = 10.5.sp
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(14.dp))

            // Editorial .record-sleeve chamber
            Box(
                modifier = Modifier
                    .widthIn(max = 268.dp)
                    .fillMaxWidth(0.76f)
                    .aspectRatio(1f)
                    .clip(RoundedCornerShape(18.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(theme.wash, Surface1, theme.art.copy(alpha = 0.72f))
                        )
                    )
                    .border(1.dp, GlassBorderStrong, RoundedCornerShape(18.dp)),
                contentAlignment = Alignment.Center
            ) {
                if (state.audioScene == AudioScene.PRISM) {
                    PrismAudioCore(state.isPlaying, track.artworkUri, theme, size = 236.dp)
                } else {
                    AudioSceneArt(state.audioScene, state.isPlaying, theme)
                }
            }

            Spacer(Modifier.height(16.dp))

            Text(
                text = track.title,
                color = PrimaryText,
                fontFamily = FontFamily.Serif,
                fontStyle = FontStyle.Italic,
                fontSize = 27.sp,
                textAlign = TextAlign.Center,
                maxLines = 2,
                lineHeight = 31.sp,
                overflow = TextOverflow.Ellipsis
            )

            if (track.artist.isNotBlank() || track.album.isNotBlank()) {
                Spacer(Modifier.height(4.dp))
                Text(
                    text = listOf(track.artist, track.album).filter { it.isNotBlank() }.joinToString(" · "),
                    color = MutedText,
                    fontSize = 13.5.sp,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (track.isJamendo) {
                val uriHandler = LocalUriHandler.current
                Row {
                    track.jamendoPageUrl?.let { url ->
                        TextButton(onClick = { uriHandler.openUri(url) }) { Text("Jamendo") }
                    }
                    track.jamendoLicenseUrl?.let { url ->
                        TextButton(onClick = { uriHandler.openUri(url) }) { Text("Creative Commons") }
                    }
                }
            }
            Spacer(Modifier.weight(0.5f))
        } else {
            // Integrated Split-Stage Compact Header + Flowing Lyrics
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                PrismAudioCore(
                    isPlaying = state.isPlaying,
                    artworkUri = track.artworkUri,
                    theme = theme,
                    size = 58.dp
                )
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = track.title,
                        color = PrimaryText,
                        fontFamily = FontFamily.Serif,
                        fontStyle = FontStyle.Italic,
                        fontSize = 19.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (track.artist.isNotBlank()) {
                        Text(
                            text = track.artist,
                            color = MutedText,
                            fontSize = 12.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            IntegratedLyricsPane(
                state = state,
                onSeek = onSeek,
                onFetchOnline = onFetchOnlineLyrics,
                onPickLrc = onPickLrcFile,
                onClose = onCloseLyrics,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            )
        }
    }
}

@kotlin.OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StreamAndRadioSheet(
    state: SapiraUiState,
    initialTab: StreamSheetTab,
    streamUrlInput: String,
    onStreamUrlChange: (String) -> Unit,
    onPlayUrl: (Boolean) -> Unit,
    onPlayStation: (RadioStation) -> Unit,
    onPlayCatalog: (SapiraTrack) -> Unit,
    onPlayCurated: (CuratedStationSpec) -> Unit,
    onToggleFavorite: (RadioStation) -> Unit,
    onDismiss: () -> Unit
) {
    val t = SapiraI18n.strings(state.language)
    val theme = state.theme
    val uriHandler = LocalUriHandler.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val context = LocalContext.current
    val saveData = context.getSharedPreferences("sapira_prefs", 0).getBoolean("save_data", false) &&
        context.getSystemService(android.net.ConnectivityManager::class.java).isActiveNetworkMetered

    var tab by remember(initialTab) { mutableStateOf(initialTab) }
    var streamAudioOnly by remember { mutableStateOf(false) }

    var countryCode by remember {
        mutableStateOf(if (state.language == SapiraLanguage.IT) "IT" else "RO")
    }
    var countryCodes by remember { mutableStateOf(RadioRepository.DEFAULT_COUNTRIES) }
    var countryMenuOpen by remember { mutableStateOf(false) }
    var genre by remember { mutableStateOf(RadioGenre.ALL) }
    var query by remember { mutableStateOf("") }
    var stations by remember { mutableStateOf<List<RadioStation>>(emptyList()) }
    var radioLoading by remember { mutableStateOf(true) }
    var radioError by remember { mutableStateOf(false) }
    var retryTick by remember { mutableStateOf(0) }

    val priorityCodes = remember(state.language) {
        if (state.language == SapiraLanguage.IT) {
            listOf("IT", "RO", "CH", "FR", "GB", "DE", "ES", "US")
        } else {
            listOf("RO", "MD", "IT", "GB", "FR", "DE", "ES", "CH", "US")
        }
    }

    val sortedCountries = remember(countryCodes, state.language, priorityCodes) {
        countryCodes.map { code ->
            Triple(code, RadioRepository.countryDisplayName(code, state.language), priorityCodes.indexOf(code))
        }.sortedWith { a, b ->
            when {
                a.third != -1 && b.third != -1 -> a.third - b.third
                a.third != -1 -> -1
                b.third != -1 -> 1
                else -> a.second.compareTo(b.second, ignoreCase = true)
            }
        }
    }

    LaunchedEffect(Unit) {
        val expanded = RadioRepository.fetchExpandedCountryCodes()
        if (expanded.size > countryCodes.size) countryCodes = expanded
    }

    LaunchedEffect(tab, countryCode, genre, query, retryTick) {
        if (tab != StreamSheetTab.RADIO) return@LaunchedEffect
        if (query.isNotBlank()) delay(260)
        radioLoading = true
        val res = RadioRepository.searchStations(countryCode, genre, query, saveData)
        stations = res ?: emptyList()
        radioError = res == null
        radioLoading = false
    }

    val filteredCurated = remember(countryCode, genre, query, state.language) {
        fun fold(s: String) = Normalizer.normalize(s, Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
            .lowercase()
        val q = fold(query.trim())
        RadioRepository.CURATED.filter { spec ->
            (countryCode.isBlank() || spec.country == countryCode) &&
                (genre == RadioGenre.ALL || spec.genre == genre) &&
                (q.isEmpty() || fold("${spec.name} ${spec.badge} ${spec.subtitle(state.language)}").contains(q))
        }.take(if (countryCode.isBlank()) 10 else 20)
    }

    val isYtInput = remember(streamUrlInput) { YouTubeLinks.isYouTubeUrl(streamUrlInput) }
    val errorMessage = when (state.streamError) {
        null -> null
        "invalid" -> t.invalidStreamUrl
        else -> state.streamError
    }

    fun isFav(url: String, id: String): Boolean =
        state.favoriteRadios.any { (url.isNotBlank() && it.url == url) || (id.isNotBlank() && it.id == id) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = Surface1,
        contentColor = PrimaryText
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.88f)
                .padding(horizontal = 16.dp)
                .padding(bottom = 18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = t.streamDialogTitle,
                    fontFamily = FontFamily.Serif,
                    fontStyle = FontStyle.Italic,
                    fontSize = 25.sp,
                    color = PrimaryText
                )
                IconButton(onClick = onDismiss, modifier = Modifier.size(32.dp)) {
                    Icon(Icons.Rounded.Close, contentDescription = t.cancel, tint = MutedText)
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(99.dp))
                    .background(Surface2)
                    .border(1.dp, GlassBorder, RoundedCornerShape(99.dp))
                    .padding(3.dp)
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                listOf(
                    StreamSheetTab.RADIO to t.liveRadioTab,
                    StreamSheetTab.JAMENDO to "Jamendo",
                    StreamSheetTab.CINEMA to "Cinema",
                    StreamSheetTab.URL to t.urlStreamTab,
                    StreamSheetTab.FAVORITES to "${t.favoritesTab} (${state.favoriteRadios.size})"
                ).forEach { (itemTab, label) ->
                    val selected = tab == itemTab
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .background(if (selected) theme.c0 else Color.Transparent)
                            .clickable { tab = itemTab }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = label,
                            color = if (selected) DarkInk else MutedText,
                            fontSize = 12.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            when (tab) {
                StreamSheetTab.RADIO -> {
                    // Search + Country Selector Row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = query,
                            onValueChange = { query = it },
                            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = MutedText, modifier = Modifier.size(18.dp)) },
                            placeholder = { Text(t.searchStationHint, color = FaintText, fontSize = 12.5.sp, maxLines = 1) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1.15f)
                        )

                        Box(modifier = Modifier.weight(0.95f)) {
                            Surface(
                                onClick = { countryMenuOpen = true },
                                shape = RoundedCornerShape(14.dp),
                                color = Surface2,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(54.dp)
                                    .border(1.dp, GlassBorderStrong, RoundedCornerShape(14.dp))
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(Modifier.weight(1f)) {
                                        Text(t.countryLabel, color = FaintText, fontSize = 9.5.sp)
                                        Text(
                                            text = if (countryCode.isBlank()) "Global"
                                            else "${RadioRepository.countryDisplayName(countryCode, state.language)} ($countryCode)",
                                            color = PrimaryText,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Medium,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Text("▾", color = theme.c0, fontSize = 13.sp)
                                }
                            }

                            DropdownMenu(
                                expanded = countryMenuOpen,
                                onDismissRequest = { countryMenuOpen = false },
                                modifier = Modifier
                                    .heightIn(max = 360.dp)
                                    .background(Surface2)
                            ) {
                                DropdownMenuItem(
                                    text = { Text(t.allCountries, color = if (countryCode.isBlank()) theme.c0 else PrimaryText) },
                                    onClick = {
                                        countryCode = ""
                                        countryMenuOpen = false
                                    }
                                )
                                sortedCountries.forEach { (code, name, _) ->
                                    DropdownMenuItem(
                                        text = {
                                            Text(
                                                "$name ($code)",
                                                color = if (countryCode == code) theme.c0 else PrimaryText
                                            )
                                        },
                                        onClick = {
                                            countryCode = code
                                            countryMenuOpen = false
                                        }
                                    )
                                }
                            }
                        }
                    }

                    // Genre Filter Chips
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(RadioGenre.entries) { g ->
                            FilterChip(
                                selected = genre == g,
                                onClick = { genre = g },
                                label = { Text(g.label(state.language), fontSize = 11.5.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = theme.c0.copy(alpha = 0.18f),
                                    selectedLabelColor = theme.c0
                                )
                            )
                        }
                    }

                    // Curated + Live Directory List
                    LazyColumn(
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                        contentPadding = PaddingValues(bottom = 14.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        if (filteredCurated.isNotEmpty()) {
                            item {
                                Text(
                                    text = t.curatedBroadcasters.uppercase(),
                                    color = theme.c0,
                                    fontSize = 10.5.sp,
                                    fontFamily = FontFamily.Monospace,
                                    letterSpacing = 1.2.sp,
                                    modifier = Modifier.padding(vertical = 4.dp)
                                )
                            }
                            items(filteredCurated, key = { "cur-${it.id}" }) { spec ->
                                val fav = isFav(spec.directUrl, spec.id)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(Surface2)
                                        .border(1.dp, GlassBorder, RoundedCornerShape(14.dp))
                                        .clickable { onPlayCurated(spec) }
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(theme.c0.copy(alpha = 0.16f))
                                            .padding(horizontal = 7.dp, vertical = 5.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = if (countryCode.isBlank()) "${spec.country}·${spec.badge}" else spec.badge,
                                            color = theme.c0,
                                            fontSize = 10.sp,
                                            fontFamily = FontFamily.Monospace,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(spec.name, color = PrimaryText, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(spec.subtitle(state.language), color = MutedText, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    IconButton(
                                        onClick = { uriHandler.openUri(spec.homepage) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null, tint = FaintText, modifier = Modifier.size(15.dp))
                                    }
                                    IconButton(
                                        onClick = {
                                            if (spec.directUrl.isNotBlank()) {
                                                onToggleFavorite(
                                                    RadioStation(
                                                        id = spec.id,
                                                        name = spec.name,
                                                        url = spec.directUrl,
                                                        country = spec.country,
                                                        subtitle = spec.subtitle(state.language),
                                                        homepageUrl = spec.homepage,
                                                        badge = spec.badge
                                                    )
                                                )
                                            } else {
                                                onPlayCurated(spec)
                                            }
                                        },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(
                                            if (fav) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                                            contentDescription = null,
                                            tint = if (fav) theme.c0 else MutedText,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }
                                }
                            }
                        }

                        item {
                            Text(
                                text = t.liveDirectory.uppercase(),
                                color = MutedText,
                                fontSize = 10.5.sp,
                                fontFamily = FontFamily.Monospace,
                                letterSpacing = 1.2.sp,
                                modifier = Modifier.padding(top = 6.dp, bottom = 4.dp)
                            )
                        }

                        when {
                            radioLoading -> {
                                item {
                                    Box(Modifier.fillMaxWidth().padding(vertical = 28.dp), contentAlignment = Alignment.Center) {
                                        CircularProgressIndicator(color = theme.c0, strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
                                    }
                                }
                            }
                            radioError -> {
                                item {
                                    Column(
                                        Modifier.fillMaxWidth().padding(vertical = 20.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Text(t.noStationsFound, color = MutedText, fontSize = 13.sp, textAlign = TextAlign.Center)
                                        Spacer(Modifier.height(8.dp))
                                        OutlinedButton(onClick = { retryTick++ }, shape = RoundedCornerShape(99.dp)) {
                                            Text("Retry", color = theme.c0)
                                        }
                                    }
                                }
                            }
                            stations.isEmpty() -> {
                                item {
                                    Text(
                                        t.noStationsFound,
                                        color = MutedText,
                                        fontSize = 13.sp,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp)
                                    )
                                }
                            }
                            else -> {
                                items(stations, key = { "rb-${it.id}" }) { st ->
                                    val fav = isFav(st.url, st.id)
                                    RadioStationRow(
                                        station = st,
                                        language = state.language,
                                        theme = theme,
                                        isFavorite = fav,
                                        onPlay = { onPlayStation(st) },
                                        onToggleFav = { onToggleFavorite(st) }
                                    )
                                }
                            }
                        }

                        item {
                            Text(
                                text = t.radioLegalNote,
                                color = FaintText,
                                fontSize = 10.5.sp,
                                lineHeight = 14.sp,
                                modifier = Modifier.padding(top = 8.dp)
                            )
                        }
                    }
                }

                StreamSheetTab.JAMENDO -> JamendoCatalog(state.language, theme, saveData, onPlayCatalog)

                StreamSheetTab.CINEMA -> {
                    LazyColumn(Modifier.weight(1f)) {
                        items(cinemaFilms, key = { it.stream }) { film ->
                            Row(
                                modifier = Modifier.fillMaxWidth()
                                    .clickable { onPlayCatalog(film.track()) }
                                    .padding(vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Rounded.PlayArrow, null, tint = theme.c0)
                                Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
                                    Text("${film.title} · ${film.year}", fontWeight = FontWeight.SemiBold)
                                    Text("${film.credit} · ${film.seconds / 60} min", color = MutedText, fontSize = 12.sp)
                                }
                                TextButton(onClick = { uriHandler.openUri(film.page) }) {
                                    Text(jamendoText(state.language, "Sursa", "Source", "Fonte"))
                                }
                                TextButton(onClick = { uriHandler.openUri("https://creativecommons.org/licenses/${film.license}/") }) {
                                    Text("CC " + film.license.uppercase().replace('/', ' '), fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }

                StreamSheetTab.URL -> {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        OutlinedTextField(
                            value = streamUrlInput,
                            onValueChange = onStreamUrlChange,
                            enabled = !state.isResolvingStream,
                            isError = errorMessage != null,
                            supportingText = {
                                if (errorMessage != null) {
                                    Text(errorMessage)
                                } else if (state.isResolvingStream) {
                                    Text(t.resolvingStream, color = theme.c0)
                                }
                            },
                            placeholder = { Text(t.streamUrlHint, color = FaintText, fontSize = 13.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        )

                        if (YouTubeSupport.NATIVE_PLAYBACK && (isYtInput || streamUrlInput.isBlank())) {
                            FilterChip(
                                selected = streamAudioOnly,
                                onClick = { streamAudioOnly = !streamAudioOnly },
                                leadingIcon = {
                                    Icon(
                                        imageVector = if (streamAudioOnly) Icons.Rounded.MusicNote else Icons.Rounded.Movie,
                                        contentDescription = null,
                                        modifier = Modifier.size(16.dp)
                                    )
                                },
                                label = { Text(t.streamAudioOnly, fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = theme.c0.copy(alpha = 0.2f),
                                    selectedLabelColor = theme.c0
                                )
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            TextButton(onClick = onDismiss, enabled = !state.isResolvingStream) {
                                Text(t.cancel, color = MutedText)
                            }
                            Spacer(Modifier.width(8.dp))
                            Button(
                                enabled = !state.isResolvingStream && streamUrlInput.isNotBlank(),
                                onClick = { onPlayUrl(streamAudioOnly) },
                                shape = RoundedCornerShape(99.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = theme.c0,
                                    contentColor = DarkInk
                                )
                            ) {
                                if (state.isResolvingStream) {
                                    CircularProgressIndicator(
                                        color = DarkInk,
                                        strokeWidth = 2.dp,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                }
                                Text(t.playNow, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }

                StreamSheetTab.FAVORITES -> {
                    if (state.favoriteRadios.isEmpty()) {
                        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                            Text(
                                t.noFavoritesYet,
                                color = MutedText,
                                fontSize = 13.5.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.padding(horizontal = 24.dp)
                            )
                        }
                    } else {
                        LazyColumn(
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            items(state.favoriteRadios, key = { "fav-${it.url}" }) { st ->
                                RadioStationRow(
                                    station = st,
                                    language = state.language,
                                    theme = theme,
                                    isFavorite = true,
                                    onPlay = { onPlayStation(st) },
                                    onToggleFav = { onToggleFavorite(st) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun JamendoCatalog(
    language: SapiraLanguage,
    theme: SapiraTheme,
    saveData: Boolean,
    onPlay: (SapiraTrack) -> Unit
) {
    val context = LocalContext.current
    val uriHandler = LocalUriHandler.current
    val prefs = remember(context) { context.getSharedPreferences("jamendo", 0) }
    var clientId by remember(prefs) {
        val savedId = prefs.getString("client_id", null)?.trim()
        mutableStateOf(savedId?.takeIf(JamendoRepository::validClientId) ?: JamendoRepository.DEFAULT_CLIENT_ID)
    }
    val favorites = jamendoText(language, "Favorite", "Favorites", "Preferiti")
    val groups = remember(prefs) {
        androidx.compose.runtime.mutableStateMapOf<String, Set<String>>().apply {
            put("", emptySet())
            prefs.all.keys.filter { it.startsWith("group:") }.forEach {
                put(it.removePrefix("group:"), prefs.getStringSet(it, null).orEmpty().toSet())
            }
        }
    }
    fun toggle(group: String, id: String) {
        val old = groups[group].orEmpty()
        val updated = if (id in old) old - id else old + id
        val editor = prefs.edit()
        if (updated.isEmpty() && group.isNotEmpty()) {
            groups.remove(group)
            editor.remove("group:$group")
        } else {
            groups[group] = updated
            editor.putStringSet("group:$group", updated)
        }
        editor.apply()
    }
    var selected by remember { mutableStateOf<String?>(null) }
    var managing by remember { mutableStateOf<SapiraTrack?>(null) }
    managing?.let { track ->
        val id = track.id.removePrefix("jamendo-")
        var name by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { managing = null },
            title = { Text(track.title, maxLines = 2) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    groups.keys.sorted().forEach { group ->
                        TextButton(onClick = { toggle(group, id) }) {
                            Text((if (id in groups[group].orEmpty()) "✓ " else "+ ") + group.ifEmpty { favorites })
                        }
                    }
                    OutlinedTextField(name, { name = it.take(40) }, singleLine = true,
                        label = { Text(jamendoText(language, "Colecție nouă", "New collection", "Nuova raccolta")) })
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    if (name.isNotBlank()) toggle(name.trim(), id)
                    managing = null
                }, enabled = name.isBlank() || (name.trim() !in groups && !name.trim().equals(favorites, true))) {
                    Text(if (name.isBlank()) "OK" else jamendoText(language, "Adaugă", "Add", "Aggiungi"))
                }
            }
        )
    }
    var draftId by remember { mutableStateOf(clientId) }
    var editing by remember { mutableStateOf(false) }
    var draftQuery by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }
    var order by remember { mutableStateOf("popularity_week") }

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (editing) {
            OutlinedTextField(
                value = draftId,
                onValueChange = { draftId = it },
                label = { Text(jamendoText(language, "Client ID Jamendo pentru Android", "Jamendo Client ID for Android", "Client ID Jamendo per Android")) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Row {
                TextButton(onClick = { uriHandler.openUri(JamendoRepository.PORTAL_URL) }) {
                    Text(jamendoText(language, "Înregistrează aplicația", "Register the app", "Registra l’app"))
                }
                TextButton(
                    enabled = JamendoRepository.validClientId(draftId.trim()),
                    onClick = {
                        clientId = draftId.trim()
                        prefs.edit().putString("client_id", clientId).apply()
                        editing = false
                    }
                ) {
                    Text(jamendoText(language, "Salvează", "Save", "Salva"))
                }
                if (JamendoRepository.validClientId(clientId)) {
                    TextButton(onClick = { draftId = clientId; editing = false }) {
                        Text(jamendoText(language, "Anulează", "Cancel", "Annulla"))
                    }
                }
            }
        } else {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(selected == null, { selected = null }, { Text("Jamendo") })
                groups.keys.sorted().forEach { group ->
                    FilterChip(selected == group, { selected = group },
                        { Text("${group.ifEmpty { favorites }} · ${groups[group]?.size}") })
                }
            }
            if (selected == null) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = draftQuery,
                    onValueChange = { draftQuery = it },
                    label = { Text(jamendoText(language, "Artist, piesă, album", "Artist, track, album", "Artista, brano, album")) },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                TextButton(onClick = { query = draftQuery.trim() }) {
                    Text(jamendoText(language, "Caută", "Search", "Cerca"))
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (query.isBlank()) {
                    listOf(
                        "popularity_week" to jamendoText(language, "Top săptămânal", "Weekly top", "Top settimanale"),
                        "releasedate_desc" to jamendoText(language, "Lansări noi", "New releases", "Nuove uscite")
                    ).forEach { (value, label) ->
                        TextButton(onClick = { order = value }) {
                            Text(label, color = if (order == value) theme.c0 else MutedText)
                        }
                    }
                } else {
                    TextButton(onClick = { draftQuery = ""; query = "" }) {
                        Text(jamendoText(language, "Înapoi la catalog", "Back to catalog", "Torna al catalogo"))
                    }
                }
                Spacer(Modifier.weight(1f))
                TextButton(onClick = { draftId = clientId; editing = true }) { Text("Client ID") }
            }
            }
            val ids = selected?.let { groups[it].orEmpty().sorted() }
            LaunchedEffect(groups.size) { if (selected != null && selected !in groups.keys) selected = null }
            key(clientId, query, order, ids, saveData) {
                JamendoTrackList(clientId, query, order, language, theme, ids, saveData,
                    groups[""].orEmpty(), { toggle("", it.id.removePrefix("jamendo-")) },
                    { managing = it }, onPlay)
            }
        }
    }
}

@Composable
private fun JamendoTrackList(
    clientId: String,
    query: String,
    order: String,
    language: SapiraLanguage,
    theme: SapiraTheme,
    ids: List<String>?,
    saveData: Boolean,
    favorites: Set<String>,
    onFavorite: (SapiraTrack) -> Unit,
    onManage: (SapiraTrack) -> Unit,
    onPlay: (SapiraTrack) -> Unit
) {
    val uriHandler = LocalUriHandler.current
    var tracks by remember { mutableStateOf(emptyList<SapiraTrack>()) }
    var nextOffset by remember { mutableStateOf<Int?>(0) }
    var offset by remember { mutableIntStateOf(0) }
    var retry by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(offset, retry) {
        loading = true
        failed = false
        try {
            val page = JamendoRepository.search(clientId, query, order, offset, ids, saveData)
            tracks = (tracks + page.tracks).distinctBy { it.id }
            nextOffset = page.nextOffset
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            failed = true
        } finally {
            loading = false
        }
    }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        items(tracks, key = { it.id }) { track ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Surface2)
                    .padding(8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier.weight(1f).clickable { onPlay(track) },
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(Modifier.size(42.dp).clip(RoundedCornerShape(6.dp)).background(Surface3),
                        contentAlignment = Alignment.Center) {
                        Icon(Icons.Rounded.MusicNote, contentDescription = null, tint = theme.c0)
                        if (!saveData && track.artworkUri != null) {
                            AsyncImage(model = track.artworkUri, contentDescription = null,
                                contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                        }
                    }
                    Column(Modifier.weight(1f)) {
                        Text(track.title, color = PrimaryText, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(listOf(track.artist, track.album).filter { it.isNotBlank() }.joinToString(" · "),
                            color = MutedText, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                val favorite = track.id.removePrefix("jamendo-") in favorites
                IconButton(onClick = { onFavorite(track) }) {
                    Icon(if (favorite) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                        jamendoText(language, "Favorite", "Favorites", "Preferiti"),
                        tint = if (favorite) theme.c0 else MutedText)
                }
                var menu by remember { mutableStateOf(false) }
                Box {
                    IconButton(onClick = { menu = true }) { Text("•••", color = PrimaryText) }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(text = { Text(jamendoText(language, "Colecții", "Collections", "Raccolte")) },
                            onClick = { menu = false; onManage(track) })
                        track.jamendoLicenseUrl?.let { url ->
                            DropdownMenuItem(text = { Text("Creative Commons") }, onClick = { menu = false; uriHandler.openUri(url) })
                        }
                        track.jamendoPageUrl?.let { url ->
                            DropdownMenuItem(text = { Text("Jamendo") }, onClick = { menu = false; uriHandler.openUri(url) })
                        }
                    }
                }
            }
        }
        item {
            when {
                loading -> Text(jamendoText(language, "Se încarcă…", "Loading…", "Caricamento…"), color = MutedText)
                failed -> TextButton(onClick = { retry++ }) {
                    Text(jamendoText(language, "Reîncearcă încărcarea", "Retry loading", "Riprova"))
                }
                nextOffset != null -> TextButton(onClick = { nextOffset?.let { offset = it } }) {
                    Text(jamendoText(language, "Încarcă mai multe", "Load more", "Carica altri"))
                }
                tracks.isEmpty() -> Text(jamendoText(language, "Nicio piesă găsită.", "No tracks found.", "Nessun brano trovato."), color = MutedText)
            }
        }
    }
}

private fun jamendoText(language: SapiraLanguage, ro: String, en: String, it: String): String = when (language) {
    SapiraLanguage.RO -> ro
    SapiraLanguage.EN -> en
    SapiraLanguage.IT -> it
}

@Composable
private fun RadioStationRow(
    station: RadioStation,
    language: SapiraLanguage,
    theme: SapiraTheme,
    isFavorite: Boolean,
    onPlay: () -> Unit,
    onToggleFav: () -> Unit
) {
    val meta = buildList {
        if (station.country.length == 2) add(RadioRepository.countryDisplayName(station.country, language))
        else if (station.country.isNotBlank()) add(station.country)
        if (station.codec.isNotBlank()) add(station.codec)
        if (station.bitrate > 0) add("${station.bitrate} kbps")
        if (station.subtitle.isNotBlank()) add(station.subtitle)
    }.joinToString(" · ")

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Surface2)
            .border(1.dp, GlassBorder, RoundedCornerShape(14.dp))
            .clickable(onClick = onPlay)
            .padding(horizontal = 12.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(Surface3),
            contentAlignment = Alignment.Center
        ) {
            if (!station.faviconUrl.isNullOrBlank()) {
                AsyncImage(
                    model = station.faviconUrl,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                Icon(Icons.Rounded.Radio, contentDescription = null, tint = theme.c0, modifier = Modifier.size(17.dp))
            }
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(station.name, color = PrimaryText, fontSize = 13.5.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (meta.isNotBlank()) {
                Text(meta, color = MutedText, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        IconButton(onClick = onToggleFav, modifier = Modifier.size(32.dp)) {
            Icon(
                if (isFavorite) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                contentDescription = null,
                tint = if (isFavorite) theme.c0 else MutedText,
                modifier = Modifier.size(18.dp)
            )
        }
        Box(
            modifier = Modifier
                .size(30.dp)
                .clip(CircleShape)
                .background(theme.c0)
                .clickable(onClick = onPlay),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = DarkInk, modifier = Modifier.size(17.dp))
        }
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun VideoStage(
    player: Player?,
    aspectMode: VideoAspectMode,
    fullscreen: Boolean,
    canEditLocal: Boolean = false,
    fullscreenLabel: String,
    trackPickerLabel: String,
    lockLabel: String = "",
    unlockLabel: String = "",
    onOpenTrackPicker: () -> Unit,
    onOpenTrimEditor: () -> Unit = {},
    onToggleFullscreen: () -> Unit,
    onCycleAspect: () -> Unit,
    onEnterPip: () -> Unit
) {
    val view = LocalView.current
    val window = (view.context as? Activity)?.window
    val audio = remember(view) { view.context.getSystemService(Context.AUDIO_SERVICE) as AudioManager }
    var locked by remember { mutableStateOf(false) }
    var playerView by remember { mutableStateOf<PlayerView?>(null) }
    val currentPlayer by rememberUpdatedState(player)
    var previewMs by remember(player, fullscreen, locked) { mutableStateOf<Long?>(null) }
    val frame = Modifier.fillMaxSize()
    if (fullscreen) {
        DisposableEffect(window) {
            val brightness = window?.attributes?.screenBrightness
            onDispose {
                if (window != null && brightness != null) {
                    window.attributes = window.attributes.apply { screenBrightness = brightness }
                }
            }
        }
        BackHandler(locked) { locked = false }
    }
    val videoFrame = if (fullscreen) frame else frame
        .padding(horizontal = 12.dp, vertical = 6.dp)
        .clip(RoundedCornerShape(20.dp))
        .border(1.dp, GlassBorderStrong, RoundedCornerShape(20.dp))

    Box(modifier = videoFrame.background(Color.Black)) {
        AndroidView(
            factory = { ctx ->
                PlayerView(ctx).apply {
                    useController = fullscreen
                    keepScreenOn = true
                    this.player = player
                    playerView = this
                }
            },
            onRelease = { it.player = null },
            update = { pv ->
                pv.player = player
                pv.useController = fullscreen && !locked
                pv.resizeMode = when (aspectMode) {
                    VideoAspectMode.FIT -> AspectRatioFrameLayout.RESIZE_MODE_FIT
                    VideoAspectMode.FILL -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                    VideoAspectMode.STRETCH -> AspectRatioFrameLayout.RESIZE_MODE_FILL
                }
            },
            modifier = Modifier.fillMaxSize()
        )

        if (fullscreen && !locked) {
            Box(
                Modifier.align(Alignment.Center)
                    .fillMaxWidth()
                    .fillMaxHeight(0.60f)
                    .pointerInput(Unit) {
                        detectTapGestures(
                            onTap = {
                                playerView?.let { if (it.isControllerFullyVisible) it.hideController() else it.showController() }
                            },
                            onDoubleTap = { tap ->
                                currentPlayer?.let { media ->
                                    if (media.isCurrentMediaItemSeekable) {
                                        val delta = if (tap.x < size.width / 2) -10_000L else 10_000L
                                        media.seekTo((media.currentPosition + delta).coerceIn(0L, media.duration.takeIf { it > 0 } ?: Long.MAX_VALUE))
                                    }
                                }
                            }
                        )
                    }
                    .pointerInput(player) {
                        var start = 0L
                        var distance = 0f
                        detectHorizontalDragGestures(
                            onDragStart = {
                                distance = 0f
                                start = currentPlayer?.currentPosition ?: 0L
                            },
                            onDragCancel = { previewMs = null },
                            onDragEnd = {
                                previewMs?.let { currentPlayer?.seekTo(it) }
                                previewMs = null
                            }
                        ) { _, delta ->
                            val media = currentPlayer ?: return@detectHorizontalDragGestures
                            if (!media.isCurrentMediaItemSeekable || media.duration <= 0) return@detectHorizontalDragGestures
                            distance += delta
                            val span = minOf(media.duration, 120_000L)
                            previewMs = (start + (distance / size.width * span).toLong()).coerceIn(0, media.duration)
                        }
                    }
                    .pointerInput(window, audio) {
                        var brightnessGesture = false
                        var level = 0f
                        val maxVolume = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                        detectVerticalDragGestures(
                            onDragStart = { point ->
                                brightnessGesture = point.x < size.width / 2
                                level = if (brightnessGesture) {
                                    window?.attributes?.screenBrightness?.takeIf { it >= 0f } ?: 0.5f
                                } else {
                                    audio.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() / maxVolume
                                }
                            }
                        ) { _, delta ->
                            level = (level - delta / size.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                            if (brightnessGesture && window != null) {
                                window.attributes = window.attributes.apply { screenBrightness = level.coerceAtLeast(0.05f) }
                            } else if (!brightnessGesture) {
                                val volume = kotlin.math.round(level * maxVolume).toInt()
                                if (volume != audio.getStreamVolume(AudioManager.STREAM_MUSIC)) {
                                    audio.setStreamVolume(AudioManager.STREAM_MUSIC, volume, 0)
                                }
                            }
                        }
                    }
            )
        }
        previewMs?.let {
            Text(formatDurationMs(it), color = Color.White, fontSize = 22.sp,
                modifier = Modifier.align(Alignment.Center).background(Color(0xCC101420), RoundedCornerShape(12.dp)).padding(12.dp))
        }
        Row(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (fullscreen) {
                IconButton(
                    onClick = { locked = !locked },
                    modifier = Modifier.background(Color(0xBB0A0C16), CircleShape)
                ) {
                    Icon(
                        if (locked) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                        contentDescription = if (locked) unlockLabel else lockLabel,
                        tint = PrimaryText
                    )
                }
            }
            if (!locked) {
                if (canEditLocal && !fullscreen) {
                    IconButton(
                        onClick = onOpenTrimEditor,
                        modifier = Modifier.background(Color(0xBB0A0C16), CircleShape)
                    ) {
                        Icon(Icons.Rounded.ContentCut, contentDescription = "Trim Video", tint = PrimaryText)
                    }
                }
                IconButton(
                    onClick = onToggleFullscreen,
                    modifier = Modifier.background(Color(0xBB0A0C16), CircleShape)
                ) {
                    Icon(
                        if (fullscreen) Icons.Rounded.FullscreenExit else Icons.Rounded.Fullscreen,
                        contentDescription = fullscreenLabel,
                        tint = PrimaryText
                    )
                }
                IconButton(
                    onClick = onOpenTrackPicker,
                    modifier = Modifier.background(Color(0xBB0A0C16), CircleShape)
                ) {
                    Icon(Icons.Rounded.Subtitles, contentDescription = trackPickerLabel, tint = PrimaryText)
                }
                Surface(
                    onClick = onCycleAspect,
                    shape = RoundedCornerShape(99.dp),
                    color = Color(0xBB0A0C16)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.AspectRatio, contentDescription = null, tint = PrimaryText, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(5.dp))
                        Text(aspectMode.label, color = PrimaryText, fontSize = 11.sp)
                    }
                }
                Surface(
                    onClick = onEnterPip,
                    shape = CircleShape,
                    color = Color(0xBB0A0C16)
                ) {
                    Icon(
                        Icons.Rounded.PictureInPictureAlt,
                        contentDescription = "PiP",
                        tint = PrimaryText,
                        modifier = Modifier.padding(7.dp).size(16.dp)
                    )
                }
            }
        }
    }
}

@OptIn(UnstableApi::class)
@kotlin.OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun VideoTrackPicker(
    state: SapiraUiState,
    strings: SapiraStrings,
    onSelect: (Int, Tracks.Group?, Int, Boolean) -> Unit,
    onAdjustSubtitleOffset: (Long) -> Unit,
    onPickFile: () -> Unit,
    onDismiss: () -> Unit
) {
    val videoGroups = state.tracks.groups.filter { it.type == C.TRACK_TYPE_VIDEO && it.length > 0 }
    val sections = listOf(C.TRACK_TYPE_AUDIO to strings.audioTracks, C.TRACK_TYPE_TEXT to strings.subtitleTracks)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Surface1,
        contentColor = PrimaryText
    ) {
        LazyColumn(contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp)) {
            if (videoGroups.isNotEmpty() && videoGroups.sumOf { it.length } > 1) {
                item {
                    Text(strings.videoQuality, fontWeight = FontWeight.SemiBold, color = state.theme.c0)
                    TextButton(onClick = { onSelect(C.TRACK_TYPE_VIDEO, null, 0, false) }) {
                        Text(strings.automaticTrack, color = PrimaryText)
                    }
                }
                videoGroups.forEach { group ->
                    val supportedIndices = (0 until group.length)
                        .filter { group.isTrackSupported(it) }
                        .sortedByDescending { group.getTrackFormat(it).height }
                    items(supportedIndices.size) { pos ->
                        val index = supportedIndices[pos]
                        val format = group.getTrackFormat(index)
                        val fpsSuffix = if (format.frameRate > 45f) "${format.frameRate.toInt()}" else ""
                        val label = if (format.height > 0) {
                            "${format.height}p$fpsSuffix"
                        } else {
                            format.label ?: "${strings.videoQuality} · ${index + 1}"
                        }
                        val selected = group.isTrackSelected(index)
                        TextButton(onClick = { onSelect(C.TRACK_TYPE_VIDEO, group, index, false) }) {
                            Text(if (selected) "✓ $label" else label, color = if (selected) state.theme.c0 else PrimaryText)
                        }
                    }
                }
            }
            sections.forEach { (type, title) ->
                item {
                    Text(title, fontWeight = FontWeight.SemiBold, color = state.theme.c0)
                    TextButton(onClick = { onSelect(type, null, 0, false) }) {
                        Text(strings.automaticTrack, color = PrimaryText)
                    }
                    if (type == C.TRACK_TYPE_TEXT) {
                        TextButton(onClick = { onSelect(type, null, 0, true) }) {
                            Text(
                                if (state.subtitlesEnabled) strings.subtitlesOff else "✓ " + strings.subtitlesOff,
                                color = if (!state.subtitlesEnabled) state.theme.c0 else PrimaryText
                            )
                        }
                    }
                }
                state.tracks.groups.filter { it.type == type }.forEach { group ->
                    items(group.length) { index ->
                        if (group.isTrackSupported(index)) {
                            val format = group.getTrackFormat(index)
                            val label = format.label ?: format.language ?: "$title · ${index + 1}"
                            val selected = group.isTrackSelected(index)
                            TextButton(onClick = { onSelect(type, group, index, false) }) {
                                Text(if (selected) "✓ $label" else label, color = if (selected) state.theme.c0 else PrimaryText)
                            }
                        }
                    }
                }
            }
            item {
                TextButton(onClick = onPickFile) { Text(strings.openSubtitleFile, color = state.theme.c0) }
            }
            state.subtitleOffsetMs?.let { offset ->
                item {
                    Text(strings.subtitleDelay, fontWeight = FontWeight.SemiBold, color = PrimaryText)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        TextButton(onClick = { onAdjustSubtitleOffset(-250L) }) { Text("−250 ms", color = PrimaryText) }
                        TextButton(onClick = { onAdjustSubtitleOffset(0L) }) {
                            Text(if (offset > 0) "+$offset ms" else "$offset ms", color = state.theme.c0)
                        }
                        TextButton(onClick = { onAdjustSubtitleOffset(250L) }) { Text("+250 ms", color = PrimaryText) }
                    }
                }
            }
        }
    }
}

@Composable
private fun IntegratedLyricsPane(
    state: SapiraUiState,
    onSeek: (Long) -> Unit,
    onFetchOnline: () -> Unit,
    onPickLrc: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val t = SapiraI18n.strings(state.language)
    val theme = state.theme
    val listState = rememberLazyListState()
    val activeIdx = state.activeLyricIndex

    LaunchedEffect(activeIdx, state.lyricLines.size) {
        if (activeIdx >= 0 && activeIdx < state.lyricLines.size) {
            listState.animateScrollToItem((activeIdx - 2).coerceAtLeast(0))
        }
    }

    Column(
        modifier = modifier
            .padding(vertical = 6.dp)
            .clip(RoundedCornerShape(22.dp))
            .background(Surface1.copy(alpha = 0.85f))
            .border(1.dp, GlassBorder, RoundedCornerShape(22.dp))
            .padding(horizontal = 16.dp, vertical = 10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .clip(CircleShape)
                        .background(if (state.isPlaying && state.lyricLines.isNotEmpty()) theme.c0 else MutedText)
                )
                Spacer(Modifier.width(7.dp))
                Text(
                    text = t.lyricsLabel,
                    color = PrimaryText,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    letterSpacing = 1.5.sp
                )
                if (state.lyricLines.isNotEmpty()) {
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (state.lyricsSynced) "SYNCED" else "TEXT",
                        color = theme.c0,
                        fontSize = 9.5.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Surface(
                    onClick = onFetchOnline,
                    shape = RoundedCornerShape(99.dp),
                    color = Surface2
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.Public, contentDescription = null, tint = theme.c0, modifier = Modifier.size(12.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(t.fetchOnline, color = PrimaryText, fontSize = 11.sp)
                    }
                }
                Surface(
                    onClick = onPickLrc,
                    shape = RoundedCornerShape(99.dp),
                    color = Surface2
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.Description, contentDescription = null, tint = PrimaryText, modifier = Modifier.size(12.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(t.loadLrc, color = PrimaryText, fontSize = 11.sp)
                    }
                }
                IconButton(onClick = onClose, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Rounded.Close, contentDescription = "Close", tint = MutedText, modifier = Modifier.size(16.dp))
                }
            }
        }

        Spacer(Modifier.height(8.dp))

        when {
            state.lyricsLoading -> {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("LRCLIB…", color = theme.c0, fontSize = 14.sp)
                }
            }

            state.lyricLines.isEmpty() -> {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = t.noLyricsYet,
                        color = MutedText,
                        fontSize = 13.5.sp,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(horizontal = 20.dp)
                    )
                }
            }

            else -> {
                LazyColumn(
                    state = listState,
                    contentPadding = PaddingValues(vertical = 36.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    itemsIndexed(state.lyricLines) { idx, line ->
                        val isActive = state.lyricsSynced && idx == activeIdx
                        val dist = if (state.lyricsSynced && activeIdx >= 0) abs(idx - activeIdx) else 1
                        val alpha = when {
                            !state.lyricsSynced -> 0.82f
                            isActive -> 1.0f
                            dist == 1 -> 0.56f
                            dist == 2 -> 0.36f
                            else -> 0.22f
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable(enabled = state.lyricsSynced) { onSeek(line.timeMs) }
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            if (isActive) {
                                Box(
                                    modifier = Modifier
                                        .width(3.dp)
                                        .height(22.dp)
                                        .clip(RoundedCornerShape(99.dp))
                                        .background(Brush.verticalGradient(listOf(theme.c0, theme.c2)))
                                )
                                Spacer(Modifier.width(10.dp))
                            }
                            Text(
                                text = line.text.ifBlank { "♪" },
                                color = PrimaryText.copy(alpha = alpha),
                                fontFamily = if (isActive) FontFamily.Serif else FontFamily.Default,
                                fontStyle = if (isActive) FontStyle.Italic else FontStyle.Normal,
                                fontSize = if (isActive) 22.sp else 17.sp,
                                fontWeight = if (isActive) FontWeight.SemiBold else FontWeight.Medium,
                                lineHeight = 26.sp,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LibraryScreen(
    state: SapiraUiState,
    hasPermission: Boolean,
    onRequestPermission: () -> Unit,
    onRefresh: () -> Unit,
    onOpenFiles: () -> Unit,
    onPlayTrackList: (List<SapiraTrack>, Int) -> Unit
) {
    val t = SapiraI18n.strings(state.language)
    val theme = state.theme
    var query by remember { mutableStateOf("") }
    var kindFilter by remember { mutableStateOf<MediaKind?>(null) }

    val orderLabels = listOf(t.libraryTitleSort, t.libraryArtistSort, t.libraryAlbumGroup, t.libraryFolderGroup)
    var order by remember { mutableStateOf(0) }
    val groupBy: ((SapiraTrack) -> String)? = when (order) {
        2 -> { track -> track.album.ifBlank { t.unknownGroup } }
        3 -> { track -> track.folder.ifBlank { t.unknownGroup } }
        else -> null
    }

    val filtered = remember(state.library, query, kindFilter, order, t) {
        val q = query.trim().lowercase()
        state.library.filter { item ->
            (kindFilter == null || item.kind == kindFilter) &&
                (q.isEmpty() || item.title.lowercase().contains(q) ||
                    item.artist.lowercase().contains(q) || item.album.lowercase().contains(q) ||
                    item.folder.lowercase().contains(q) || item.ext.lowercase().contains(q))
        }.sortedWith(compareBy<SapiraTrack> {
            (groupBy?.invoke(it) ?: if (order == 1) it.artist else it.title).lowercase()
        }.thenBy { it.title.lowercase() })
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp)
    ) {
        if (!hasPermission) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(Surface1)
                    .border(1.dp, GlassBorder, RoundedCornerShape(20.dp))
                    .padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(t.permissionHint, color = MutedText, fontSize = 13.sp, textAlign = TextAlign.Center)
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = onRequestPermission,
                        shape = RoundedCornerShape(99.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = theme.c0, contentColor = DarkInk)
                    ) {
                        Text(t.grantPermission, fontWeight = FontWeight.SemiBold)
                    }
                    OutlinedButton(onClick = onOpenFiles, shape = RoundedCornerShape(99.dp)) {
                        Text(t.openFiles, color = PrimaryText)
                    }
                }
            }
            return
        }

        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = MutedText) },
            trailingIcon = {
                IconButton(onClick = onRefresh) {
                    Icon(Icons.Rounded.Refresh, contentDescription = t.scanLibrary, tint = theme.c0)
                }
            },
            placeholder = { Text(t.searchPlaceholder, color = FaintText, fontSize = 13.sp) },
            singleLine = true,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        )

        Spacer(Modifier.height(8.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = kindFilter == null,
                onClick = { kindFilter = null },
                label = { Text("${t.allFilter} (${state.library.size})") },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = theme.c0.copy(alpha = 0.2f), selectedLabelColor = theme.c0)
            )
            FilterChip(
                selected = kindFilter == MediaKind.AUDIO,
                onClick = { kindFilter = MediaKind.AUDIO },
                label = { Text(t.audioFilter) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = theme.c0.copy(alpha = 0.2f), selectedLabelColor = theme.c0)
            )
            FilterChip(
                selected = kindFilter == MediaKind.VIDEO,
                onClick = { kindFilter = MediaKind.VIDEO },
                label = { Text(t.videoFilter) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = theme.c0.copy(alpha = 0.2f), selectedLabelColor = theme.c0)
            )
        }

        Spacer(Modifier.height(6.dp))

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            itemsIndexed(orderLabels) { index, label ->
                FilterChip(
                    selected = index == order,
                    onClick = { order = index },
                    label = { Text(label) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = theme.c0.copy(alpha = 0.2f), selectedLabelColor = theme.c0)
                )
            }
        }

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(6.dp),
            contentPadding = PaddingValues(bottom = 16.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            itemsIndexed(filtered, key = { _, tr -> tr.id }) { idx, item ->
                val group = groupBy?.invoke(item)
                if (group != null && (idx == 0 || groupBy.invoke(filtered[idx - 1]) != group)) {
                    Text(
                        group,
                        color = theme.c0,
                        fontFamily = FontFamily.Serif,
                        fontStyle = FontStyle.Italic,
                        fontSize = 18.sp,
                        modifier = Modifier.padding(vertical = 6.dp)
                    )
                }
                val isCurrent = state.currentTrack?.id == item.id
                TrackRowItem(
                    track = item,
                    selected = isCurrent,
                    theme = theme,
                    onClick = { onPlayTrackList(filtered, idx) }
                )
            }
        }
    }
}

@kotlin.OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PlaylistSheet(
    playlists: List<SavedPlaylist>,
    selectedId: String?,
    strings: SapiraStrings,
    theme: SapiraTheme,
    onSelect: (String?) -> Unit,
    onPlay: (SavedPlaylist, Int) -> Unit,
    onDelete: (String) -> Unit,
    onMove: (String, Int, Int) -> Unit,
    onDismiss: () -> Unit
) {
    val selected = playlists.find { it.id == selectedId }
    val listState = rememberLazyListState()
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Surface1,
        contentColor = PrimaryText
    ) {
        if (selected == null) {
            LazyColumn(contentPadding = PaddingValues(16.dp)) {
                item {
                    Text(
                        strings.savedPlaylists,
                        fontFamily = FontFamily.Serif,
                        fontStyle = FontStyle.Italic,
                        fontSize = 24.sp
                    )
                }
                items(playlists, key = { it.id }) { playlist ->
                    TextButton(onClick = { onSelect(playlist.id) }) {
                        Text("${playlist.name} (${playlist.tracks.size})", color = PrimaryText)
                    }
                }
            }
        } else {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(onClick = { onSelect(null) }) { Text("← ${strings.savedPlaylists}", color = theme.c0) }
                TextButton(onClick = { onDelete(selected.id) }) { Text(strings.deletePlaylist, color = Color(0xFFFB7185)) }
            }
            Text(
                selected.name,
                modifier = Modifier.padding(horizontal = 16.dp),
                fontFamily = FontFamily.Serif,
                fontStyle = FontStyle.Italic,
                fontSize = 22.sp
            )
            LazyColumn(
                state = listState,
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                itemsIndexed(selected.tracks) { index, track ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.weight(1f)) {
                            TrackRowItem(track, false, theme) { onPlay(selected, index) }
                        }
                        Icon(
                            Icons.Rounded.DragHandle,
                            contentDescription = strings.reorderTrack,
                            tint = theme.c0,
                            modifier = Modifier.size(48.dp).padding(10.dp)
                                .pointerInput(selected.id, index) {
                                    var dragOffset = 0f
                                    var destination = index
                                    detectDragGesturesAfterLongPress(
                                        onDragStart = { dragOffset = 0f; destination = index },
                                        onDragCancel = { dragOffset = 0f },
                                        onDragEnd = {
                                            dragOffset = 0f
                                            onMove(selected.id, index, destination)
                                        }
                                    ) { change, amount ->
                                        change.consume()
                                        dragOffset += amount.y
                                        val items = listState.layoutInfo.visibleItemsInfo
                                        val source = items.firstOrNull { it.index == index }
                                        if (source != null) {
                                            val target = source.offset + source.size / 2f + dragOffset
                                            destination = items.minByOrNull {
                                                kotlin.math.abs(it.offset + it.size / 2f - target)
                                            }?.index ?: index
                                        }
                                    }
                                }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun QueueScreen(
    state: SapiraUiState,
    onSelectIndex: (Int) -> Unit,
    onClear: () -> Unit,
    onSelectSleep: (SleepTimerOption) -> Unit,
    onSavePlaylist: (String) -> Unit,
    onDeletePlaylist: (String) -> Unit,
    onMovePlaylistTrack: (String, Int, Int) -> Unit,
    onPlayPlaylist: (SavedPlaylist, Int) -> Unit
) {
    val t = SapiraI18n.strings(state.language)
    val theme = state.theme
    var playlistsOpen by remember { mutableStateOf(false) }
    var saveDialog by remember { mutableStateOf(false) }
    var selectedPlaylistId by remember { mutableStateOf<String?>(null) }

    if (saveDialog) {
        var name by remember { mutableStateOf("") }
        AlertDialog(
            containerColor = Surface2,
            titleContentColor = PrimaryText,
            textContentColor = MutedText,
            onDismissRequest = { saveDialog = false },
            title = { Text(t.saveQueue, fontFamily = FontFamily.Serif, fontStyle = FontStyle.Italic, fontSize = 22.sp) },
            text = {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text(t.playlistName) },
                    singleLine = true
                )
            },
            confirmButton = {
                Button(
                    enabled = name.isNotBlank(),
                    shape = RoundedCornerShape(99.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = theme.c0, contentColor = DarkInk),
                    onClick = { onSavePlaylist(name); saveDialog = false }
                ) { Text(t.savePlaylist, fontWeight = FontWeight.SemiBold) }
            },
            dismissButton = {
                TextButton(onClick = { saveDialog = false }) { Text(t.cancel, color = MutedText) }
            }
        )
    }

    if (playlistsOpen) {
        PlaylistSheet(
            playlists = state.playlists,
            selectedId = selectedPlaylistId,
            strings = t,
            theme = theme,
            onSelect = { selectedPlaylistId = it },
            onPlay = onPlayPlaylist,
            onDelete = { onDeletePlaylist(it); selectedPlaylistId = null },
            onMove = onMovePlaylistTrack,
            onDismiss = { playlistsOpen = false; selectedPlaylistId = null }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { playlistsOpen = true }, shape = RoundedCornerShape(99.dp)) {
                Text(t.savedPlaylists, color = PrimaryText, fontSize = 12.5.sp)
            }
            OutlinedButton(
                enabled = state.queue.isNotEmpty(),
                onClick = { saveDialog = true },
                shape = RoundedCornerShape(99.dp)
            ) {
                Text(t.saveQueue, color = theme.c0, fontSize = 12.5.sp)
            }
        }
        Spacer(Modifier.height(6.dp))
        // Sleep Timer Strip
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.Bedtime, contentDescription = null, tint = theme.c0, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = state.sleepRemainingSec?.let { "${t.sleepTimer}: ${formatDurationMs(it * 1000L)}" }
                        ?: t.sleepTimer,
                    color = PrimaryText,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium
                )
            }
            if (state.queue.isNotEmpty()) {
                TextButton(onClick = onClear) {
                    Text(t.clearQueue, color = Color(0xFFFB7185), fontSize = 12.5.sp)
                }
            }
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            items(SleepTimerOption.entries) { opt ->
                FilterChip(
                    selected = state.sleepOption == opt,
                    onClick = { onSelectSleep(opt) },
                    label = { Text(opt.label, fontSize = 11.5.sp) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = theme.c0.copy(alpha = 0.2f), selectedLabelColor = theme.c0)
                )
            }
        }

        Spacer(Modifier.height(8.dp))

        if (state.queue.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(t.queueEmpty, color = MutedText, fontSize = 14.sp)
            }
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(6.dp),
                contentPadding = PaddingValues(bottom = 16.dp),
                modifier = Modifier.fillMaxSize()
            ) {
                itemsIndexed(state.queue, key = { idx, tr -> "${tr.id}-$idx" }) { idx, item ->
                    TrackRowItem(
                        track = item,
                        selected = idx == state.currentIndex,
                        theme = theme,
                        onClick = { onSelectIndex(idx) }
                    )
                }
            }
        }
    }
}

@Composable
private fun TrackRowItem(
    track: SapiraTrack,
    selected: Boolean,
    theme: SapiraTheme,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) theme.c0.copy(alpha = 0.13f) else Surface1)
            .border(
                width = 1.dp,
                color = if (selected) theme.c0.copy(alpha = 0.45f) else GlassBorder,
                shape = RoundedCornerShape(14.dp)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(Surface2),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = when {
                    track.kind == MediaKind.VIDEO -> Icons.Rounded.Movie
                    track.isRemote && !track.isJamendo -> Icons.Rounded.Radio
                    else -> Icons.Rounded.MusicNote
                },
                contentDescription = null,
                tint = if (selected) theme.c0 else MutedText,
                modifier = Modifier.size(19.dp)
            )
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = track.title,
                color = if (selected) theme.c0 else PrimaryText,
                fontSize = 14.5.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            val sub = buildList {
                if (track.artist.isNotBlank()) add(track.artist)
                if (track.ext.isNotBlank()) add(track.ext)
                if (track.durationMs > 0) add(formatDurationMs(track.durationMs))
            }.joinToString(" · ")
            Text(
                text = sub,
                color = MutedText,
                fontSize = 11.5.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun PrismPlayerDock(
    state: SapiraUiState,
    onTogglePlay: () -> Unit,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    onReplay10: () -> Unit,
    onForward10: () -> Unit,
    onSeek: (Long) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onToggleLyrics: () -> Unit,
    onOpenRadioHub: () -> Unit,
    onCycleSpeed: () -> Unit
) {
    val theme = state.theme
    val track = state.currentTrack
    val isLiveStream = track?.isRemote == true && state.durationMs <= 0L
    val dur = state.durationMs.coerceAtLeast(1L)
    val progress = if (isLiveStream) 1f else (state.positionMs.toFloat() / dur.toFloat()).coerceIn(0f, 1f)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 4.dp)
            .clip(RoundedCornerShape(22.dp))
            .background(GlassSurface)
            .border(1.dp, GlassBorderStrong, RoundedCornerShape(22.dp))
            .padding(horizontal = 14.dp, vertical = 8.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = formatDurationMs(state.positionMs),
                color = theme.c0,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace
            )
            Slider(
                value = progress,
                enabled = !isLiveStream,
                onValueChange = { frac -> if (!isLiveStream) onSeek((frac * dur).toLong()) },
                colors = SliderDefaults.colors(
                    thumbColor = theme.c0,
                    activeTrackColor = theme.c0,
                    inactiveTrackColor = Color.White.copy(alpha = 0.12f),
                    disabledThumbColor = Color.Transparent,
                    disabledActiveTrackColor = Color(0xFFFB7185).copy(alpha = 0.65f)
                ),
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 8.dp)
                    .height(24.dp)
            )
            Text(
                text = when {
                    isLiveStream -> "● LIVE"
                    state.durationMs > 0 -> formatDurationMs(state.durationMs)
                    else -> "--:--"
                },
                color = if (isLiveStream) Color(0xFFFB7185) else MutedText,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = if (isLiveStream) FontWeight.Bold else FontWeight.Normal
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            IconButton(onClick = onToggleShuffle, modifier = Modifier.size(34.dp)) {
                Icon(
                    Icons.Rounded.Shuffle,
                    contentDescription = "Shuffle",
                    tint = if (state.shuffle) theme.c0 else MutedText,
                    modifier = Modifier.size(18.dp)
                )
            }
            IconButton(onClick = onPrev, modifier = Modifier.size(36.dp)) {
                Icon(Icons.Rounded.SkipPrevious, contentDescription = "Previous", tint = PrimaryText)
            }
            IconButton(onClick = onReplay10, enabled = !isLiveStream, modifier = Modifier.size(34.dp)) {
                Icon(Icons.Rounded.Replay10, contentDescription = "-10s", tint = MutedText, modifier = Modifier.size(19.dp))
            }

            // Aurora Glass .bright Play/Pause Button (high-contrast dark ink on pastel accent)
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(Brush.linearGradient(listOf(theme.c0, theme.c1)))
                    .clickable(onClick = onTogglePlay),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                    contentDescription = "Play/Pause",
                    tint = DarkInk,
                    modifier = Modifier.size(26.dp)
                )
            }

            IconButton(onClick = onForward10, enabled = !isLiveStream, modifier = Modifier.size(34.dp)) {
                Icon(Icons.Rounded.Forward10, contentDescription = "+10s", tint = MutedText, modifier = Modifier.size(19.dp))
            }
            IconButton(onClick = onNext, modifier = Modifier.size(36.dp)) {
                Icon(Icons.Rounded.SkipNext, contentDescription = "Next", tint = PrimaryText)
            }

            when {
                isLiveStream -> {
                    IconButton(onClick = onOpenRadioHub, modifier = Modifier.size(34.dp)) {
                        Icon(Icons.Rounded.Radio, contentDescription = "Stations", tint = theme.c0, modifier = Modifier.size(18.dp))
                    }
                }
                track?.kind == MediaKind.AUDIO -> {
                    IconButton(onClick = onToggleLyrics, modifier = Modifier.size(34.dp)) {
                        Icon(
                            Icons.Rounded.Lyrics,
                            contentDescription = "Lyrics",
                            tint = if (state.lyricsOpen) theme.c0 else MutedText,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
                else -> {
                    TextButton(onClick = onCycleSpeed, contentPadding = PaddingValues(0.dp)) {
                        Text("${state.playbackSpeed}x", color = theme.c0, fontSize = 11.5.sp, fontFamily = FontFamily.Monospace)
                    }
                }
            }

            IconButton(onClick = onCycleRepeat, modifier = Modifier.size(34.dp)) {
                Icon(
                    imageVector = if (state.repeatMode == Player.REPEAT_MODE_ONE) Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,
                    contentDescription = "Repeat",
                    tint = if (state.repeatMode != Player.REPEAT_MODE_OFF) theme.c0 else MutedText,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}

@Composable
private fun SettingsSheetContent(
    state: SapiraUiState,
    pluginState: AndroidPluginState,
    canTrimCurrentTrack: Boolean,
    onOpenTrimEditor: () -> Unit,
    onOpenPhotos: () -> Unit,
    onOpenPdf: () -> Unit,
    onOpenPlugins: () -> Unit,
    onOpenAudiobooks: () -> Unit,
    onSelectPreset: (EqPreset) -> Unit,
    onToggleEq: (Boolean) -> Unit,
    onBandGainChange: (Int, Float) -> Unit,
    onBassBoostChange: (Int) -> Unit,
    onBoostChange: (Int) -> Unit,
    onSelectTheme: (SapiraTheme) -> Unit,
    onSelectLang: (SapiraLanguage) -> Unit,
    onCheckUpdates: () -> Unit,
    onSelectScene: (AudioScene) -> Unit
) {
    val t = SapiraI18n.strings(state.language)
    val theme = state.theme
    val uriHandler = LocalUriHandler.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 8.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(13.dp)
    ) {
        Text(
            t.settingsTitle,
            fontFamily = FontFamily.Serif,
            fontStyle = FontStyle.Italic,
            fontSize = 26.sp,
            color = PrimaryText
        )

        val prefs = LocalContext.current.getSharedPreferences("sapira_prefs", 0)
        var saving by remember { mutableStateOf(prefs.getBoolean("save_data", false)) }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(jamendoText(state.language, "Economisire date pe rețele tarifate",
                "Data saver on metered networks", "Risparmio dati su reti a consumo"),
                modifier = Modifier.weight(1f), color = PrimaryText)
            Switch(checked = saving, onCheckedChange = {
                saving = it
                prefs.edit().putBoolean("save_data", it).apply()
            })
        }
        val autoKey = org.sapira.mediaplayer.service.CarAudioLibrary.SHARE_PLAYLISTS
        var sharePlaylists by remember { mutableStateOf(prefs.getBoolean(autoKey, false)) }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = 12.dp)) {
                Text("Android Auto", color = PrimaryText, fontWeight = FontWeight.SemiBold)
                Text(jamendoText(state.language,
                    "Arată și playlisturile audio locale în mașină. Radioul și favoritele sunt disponibile implicit.",
                    "Also show local audio playlists in the car. Radio and favorites are available by default.",
                    "Mostra anche le playlist audio locali in auto. Radio e preferiti sono già disponibili."),
                    color = MutedText, fontSize = 12.sp)
            }
            Switch(checked = sharePlaylists, onCheckedChange = {
                sharePlaylists = it
                prefs.edit().putBoolean(autoKey, it).apply()
            })
        }
        var connect by remember { mutableStateOf(false) }
        OutlinedButton(onClick = { connect = true }) { Text("Sapira Connect") }
        if (connect) {
            AlertDialog(onDismissRequest = { connect = false }, title = { Text("Sapira Connect") },
                text = { Text(jamendoText(state.language,
                    "Pe aceeași rețea Wi-Fi privată, apasă Ctrl/⌘ + Shift + L în Sapira pe calculator. Scanează codul QR cu camera telefonului. Transferul se face în browser prin HTTP local, fără criptare.",
                    "On the same trusted Wi-Fi, press Ctrl/⌘ + Shift + L in Sapira on your computer. Scan the QR code with your phone camera. Transfers use local, unencrypted HTTP in your browser.",
                    "Sulla stessa rete Wi-Fi privata, premi Ctrl/⌘ + Shift + L in Sapira sul computer. Scansiona il codice QR con la fotocamera. Il trasferimento usa HTTP locale non cifrato nel browser.")) },
                confirmButton = { TextButton(onClick = { connect = false }) { Text("OK") } })
        }

        // Studio Quick Tools Row (Trim Editor · Photo Studio · PDF Reader)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                enabled = canTrimCurrentTrack,
                onClick = onOpenTrimEditor,
                shape = RoundedCornerShape(99.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Rounded.ContentCut, contentDescription = null, tint = theme.c0, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(5.dp))
                Text(
                    when (state.language) {
                        SapiraLanguage.RO -> "Editor"
                        SapiraLanguage.IT -> "Editor"
                        SapiraLanguage.EN -> "Trim"
                    },
                    color = PrimaryText,
                    fontSize = 12.sp,
                    maxLines = 1
                )
            }
            OutlinedButton(
                onClick = onOpenPhotos,
                shape = RoundedCornerShape(99.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Rounded.PhotoLibrary, contentDescription = null, tint = theme.c0, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(5.dp))
                Text("Foto", color = PrimaryText, fontSize = 12.sp, maxLines = 1)
            }
            OutlinedButton(
                onClick = onOpenPdf,
                shape = RoundedCornerShape(99.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Rounded.Description, contentDescription = null, tint = theme.c0, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(5.dp))
                Text("PDF", color = PrimaryText, fontSize = 12.sp, maxLines = 1)
            }
        }

        // Plugins & LibriVox Audiobooks Row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                onClick = onOpenPlugins,
                shape = RoundedCornerShape(99.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Rounded.Extension, contentDescription = null, tint = theme.c0, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    when (state.language) {
                        SapiraLanguage.RO -> "Pluginuri"
                        SapiraLanguage.IT -> "Plugin"
                        SapiraLanguage.EN -> "Plugins"
                    },
                    color = PrimaryText,
                    fontSize = 12.5.sp,
                    maxLines = 1
                )
            }
            if (pluginState.librivox) {
                OutlinedButton(
                    onClick = onOpenAudiobooks,
                    shape = RoundedCornerShape(99.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Headphones, contentDescription = null, tint = theme.c0, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        when (state.language) {
                            SapiraLanguage.RO -> "Cărți audio"
                            SapiraLanguage.IT -> "Audiolibri"
                            SapiraLanguage.EN -> "Audiobooks"
                        },
                        color = PrimaryText,
                        fontSize = 12.5.sp,
                        maxLines = 1
                    )
                }
            }
        }

        OutlinedButton(
            onClick = onCheckUpdates,
            shape = RoundedCornerShape(99.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(updateCheckLabel(state.language), color = theme.c0)
        }

        // Audio Lab — Interactive 5-Band Hardware Equalizer + Bass & Loudness Boost
        val bandLabels = listOf("60 Hz", "230 Hz", "910 Hz", "3.6 kHz", "14 kHz")
        val eqNonFlat = state.eqBandGainsDb.any { kotlin.math.abs(it) > 0.1f } || state.bassBoostPct > 0 || state.loudnessBoostPct > 0
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(18.dp))
                .background(Surface2)
                .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(18.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Equalizer, contentDescription = null, tint = theme.c0, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text("Audio Lab", color = PrimaryText, fontFamily = FontFamily.Serif, fontStyle = FontStyle.Italic, fontSize = 18.sp)
                        Text(t.equalizerLabel, color = MutedText, fontSize = 11.sp)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (eqNonFlat) {
                        TextButton(
                            onClick = {
                                onSelectPreset(EqPreset.FLAT)
                                onBassBoostChange(0)
                                onBoostChange(0)
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                        ) {
                            Text(
                                when (state.language) {
                                    SapiraLanguage.RO -> "Reset"
                                    SapiraLanguage.IT -> "Reset"
                                    SapiraLanguage.EN -> "Reset"
                                },
                                color = MutedText,
                                fontSize = 11.5.sp
                            )
                        }
                    }
                    Switch(checked = state.eqEnabled, onCheckedChange = onToggleEq)
                }
            }

            // Live EQ Frequency Response Curve Canvas
            androidx.compose.foundation.Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(84.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFF070911))
                    .border(1.dp, Color.White.copy(alpha = 0.08f), RoundedCornerShape(12.dp))
            ) {
                val padX = 18.dp.toPx()
                val padY = 14.dp.toPx()
                val usableW = (size.width - padX * 2f).coerceAtLeast(1f)
                val usableH = (size.height - padY * 2f).coerceAtLeast(1f)
                val midY = padY + usableH / 2f

                // Reference grid lines (+12 / 0 / -12 dB)
                drawLine(Color.White.copy(alpha = 0.16f), androidx.compose.ui.geometry.Offset(padX, midY), androidx.compose.ui.geometry.Offset(size.width - padX, midY), strokeWidth = 1.dp.toPx())
                drawLine(Color.White.copy(alpha = 0.05f), androidx.compose.ui.geometry.Offset(padX, padY), androidx.compose.ui.geometry.Offset(size.width - padX, padY), strokeWidth = 1.dp.toPx())
                drawLine(Color.White.copy(alpha = 0.05f), androidx.compose.ui.geometry.Offset(padX, size.height - padY), androidx.compose.ui.geometry.Offset(size.width - padX, size.height - padY), strokeWidth = 1.dp.toPx())

                val pts = state.eqBandGainsDb.mapIndexed { idx, gain ->
                    val x = padX + usableW * (idx / 4f)
                    val g = if (state.eqEnabled) gain.coerceIn(-12f, 12f) else 0f
                    val y = midY - (g / 12f) * (usableH / 2f)
                    androidx.compose.ui.geometry.Offset(x, y)
                }

                if (pts.size == 5) {
                    val linePath = androidx.compose.ui.graphics.Path().apply {
                        moveTo(pts[0].x, pts[0].y)
                        for (i in 0 until pts.lastIndex) {
                            val midX = (pts[i].x + pts[i + 1].x) / 2f
                            cubicTo(midX, pts[i].y, midX, pts[i + 1].y, pts[i + 1].x, pts[i + 1].y)
                        }
                    }
                    val fillPath = androidx.compose.ui.graphics.Path().apply {
                        addPath(linePath)
                        lineTo(pts.last().x, midY)
                        lineTo(pts.first().x, midY)
                        close()
                    }
                    drawPath(
                        path = fillPath,
                        color = theme.c0.copy(alpha = if (state.eqEnabled) 0.18f else 0.05f)
                    )
                    drawPath(
                        path = linePath,
                        color = if (state.eqEnabled) theme.c0 else MutedText.copy(alpha = 0.45f),
                        style = androidx.compose.ui.graphics.drawscope.Stroke(width = 2.4.dp.toPx(), cap = androidx.compose.ui.graphics.StrokeCap.Round)
                    )
                    pts.forEach { p ->
                        drawCircle(color = if (state.eqEnabled) theme.c0 else MutedText, radius = 4.5.dp.toPx(), center = p)
                        drawCircle(color = Color(0xFF070911), radius = 2.dp.toPx(), center = p)
                    }
                }
            }

            // Preset Chips
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(EqPreset.entries) { preset ->
                    FilterChip(
                        selected = state.eqPreset == preset,
                        onClick = { onSelectPreset(preset) },
                        label = { Text(preset.label, fontSize = 12.sp, maxLines = 1, softWrap = false) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = theme.c0.copy(alpha = 0.2f),
                            selectedLabelColor = theme.c0
                        )
                    )
                }
            }

            // 5 Manual Band Sliders (-12 dB .. +12 dB)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                state.eqBandGainsDb.forEachIndexed { idx, gain ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = bandLabels.getOrElse(idx) { "B${idx + 1}" },
                            color = MutedText,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.width(50.dp)
                        )
                        Slider(
                            value = gain,
                            onValueChange = { onBandGainChange(idx, it) },
                            valueRange = -12f..12f,
                            modifier = Modifier.weight(1f).height(30.dp),
                            colors = SliderDefaults.colors(
                                thumbColor = if (state.eqEnabled) theme.c0 else MutedText,
                                activeTrackColor = if (state.eqEnabled) theme.c1 else MutedText.copy(alpha = 0.4f),
                                inactiveTrackColor = Color.White.copy(alpha = 0.1f)
                            )
                        )
                        Text(
                            text = "%+.1f".format(gain),
                            color = if (state.eqEnabled && kotlin.math.abs(gain) > 0.1f) theme.c0 else MutedText,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.width(38.dp)
                        )
                    }
                }
            }

            // Hardware Bass Boost (0..100%)
            Column {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Bass Boost", color = PrimaryText, fontSize = 13.sp)
                    Text("${state.bassBoostPct}%", color = theme.c0, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                }
                Slider(
                    value = state.bassBoostPct.toFloat(),
                    onValueChange = { onBassBoostChange(it.toInt()) },
                    valueRange = 0f..100f,
                    modifier = Modifier.height(32.dp),
                    colors = SliderDefaults.colors(thumbColor = theme.c0, activeTrackColor = theme.c1)
                )
            }

            // Hardware Loudness Enhancer (100%..200% volume)
            Column {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(t.loudnessBoost, color = PrimaryText, fontSize = 13.sp)
                    Text("${100 + state.loudnessBoostPct}%", color = theme.c0, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                }
                Slider(
                    value = state.loudnessBoostPct.toFloat(),
                    onValueChange = { onBoostChange(it.toInt()) },
                    valueRange = 0f..100f,
                    modifier = Modifier.height(32.dp),
                    colors = SliderDefaults.colors(thumbColor = theme.c0, activeTrackColor = theme.c1)
                )
            }
        }

        // Aurora Glass Themes
        val visibleThemes = remember(pluginState.solarisTheme) {
            SapiraTheme.entries.filter { it != SapiraTheme.SOLARIS || pluginState.solarisTheme }
        }
        Text(t.themeLabel, color = MutedText, fontSize = 12.5.sp)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(visibleThemes) { th ->
                FilterChip(
                    selected = state.theme == th,
                    onClick = { onSelectTheme(th) },
                    leadingIcon = {
                        Box(
                            Modifier
                                .size(10.dp)
                                .clip(CircleShape)
                                .background(th.c0)
                        )
                    },
                    label = { Text(th.label) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = th.c0.copy(alpha = 0.18f), selectedLabelColor = th.c0)
                )
            }
        }

        Text(
            when (state.language) {
                SapiraLanguage.EN -> "Audio chamber scene"
                SapiraLanguage.RO -> "Scenă audio"
                SapiraLanguage.IT -> "Scena audio"
            },
            color = MutedText,
            fontSize = 12.5.sp
        )
        val visibleScenes = remember(pluginState.analogVu, pluginState.spectrumRack) {
            AudioScene.entries.filter { sc ->
                when (sc) {
                    AudioScene.ANALOG_VU -> pluginState.analogVu
                    AudioScene.SPECTRUM_RACK -> pluginState.spectrumRack
                    else -> true
                }
            }
        }
        visibleScenes.chunked(3).forEach { scenes ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                scenes.forEach { scene ->
                    FilterChip(
                        selected = state.audioScene == scene,
                        onClick = { onSelectScene(scene) },
                        label = { Text(scene.label(state.language)) },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = theme.c0.copy(alpha = 0.2f), selectedLabelColor = theme.c0)
                    )
                }
            }
        }

        // Language (EN / RO / IT)
        Text(t.languageLabel, color = MutedText, fontSize = 12.5.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SapiraLanguage.entries.forEach { lang ->
                FilterChip(
                    selected = state.language == lang,
                    onClick = { onSelectLang(lang) },
                    label = { Text(lang.label) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = theme.c0.copy(alpha = 0.2f), selectedLabelColor = theme.c0)
                )
            }
        }

        val (about, version, developer) = when (state.language) {
            SapiraLanguage.RO -> Triple("Despre", "Versiune", "Dezvoltat de Sapira Dev")
            SapiraLanguage.IT -> Triple("Informazioni", "Versione", "Sviluppato da Sapira Dev")
            SapiraLanguage.EN -> Triple("About", "Version", "Developed by Sapira Dev")
        }
        HorizontalDivider(color = GlassBorder)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(about, color = theme.c0, fontWeight = FontWeight.SemiBold)
            Text("Sapira Media Player", color = PrimaryText)
            Text("$version · ${org.sapira.mediaplayer.BuildConfig.VERSION_NAME} (${org.sapira.mediaplayer.BuildConfig.VERSION_CODE})", color = MutedText)
            Text(developer, color = MutedText)
        }

        TextButton(onClick = { uriHandler.openUri("https://sapiraplayer.pages.dev/privacy.html") }) {
            Text(
                when (state.language) {
                    SapiraLanguage.RO -> "Politica de confidențialitate"
                    SapiraLanguage.IT -> "Informativa sulla privacy"
                    SapiraLanguage.EN -> "Privacy policy"
                },
                color = theme.c0
            )
        }
    }
}

@Composable
private fun NavPill(
    selected: Boolean,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    theme: SapiraTheme,
    onClick: () -> Unit
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(99.dp),
        color = if (selected) theme.c0.copy(alpha = 0.16f) else Color.Transparent,
        modifier = if (selected) Modifier.border(1.dp, theme.c0.copy(alpha = 0.35f), RoundedCornerShape(99.dp)) else Modifier
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 15.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (selected) theme.c0 else MutedText,
                modifier = Modifier.size(17.dp)
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = label,
                color = if (selected) PrimaryText else MutedText,
                fontSize = 12.5.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal
            )
        }
    }
}

private fun formatDurationMs(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val hrs = totalSec / 3600L
    val mins = (totalSec % 3600L) / 60L
    val secs = totalSec % 60L
    return if (hrs > 0) {
        "%d:%02d:%02d".format(hrs, mins, secs)
    } else {
        "%d:%02d".format(mins, secs)
    }
}
