package org.sapira.mediaplayer.ui

import android.content.Context
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Extension
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import org.sapira.mediaplayer.model.SapiraLanguage
import org.sapira.mediaplayer.model.SapiraTheme
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory

internal const val ANDROID_PLUGIN_ANALOG_VU = "org.sapira.analog-vu"
internal const val ANDROID_PLUGIN_LIBRIVOX = "org.sapira.librivox"
internal const val ANDROID_PLUGIN_SPECTRUM_RACK = "org.sapira.spectrum-rack"
internal const val ANDROID_PLUGIN_SOLARIS = "org.sapira.solaris-theme"

internal data class AndroidPluginState(
    val analogVu: Boolean = true,
    val librivox: Boolean = true,
    val spectrumRack: Boolean = false,
    val solarisTheme: Boolean = false
)

internal data class AndroidUserFeed(
    val title: String,
    val author: String,
    val url: String,
    val isStream: Boolean
)

internal data class AndroidUserPlugin(
    val id: String,
    val name: String,
    val version: String,
    val author: String,
    val license: String,
    val description: String,
    val feeds: List<AndroidUserFeed>
)

internal data class AndroidPluginCheckResult(
    val ok: Boolean,
    val plugin: AndroidUserPlugin? = null,
    val copyrightBlocked: Boolean = false,
    val reason: String? = null
)

private val blockedCopyrightTerms = listOf(
    "piratebay", "1337x", "rarbg", "yts.", "yify", "nyaa.si", "rutracker", "filelist",
    "torrent", "magnet:", "warez", "cracked", "keygen", "streamrip", "yt-dlp", "youtube-dl",
    "spotify-dl", "spotdl", "deezer-dl", "deemix", "tidal-dl", "widevine", "drm-bypass",
    "drm bypass", "remove drm", "mp3skull", "mp3juices", "y2mate", "flvto", "savefrom",
    "fmovies", "123movies", "soap2day", "putlocker", "libgen", "z-lib", "real-debrid", "free-iptv"
)

private val blockedCommercialDomains = listOf(
    "youtube.com", "youtu.be", "spotify.com", "music.apple.com", "netflix.com",
    "disneyplus.com", "hbomax.com", "max.com", "primevideo.com", "deezer.com",
    "tidal.com", "qobuz.com", "hulu.com", "audible.com"
)

private fun isPrivateHost(host: String): Boolean {
    val h = host.lowercase().trim('[', ']')
    return h.isBlank() || h == "localhost" || h == "0.0.0.0" || h == "::1" ||
        h.endsWith(".local") || h.endsWith(".internal") ||
        Regex("^127\\.|^10\\.|^192\\.168\\.|^169\\.254\\.|^172\\.(1[6-9]|2\\d|3[01])\\.").containsMatchIn(h)
}

