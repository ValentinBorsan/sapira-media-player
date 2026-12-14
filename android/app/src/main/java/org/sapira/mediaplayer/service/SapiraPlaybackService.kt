package org.sapira.mediaplayer.service

import android.app.PendingIntent
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.media3.common.MediaItem
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaLibraryService.MediaLibrarySession
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import org.sapira.mediaplayer.data.RadioRepository
import org.sapira.mediaplayer.MainActivity

@OptIn(UnstableApi::class)
class SapiraPlaybackService : MediaLibraryService() {

    private val libraryScope = MainScope()
    private val library by lazy { CarAudioLibrary(preferences, libraryScope) }
    private var mediaSession: MediaLibrarySession? = null
    private val positionHandler = Handler(Looper.getMainLooper())
    private val network by lazy { getSystemService(android.net.ConnectivityManager::class.java) }
    private val preferences by lazy { getSharedPreferences("sapira_prefs", MODE_PRIVATE) }
    private val preferenceListener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        when (key) {
            "save_data" -> updateDataSaver()
            "lang", "playlists", RadioRepository.FAV_PREF_KEY, RadioRepository.LAST_RADIO_KEY,
            CarAudioLibrary.SHARE_PLAYLISTS -> mediaSession?.let(library::refresh)
        }
    }
    private val networkListener = object : android.net.ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: android.net.Network, caps: android.net.NetworkCapabilities) {
            updateDataSaver()
        }
    }

    private fun updateDataSaver() {
        val player = mediaSession?.player ?: return
        val enabled = preferences.getBoolean("save_data", false) && network.isActiveNetworkMetered &&
            player.currentMediaItem?.localConfiguration?.uri?.scheme in listOf("https", "http")
        player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
            .setMaxVideoSize(if (enabled) 854 else Int.MAX_VALUE, if (enabled) 480 else Int.MAX_VALUE)
            .setMaxVideoBitrate(if (enabled) 900_000 else Int.MAX_VALUE)
            .setMaxAudioBitrate(if (enabled) 128_000 else Int.MAX_VALUE)
            .build()
    }

    private val savePosition = object : Runnable {
        override fun run() {
            val player = mediaSession?.player ?: return
            if (!player.isPlaying) return
            rememberPosition(player)
            positionHandler.postDelayed(this, 5_000L)
        }
    }

    private fun rememberPosition(player: Player) {
        if (player.isCurrentMediaItemSeekable) {
            writePosition(player.currentMediaItem, player.currentPosition, player.duration)
        }
    }

    private fun writePosition(item: MediaItem?, position: Long, duration: Long, finished: Boolean = false) {
        val uri = item?.localConfiguration?.uri ?: return
        if (uri.scheme != "content" && uri.scheme != "file") return
        val editor = getSharedPreferences("sapira_positions", MODE_PRIVATE).edit()
        val key = uri.toString()
        if (finished || position < 5_000L || (duration > 0 && duration - position < 5_000L)) {
            editor.remove(key)
        } else {
            editor.putLong(key, position)
        }
        editor.apply()
    }

    @OptIn(UnstableApi::class)
    override fun onCreate() {
        super.onCreate()

        val audioAttributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(
                /* minBufferMs = */ 25_000,
                /* maxBufferMs = */ 60_000,
                /* bufferForPlaybackMs = */ 900,
                /* bufferForPlaybackAfterRebufferMs = */ 1_800
            )
            .setBackBuffer(15_000, true)
            .setPrioritizeTimeOverSizeThresholds(true)
            .build()

        val player = ExoPlayer.Builder(this)
            .setMediaSourceFactory(SapiraMediaSourceFactory(this))
            .setLoadControl(loadControl)
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()

        AudioFxEngine.bindAudioSession(player.audioSessionId)
        PlaybackWidget.player = player
        player.addListener(object : Player.Listener {
            private var attempts = 0
            private val resetAttempts = Runnable { attempts = 0 }
            private val reconnect = Runnable {
                if (player.playWhenReady && player.playerError != null &&
                    player.currentMediaItem?.mediaId?.startsWith("radio-") == true) {
                    player.seekToDefaultPosition()
                    player.prepare()
                }
            }

            override fun onTimelineChanged(timeline: androidx.media3.common.Timeline, reason: Int) {
                if (reason == Player.TIMELINE_CHANGE_REASON_PLAYLIST_CHANGED) CarAudioLibrary.syncTracks(player)
            }

            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                val entry = mediaItem?.localConfiguration?.tag as? CarAudioLibrary.Entry
                entry?.station?.let { RadioRepository.saveLastRadio(preferences, it) }
            }

            override fun onEvents(player: Player, events: Player.Events) {
                if (events.contains(Player.EVENT_MEDIA_ITEM_TRANSITION)) updateDataSaver()
                if (events.containsAny(Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_MEDIA_METADATA_CHANGED,
                        Player.EVENT_PLAY_WHEN_READY_CHANGED, Player.EVENT_PLAYBACK_STATE_CHANGED)) {
                    PlaybackWidget.refresh(this@SapiraPlaybackService)
                }
                if (!player.playWhenReady || events.contains(Player.EVENT_MEDIA_ITEM_TRANSITION)) {
                    positionHandler.removeCallbacks(reconnect)
                    attempts = 0
                }
            }

            override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
                if (error.errorCode !in setOf(
                        androidx.media3.common.PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
                        androidx.media3.common.PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,
                        androidx.media3.common.PlaybackException.ERROR_CODE_IO_UNSPECIFIED
                    ) || player.currentMediaItem?.mediaId?.startsWith("radio-") != true ||
                    !player.playWhenReady || attempts >= 5) return
                positionHandler.removeCallbacks(reconnect)
                positionHandler.postDelayed(reconnect, 2000L shl attempts++)
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                positionHandler.removeCallbacks(resetAttempts)
                if (isPlaying) positionHandler.postDelayed(resetAttempts, 30_000L)
                positionHandler.removeCallbacks(savePosition)
                if (isPlaying) positionHandler.postDelayed(savePosition, 5_000L)
                else rememberPosition(player)
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) {
                    writePosition(player.currentMediaItem, 0L, 0L, finished = true)
                }
            }

            override fun onPositionDiscontinuity(
                oldPosition: Player.PositionInfo,
                newPosition: Player.PositionInfo,
                reason: Int
            ) {
                if (oldPosition.mediaItem?.mediaId != newPosition.mediaItem?.mediaId) {
                    writePosition(
                        oldPosition.mediaItem,
                        oldPosition.contentPositionMs,
                        0L,
                        finished = reason == Player.DISCONTINUITY_REASON_AUTO_TRANSITION
                    )
                } else if (reason == Player.DISCONTINUITY_REASON_SEEK) {
                    rememberPosition(player)
                }
            }

            override fun onAudioSessionIdChanged(audioSessionId: Int) {
                AudioFxEngine.bindAudioSession(audioSessionId)
            }
        })

        val sessionActivityIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        mediaSession = MediaLibrarySession.Builder(this, player, library)
            .setSessionActivity(sessionActivityIntent)
            .build()
        preferences.registerOnSharedPreferenceChangeListener(preferenceListener)
        runCatching { network.registerDefaultNetworkCallback(networkListener, positionHandler) }
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? {
        return mediaSession
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        val player = mediaSession?.player
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        libraryScope.cancel()
        CarAudioLibrary.syncTracks(null)
        preferences.unregisterOnSharedPreferenceChangeListener(preferenceListener)
        runCatching { network.unregisterNetworkCallback(networkListener) }
        positionHandler.removeCallbacksAndMessages(null)
        PlaybackWidget.player = null
        PlaybackWidget.refresh(this)
        mediaSession?.player?.let(::rememberPosition)
        AudioFxEngine.release()
        mediaSession?.run {
            player.release()
            release()
            mediaSession = null
        }
        super.onDestroy()
    }
}