internal fun validateAndroidPluginJson(rawText: String): AndroidPluginCheckResult {
    if (rawText.toByteArray().size > 512 * 1024) {
        return AndroidPluginCheckResult(false, reason = "Plugin file exceeds 512 KB.")
    }
    if (Regex("<script\\b|\\beval\\s*\\(|\\bnew\\s+Function|javascript:", RegexOption.IGNORE_CASE).containsMatchIn(rawText)) {
        return AndroidPluginCheckResult(false, reason = "Executable script patterns are not allowed.")
    }
    val obj = try { JSONObject(rawText) } catch (_: Exception) {
        return AndroidPluginCheckResult(false, reason = "Invalid JSON syntax.")
    }
    val id = obj.optString("id").trim().lowercase()
    val name = obj.optString("name").trim()
    val version = obj.optString("version").trim()
    val author = obj.optString("author").trim()
    val license = obj.optString("license").trim()
    val description = obj.optString("description").trim()
    val kind = obj.optString("kind").trim()
    val rights = obj.optString("rightsDeclaration").trim()

    if (!Regex("^[a-z0-9][a-z0-9.-]{2,63}$").matches(id) || id.startsWith("org.sapira.")) {
        return AndroidPluginCheckResult(false, reason = "Invalid plugin id (use reverse-domain, not org.sapira.*).")
    }
    if (name.isBlank() || version.isBlank() || author.isBlank() || license.isBlank()) {
        return AndroidPluginCheckResult(false, reason = "Missing required metadata (name, version, author, license).")
    }
    if (rights != "legal-and-authorized") {
        return AndroidPluginCheckResult(
            false,
            copyrightBlocked = true,
            reason = "Missing rightsDeclaration: \"legal-and-authorized\"."
        )
    }
    val metaBlob = "$id $name $author $license $description".lowercase()
    blockedCopyrightTerms.firstOrNull { it in metaBlob }?.let { term ->
        return AndroidPluginCheckResult(
            false,
            copyrightBlocked = true,
            reason = "Blocked by anti-piracy / copyright policy (\"$term\")."
        )
    }
    if (kind != "source") {
        return AndroidPluginCheckResult(false, reason = "Mobile user plugins currently support kind: \"source\".")
    }
    val rawFeeds = obj.optJSONArray("feeds")
        ?: return AndroidPluginCheckResult(false, reason = "Source plugin must include a non-empty feeds array.")
    if (rawFeeds.length() == 0 || rawFeeds.length() > 100) {
        return AndroidPluginCheckResult(false, reason = "Feeds count must be between 1 and 100.")
    }
    val feeds = mutableListOf<AndroidUserFeed>()
    for (i in 0 until rawFeeds.length()) {
        val f = rawFeeds.optJSONObject(i) ?: continue
        val fTitle = f.optString("title").trim()
        val fAuthor = f.optString("author").trim()
        val fUrl = f.optString("url").trim()
        val isStream = f.optString("kind") == "stream"
        if (fTitle.isBlank() || !fUrl.startsWith("https://", ignoreCase = true)) {
            return AndroidPluginCheckResult(false, reason = "Each feed requires a title and an https:// URL.")
        }
        val feedBlob = "$fTitle $fAuthor $fUrl".lowercase()
        blockedCopyrightTerms.firstOrNull { it in feedBlob }?.let { term ->
            return AndroidPluginCheckResult(
                false,
                copyrightBlocked = true,
                reason = "Blocked by anti-piracy / copyright policy (\"$term\")."
            )
        }
        val parsed = try { URL(fUrl) } catch (_: Exception) {
            return AndroidPluginCheckResult(false, reason = "Invalid URL: $fUrl")
        }
        if (isPrivateHost(parsed.host)) {
            return AndroidPluginCheckResult(false, reason = "Local/private network URLs are not allowed.")
        }
        blockedCommercialDomains.firstOrNull { parsed.host.equals(it, true) || parsed.host.endsWith(".$it", true) }?.let { dom ->
            return AndroidPluginCheckResult(
                false,
                copyrightBlocked = true,
                reason = "Blocked commercial platform domain ($dom)."
            )
        }
        feeds.add(AndroidUserFeed(fTitle, fAuthor, fUrl, isStream))
    }
    if (feeds.isEmpty()) {
        return AndroidPluginCheckResult(false, reason = "No valid feeds found.")
    }
    return AndroidPluginCheckResult(
        ok = true,
        plugin = AndroidUserPlugin(id, name, version, author, license, description, feeds)
    )
}

internal fun loadAndroidPluginState(context: Context): AndroidPluginState {
    val prefs = context.getSharedPreferences("sapira_plugins", Context.MODE_PRIVATE)
    return AndroidPluginState(
        analogVu = prefs.getBoolean(ANDROID_PLUGIN_ANALOG_VU, true),
        librivox = prefs.getBoolean(ANDROID_PLUGIN_LIBRIVOX, true),
        spectrumRack = prefs.getBoolean(ANDROID_PLUGIN_SPECTRUM_RACK, false),
        solarisTheme = prefs.getBoolean(ANDROID_PLUGIN_SOLARIS, false)
    )
}

internal fun saveAndroidPluginState(context: Context, state: AndroidPluginState) {
    context.getSharedPreferences("sapira_plugins", Context.MODE_PRIVATE).edit()
        .putBoolean(ANDROID_PLUGIN_ANALOG_VU, state.analogVu)
        .putBoolean(ANDROID_PLUGIN_LIBRIVOX, state.librivox)
        .putBoolean(ANDROID_PLUGIN_SPECTRUM_RACK, state.spectrumRack)
        .putBoolean(ANDROID_PLUGIN_SOLARIS, state.solarisTheme)
        .apply()
}

private fun loadAndroidUserPlugins(context: Context): List<AndroidUserPlugin> {
    val raw = context.getSharedPreferences("sapira_plugins", Context.MODE_PRIVATE)
        .getString("user_plugins_json", null) ?: return emptyList()
    val arr = try { JSONArray(raw) } catch (_: Exception) { return emptyList() }
    val out = mutableListOf<AndroidUserPlugin>()
    for (i in 0 until arr.length()) {
        val item = arr.optString(i) ?: continue
        val checked = validateAndroidPluginJson(item)
        if (checked.ok && checked.plugin != null) out.add(checked.plugin)
    }
    return out
}

private fun saveAndroidUserPluginsRaw(context: Context, rawList: List<String>) {
    val arr = JSONArray()
    rawList.forEach(arr::put)
    context.getSharedPreferences("sapira_plugins", Context.MODE_PRIVATE).edit()
        .putString("user_plugins_json", arr.toString())
        .apply()
}

private fun loadAndroidUserPluginsRaw(context: Context): List<String> {
    val raw = context.getSharedPreferences("sapira_plugins", Context.MODE_PRIVATE)
        .getString("user_plugins_json", null) ?: return emptyList()
    val arr = try { JSONArray(raw) } catch (_: Exception) { return emptyList() }
    return (0 until arr.length()).mapNotNull { arr.optString(it).takeIf { s -> s.isNotBlank() } }
}

internal data class MobileLibriVoxBook(
    val id: String,
    val title: String,
    val author: String,
    val language: String,
    val totalTime: String,
    val rssUrl: String
)

internal data class MobileChapter(
    val title: String,
    val audioUrl: String
)

private suspend fun fetchHttpsText(urlString: String): String = withContext(Dispatchers.IO) {
    val conn = URL(urlString).openConnection() as HttpURLConnection
    try {
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.setRequestProperty("User-Agent", "SapiraMediaPlayer-Android/0.1.15")
        check(conn.responseCode in 200..299) { "HTTP ${conn.responseCode}" }
        conn.inputStream.bufferedReader().use { it.readText() }
    } finally {
        conn.disconnect()
    }
}

private suspend fun fetchLibriVoxBooks(query: String): List<MobileLibriVoxBook> = withContext(Dispatchers.IO) {
    val base = "https://librivox.org/api/feed/audiobooks/?format=json&limit=24"
    val url = if (query.isBlank()) base else "$base&title=${URLEncoder.encode("^${query.trim()}", "UTF-8")}"
    val text = fetchHttpsText(url)
    val root = JSONObject(text)
    val booksNode = root.opt("books")
    val list = mutableListOf<JSONObject>()
    when (booksNode) {
        is JSONArray -> for (i in 0 until booksNode.length()) booksNode.optJSONObject(i)?.let(list::add)
        is JSONObject -> {
            val keys = booksNode.keys()
            while (keys.hasNext()) booksNode.optJSONObject(keys.next())?.let(list::add)
        }
    }
    list.mapNotNull { b ->
        val rss = b.optString("url_rss").trim()
        if (!rss.startsWith("https://", true)) return@mapNotNull null
        val authorsArr = b.optJSONArray("authors")
        val author = buildString {
            if (authorsArr != null) {
                for (i in 0 until authorsArr.length()) {
                    val a = authorsArr.optJSONObject(i) ?: continue
                    val full = listOf(a.optString("first_name"), a.optString("last_name"))
                        .filter { it.isNotBlank() }.joinToString(" ")
                    if (full.isNotBlank()) {
                        if (isNotEmpty()) append(", ")
                        append(full)
                    }
                }
            }
        }.ifBlank { "Public Domain" }
        MobileLibriVoxBook(
            id = b.optString("id", rss),
            title = b.optString("title", "Audiobook").trim(),
            author = author,
            language = b.optString("language", "English").trim(),
            totalTime = b.optString("totaltime", "").trim(),
            rssUrl = rss
        )
    }
}

private suspend fun fetchRssAudioItems(rssUrl: String): List<MobileChapter> = withContext(Dispatchers.IO) {
    val xml = fetchHttpsText(rssUrl)
    val factory = XmlPullParserFactory.newInstance()
    val parser = factory.newPullParser()
    parser.setInput(xml.reader())
    val chapters = mutableListOf<MobileChapter>()
    var inItem = false
    var title = ""
    var audioUrl = ""
    var event = parser.eventType
    while (event != XmlPullParser.END_DOCUMENT) {
        when (event) {
            XmlPullParser.START_TAG -> when (parser.name.lowercase()) {
                "item" -> { inItem = true; title = ""; audioUrl = "" }
                "title" -> if (inItem) title = parser.nextText().trim()
                "enclosure" -> if (inItem) {
                    val u = parser.getAttributeValue(null, "url")?.trim() ?: ""
                    if (u.startsWith("https://", true) || u.startsWith("http://", true)) {
                        audioUrl = if (u.startsWith("http://", true)) "https://${u.substring(7)}" else u
                    }
                }
            }
            XmlPullParser.END_TAG -> if (parser.name.equals("item", true) && inItem) {
                if (audioUrl.isNotBlank()) {
                    chapters.add(MobileChapter(title.ifBlank { "Chapter ${chapters.size + 1}" }, audioUrl))
                }
                inItem = false
            }
        }
        event = parser.next()
    }
    chapters
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun AndroidPluginsSheet(
    language: SapiraLanguage,
    theme: SapiraTheme,
    pluginState: AndroidPluginState,
    onUpdatePluginState: (AndroidPluginState) -> Unit,
    onOpenLibriVox: () -> Unit,
    onPlayStream: (url: String, title: String) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var userPlugins by remember { mutableStateOf(loadAndroidUserPlugins(context)) }
    var banner by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

    val jsonPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        try {
            val raw = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: ""
            val res = validateAndroidPluginJson(raw)
            if (!res.ok || res.plugin == null) {
                val prefix = if (res.copyrightBlocked) {
                    when (language) {
                        SapiraLanguage.RO -> "Blocat (drepturi de autor): "
                        SapiraLanguage.IT -> "Bloccato (copyright): "
                        SapiraLanguage.EN -> "Blocked (copyright policy): "
                    }
                } else ""
                banner = false to "$prefix${res.reason ?: "Invalid plugin"}"
            } else {
                val existingRaw = loadAndroidUserPluginsRaw(context).filterNot {
                    validateAndroidPluginJson(it).plugin?.id == res.plugin.id
                }
                saveAndroidUserPluginsRaw(context, listOf(raw) + existingRaw)
                userPlugins = loadAndroidUserPlugins(context)
                banner = true to "${res.plugin.name} v${res.plugin.version}"
            }
        } catch (_: Exception) {
            banner = false to "Could not read plugin file."
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Color(0xFF0A0D18),
        contentColor = Color.White
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Icon(Icons.Rounded.Extension, contentDescription = null, tint = theme.c0)
                    Column {
                        Text(
                            text = when (language) {
                                SapiraLanguage.RO -> "Pluginuri Sapira"
                                SapiraLanguage.IT -> "Plugin Sapira"
                                SapiraLanguage.EN -> "Sapira Plugins"
                            },
                            fontFamily = FontFamily.Serif,
                            fontStyle = FontStyle.Italic,
                            fontSize = 22.sp
                        )
                        Text(
                            text = when (language) {
                                SapiraLanguage.RO -> "100% legale · Verificate anti-piraterie"
                                SapiraLanguage.IT -> "100% legali · Verificati anti-pirateria"
                                SapiraLanguage.EN -> "100% legal · Anti-piracy verified"
                            },
                            fontSize = 11.sp,
                            color = Color(0xFFB4B8CC)
                        )
                    }
                }
                OutlinedButton(
                    onClick = { jsonPicker.launch(arrayOf("application/json", "text/plain", "*/*")) },
                    shape = RoundedCornerShape(99.dp)
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = null, tint = theme.c0, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(".json", color = theme.c0, fontSize = 12.sp)
                }
            }

            banner?.let { (ok, msg) ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (ok) theme.c0.copy(alpha = 0.14f) else Color(0xFFF87171).copy(alpha = 0.16f))
                        .border(1.dp, if (ok) theme.c0.copy(alpha = 0.4f) else Color(0xFFF87171).copy(alpha = 0.5f), RoundedCornerShape(12.dp))
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        if (ok) Icons.Rounded.VerifiedUser else Icons.Rounded.Warning,
                        contentDescription = null,
                        tint = if (ok) theme.c0 else Color(0xFFFCA5A5),
                        modifier = Modifier.size(16.dp)
                    )
                    Text(msg, fontSize = 12.sp, color = if (ok) theme.c0 else Color(0xFFFCA5A5))
                }
            }

            LazyColumn(
                modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                item {
                    PluginToggleCard(
                        icon = Icons.Rounded.GraphicEq,
                        title = "Analog VU & Scope",
                        subtitle = when (language) {
                            SapiraLanguage.RO -> "Scenă audio cu VU-metre stereo și osciloscop."
                            SapiraLanguage.IT -> "Scena audio con VU-meter stereo e oscilloscopio."
                            SapiraLanguage.EN -> "Stereo analog VU meters & oscilloscope audio scene."
                        },
                        badge = "MIT",
                        enabled = pluginState.analogVu,
                        accent = theme.c0,
                        onToggle = { onUpdatePluginState(pluginState.copy(analogVu = it)) }
                    )
                }
                item {
                    PluginToggleCard(
                        icon = Icons.Rounded.Headphones,
                        title = "LibriVox Audiobooks",
                        subtitle = when (language) {
                            SapiraLanguage.RO -> "Cărți audio 100% din domeniul public."
                            SapiraLanguage.IT -> "Audiolibri 100% di pubblico dominio."
                            SapiraLanguage.EN -> "100% Public Domain classic audiobooks."
                        },
                        badge = "Public Domain",
                        enabled = pluginState.librivox,
                        accent = theme.c0,
                        onToggle = { onUpdatePluginState(pluginState.copy(librivox = it)) },
                        actionLabel = if (pluginState.librivox) {
                            when (language) {
                                SapiraLanguage.RO -> "Deschide"
                                SapiraLanguage.IT -> "Apri"
                                SapiraLanguage.EN -> "Open"
                            }
                        } else null,
                        onAction = {
                            onDismiss()
                            onOpenLibriVox()
                        }
                    )
                }
                item {
                    PluginToggleCard(
                        icon = Icons.Rounded.GraphicEq,
                        title = "Neon Spectrum Rack",
                        subtitle = when (language) {
                            SapiraLanguage.RO -> "Analizor LED + vectorscop stereo Lissajous."
                            SapiraLanguage.IT -> "Analizzatore LED + vettorscopio stereo."
                            SapiraLanguage.EN -> "Segmented LED spectrum + stereo vectorscope."
                        },
                        badge = "MIT",
                        enabled = pluginState.spectrumRack,
                        accent = theme.c0,
                        onToggle = { onUpdatePluginState(pluginState.copy(spectrumRack = it)) }
                    )
                }
                item {
                    PluginToggleCard(
                        icon = Icons.Rounded.Palette,
                        title = "Solaris Aurora Theme",
                        subtitle = when (language) {
                            SapiraLanguage.RO -> "Temă premium Obsidian + Solar Gold & Violet."
                            SapiraLanguage.IT -> "Tema Obsidian + Solar Gold & Violet."
                            SapiraLanguage.EN -> "Obsidian + Solar Gold & Violet Prism theme."
                        },
                        badge = "MIT",
                        enabled = pluginState.solarisTheme,
                        accent = theme.c0,
                        onToggle = { onUpdatePluginState(pluginState.copy(solarisTheme = it)) }
                    )
                }
                items(userPlugins, key = { it.id }) { up ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(Color(0xFF121728))
                            .border(1.dp, theme.c0.copy(alpha = 0.3f), RoundedCornerShape(16.dp))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(up.name, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                                Text("${up.author} · ${up.license}", fontSize = 11.sp, color = Color(0xFFB4B8CC))
                            }
                            IconButton(onClick = {
                                val nextRaw = loadAndroidUserPluginsRaw(context).filterNot {
                                    validateAndroidPluginJson(it).plugin?.id == up.id
                                }
                                saveAndroidUserPluginsRaw(context, nextRaw)
                                userPlugins = loadAndroidUserPlugins(context)
                            }) {
                                Icon(Icons.Rounded.Delete, contentDescription = "Uninstall", tint = Color(0xFFFCA5A5))
                            }
                        }
                        up.feeds.forEach { feed ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFF0A0D18))
                                    .clickable {
                                        if (feed.isStream) {
                                            onPlayStream(feed.url, feed.title)
                                            onDismiss()
                                        } else {
                                            scope.launch {
                                                try {
                                                    val eps = fetchRssAudioItems(feed.url)
                                                    val first = eps.firstOrNull()
                                                    if (first != null) {
                                                        onPlayStream(first.audioUrl, first.title)
                                                        onDismiss()
                                                    } else {
                                                        banner = false to "No audio items found in feed."
                                                    }
                                                } catch (_: Exception) {
                                                    banner = false to "Could not load RSS feed."
                                                }
                                            }
                                        }
                                    }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(feed.title, fontSize = 12.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = theme.c0, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PluginToggleCard(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    badge: String,
    enabled: Boolean,
    accent: Color,
    onToggle: (Boolean) -> Unit,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Color(0xFF121728))
            .border(1.dp, if (enabled) accent.copy(alpha = 0.35f) else Color.White.copy(alpha = 0.1f), RoundedCornerShape(16.dp))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(accent.copy(alpha = 0.15f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(19.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                    Text(badge, fontSize = 10.sp, color = accent)
                }
                Text(subtitle, fontSize = 11.5.sp, color = Color(0xFFB4B8CC))
            }
            Switch(
                checked = enabled,
                onCheckedChange = onToggle,
                colors = SwitchDefaults.colors(checkedThumbColor = Color(0xFF060913), checkedTrackColor = accent)
            )
        }
        if (actionLabel != null && onAction != null) {
            Button(
                onClick = onAction,
                shape = RoundedCornerShape(99.dp),
                colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Color(0xFF060913)),
                modifier = Modifier.fillMaxWidth().height(38.dp)
            ) {
                Text(actionLabel, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun AndroidAudiobooksSheet(
    language: SapiraLanguage,
    theme: SapiraTheme,
    onPlayChapter: (url: String, title: String) -> Unit,
    onDismiss: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var query by remember { mutableStateOf("") }
    var books by remember { mutableStateOf<List<MobileLibriVoxBook>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }

    var selectedBook by remember { mutableStateOf<MobileLibriVoxBook?>(null) }
    var chapters by remember { mutableStateOf<List<MobileChapter>>(emptyList()) }
    var loadingChapters by remember { mutableStateOf(false) }

    fun loadBooks(q: String) {
        scope.launch {
            loading = true
            error = null
            try {
                books = fetchLibriVoxBooks(q)
            } catch (_: Exception) {
                error = when (language) {
                    SapiraLanguage.RO -> "Nu s-a putut accesa LibriVox."
                    SapiraLanguage.IT -> "Impossibile accedere a LibriVox."
                    SapiraLanguage.EN -> "Could not reach LibriVox."
                }
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(Unit) { loadBooks("") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Color(0xFF0A0D18),
        contentColor = Color.White
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (selectedBook != null) {
                    IconButton(onClick = { selectedBook = null }) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = theme.c0)
                    }
                } else {
                    Icon(Icons.Rounded.Headphones, contentDescription = null, tint = theme.c0)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = selectedBook?.title ?: "LibriVox Audiobooks",
                        fontFamily = FontFamily.Serif,
                        fontStyle = FontStyle.Italic,
                        fontSize = 21.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = selectedBook?.let { "${it.author} · ${it.language}" } ?: "100% Public Domain",
                        fontSize = 11.sp,
                        color = Color(0xFFB4B8CC)
                    )
                }
            }

            if (selectedBook == null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        singleLine = true,
                        placeholder = {
                            Text(
                                when (language) {
                                    SapiraLanguage.RO -> "Caută carte (Sherlock, Dracula…)"
                                    SapiraLanguage.IT -> "Cerca libro (Sherlock, Dracula…)"
                                    SapiraLanguage.EN -> "Search classic (Sherlock, Dracula…)"
                                },
                                fontSize = 13.sp
                            )
                        },
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { loadBooks(query) }) {
                        Icon(Icons.Rounded.Search, contentDescription = "Search", tint = theme.c0)
                    }
                }

                when {
                    loading -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = theme.c0)
                    }
                    error != null -> Text(error!!, color = Color(0xFFFCA5A5), fontSize = 13.sp)
                    else -> LazyColumn(
                        modifier = Modifier.fillMaxWidth().heightIn(max = 380.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(books, key = { it.id }) { book ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Color(0xFF121728))
                                    .border(1.dp, Color.White.copy(alpha = 0.1f), RoundedCornerShape(14.dp))
                                    .clickable {
                                        selectedBook = book
                                        chapters = emptyList()
                                        loadingChapters = true
                                        scope.launch {
                                            try {
                                                chapters = fetchRssAudioItems(book.rssUrl)
                                            } catch (_: Exception) {
                                                chapters = emptyList()
                                            } finally {
                                                loadingChapters = false
                                            }
                                        }
                                    }
                                    .padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(book.title, fontWeight = FontWeight.SemiBold, fontSize = 13.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${book.author} · ${book.language}", fontSize = 11.5.sp, color = Color(0xFFB4B8CC), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                if (book.totalTime.isNotBlank()) {
                                    Text(book.totalTime, fontFamily = FontFamily.Monospace, fontSize = 10.5.sp, color = theme.c0)
                                }
                            }
                        }
                    }
                }
            } else {
                val book = selectedBook!!
                if (loadingChapters) {
                    Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = theme.c0)
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxWidth().heightIn(max = 400.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(chapters) { ch ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFF121728))
                                    .border(1.dp, Color.White.copy(alpha = 0.1f), RoundedCornerShape(12.dp))
                                    .clickable {
                                        onPlayChapter(ch.audioUrl, "${book.title} — ${ch.title}")
                                        onDismiss()
                                    }
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(ch.title, fontSize = 13.sp, modifier = Modifier.weight(1f), maxLines = 2, overflow = TextOverflow.Ellipsis)
                                Icon(Icons.Rounded.PlayArrow, contentDescription = "Play", tint = theme.c0)
                            }
                        }
                    }
                }
            }
        }
    }
}
