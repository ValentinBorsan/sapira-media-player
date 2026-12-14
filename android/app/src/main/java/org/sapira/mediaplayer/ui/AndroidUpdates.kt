package org.sapira.mediaplayer.ui

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.withTimeout
import org.sapira.mediaplayer.BuildConfig
import org.sapira.mediaplayer.model.SapiraLanguage

internal data class AndroidUpdate(val key: String, val version: String?, val url: String)

internal fun updateCheckLabel(language: SapiraLanguage) = when (language) {
    SapiraLanguage.EN -> "Check for updates"
    SapiraLanguage.RO -> "Verifică actualizările"
    SapiraLanguage.IT -> "Controlla aggiornamenti"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun AndroidUpdates(language: SapiraLanguage, accent: Color, busy: Boolean, manual: Int) {
    val context = LocalContext.current.applicationContext
    val uriHandler = LocalUriHandler.current
    val prefs = remember(context) { context.getSharedPreferences("sapira_updates", Context.MODE_PRIVATE) }
    var update by remember { mutableStateOf<AndroidUpdate?>(null) }
    var message by remember { mutableStateOf<Boolean?>(null) }
    var checking by remember { mutableStateOf(false) }
    var visible by remember { mutableStateOf(false) }
    var openFailed by remember { mutableStateOf(false) }

    val copy = when (language) {
        SapiraLanguage.EN -> listOf(
            "Update available",
            "Installed",
            "Later",
            "Download update",
            "Open Google Play",
            "Sapira is up to date.",
            "Could not check for updates. Try again later.",
            "Could not open the link.",
            "Checking for updates…",
            "New version",
            "Direct APK",
            "Google Play"
        )
        SapiraLanguage.RO -> listOf(
            "Actualizare disponibilă",
            "Instalată",
            "Mai târziu",
            "Descarcă actualizarea",
            "Deschide Google Play",
            "Sapira este la zi.",
            "Verificarea a eșuat. Încearcă din nou mai târziu.",
            "Linkul nu a putut fi deschis.",
            "Se verifică actualizările…",
            "Versiune nouă",
            "APK Oficial",
            "Google Play"
        )
        SapiraLanguage.IT -> listOf(
            "Aggiornamento disponibile",
            "Installata",
            "Più tardi",
            "Scarica aggiornamento",
            "Apri Google Play",
            "Sapira è aggiornato.",
            "Verifica non riuscita. Riprova più tardi.",
            "Impossibile aprire il link.",
            "Controllo aggiornamenti…",
            "Nuova versione",
            "APK Ufficiale",
            "Google Play"
        )
    }

    LaunchedEffect(manual) {
        if (manual == 0) {
            delay(4000)
        } else {
            update = null
            message = null
            openFailed = false
            checking = true
            visible = true
        }
        try {
            val result = withTimeout(12_000) { findAndroidUpdate(context) }
            if (manual > 0) {
                update = result
                message = if (result == null) true else null
            } else if (result != null && prefs.getString("dismissed", null) != result.key) {
                update = result
            }
        } catch (_: TimeoutCancellationException) {
            if (manual > 0) message = false
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            if (manual > 0) message = false
        } finally {
            checking = false
        }
    }

    LaunchedEffect(update, message, busy, manual) {
        if ((update != null || message != null) && (!busy || manual > 0)) visible = true
    }

    fun dismiss() {
        update?.let { prefs.edit().putString("dismissed", it.key).apply() }
        visible = false
        checking = false
        update = null
        message = null
        openFailed = false
    }

    if (visible) {
        val available = update
        val installedVersion = BuildConfig.VERSION_NAME.substringBefore('-')
        val surfaceBg = Color(0xFF0A0D18)
        val cardBg = Color(0xFF121728)
        val borderCol = Color.White.copy(alpha = 0.12f)
        val dimText = Color(0xFFB4B8CC)

        ModalBottomSheet(
            onDismissRequest = ::dismiss,
            containerColor = surfaceBg,
            contentColor = Color.White,
            scrimColor = Color(0xCC03050B),
            dragHandle = {
                Box(
                    modifier = Modifier
                        .padding(top = 12.dp, bottom = 6.dp)
                        .width(38.dp)
                        .height(4.dp)
                        .clip(RoundedCornerShape(99.dp))
                        .background(Color.White.copy(alpha = 0.22f))
                )
            }
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.radialGradient(
                            colors = listOf(accent.copy(alpha = 0.16f), Color.Transparent),
                            center = Offset(120f, 0f),
                            radius = 520f
                        )
                    )
                    .padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 28.dp)
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Header Row with Aurora Icon Badge + Serif Italic Title
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(accent.copy(alpha = 0.16f))
                                .border(1.dp, accent.copy(alpha = 0.42f), CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            when {
                                checking -> CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = accent,
                                    strokeWidth = 2.dp
                                )
                                available != null -> Icon(
                                    Icons.Rounded.SystemUpdate,
                                    contentDescription = null,
                                    tint = accent,
                                    modifier = Modifier.size(22.dp)
                                )
                                message == true -> Icon(
                                    Icons.Rounded.CheckCircle,
                                    contentDescription = null,
                                    tint = accent,
                                    modifier = Modifier.size(22.dp)
                                )
                                else -> Icon(
                                    Icons.Rounded.CloudOff,
                                    contentDescription = null,
                                    tint = Color(0xFFFCA5A5),
                                    modifier = Modifier.size(22.dp)
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = when {
                                    checking -> updateCheckLabel(language)
                                    available != null -> copy[0]
                                    else -> updateCheckLabel(language)
                                },
                                fontFamily = FontFamily.Serif,
                                fontStyle = FontStyle.Italic,
                                fontSize = 23.sp,
                                color = Color(0xFFF5F3FF)
                            )
                            Text(
                                text = "SAPIRA · v$installedVersion",
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.sp,
                                color = dimText
                            )
                        }
                    }

                    // Body Card
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(18.dp))
                            .background(cardBg)
                            .border(1.dp, borderCol, RoundedCornerShape(18.dp))
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        when {
                            checking -> {
                                Text(copy[8], color = dimText, fontSize = 14.sp)
                            }
                            available != null -> {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column {
                                        Text(copy[1].uppercase(), fontSize = 10.sp, color = dimText, letterSpacing = 1.sp)
                                        Text(
                                            "v$installedVersion",
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.Medium,
                                            color = Color.White.copy(alpha = 0.85f)
                                        )
                                    }
                                    Icon(
                                        Icons.AutoMirrored.Rounded.ArrowForward,
                                        contentDescription = null,
                                        tint = accent,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(copy[9].uppercase(), fontSize = 10.sp, color = accent, letterSpacing = 1.sp)
                                        Text(
                                            text = available.version?.let { "v$it" } ?: copy[11],
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = accent
                                        )
                                    }
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(99.dp))
                                        .background(accent.copy(alpha = 0.12f))
                                        .border(1.dp, accent.copy(alpha = 0.28f), RoundedCornerShape(99.dp))
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text(
                                        text = if (available.version == null) copy[11] else copy[10],
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = accent
                                    )
                                }
                                if (openFailed) {
                                    Text(copy[7], color = Color(0xFFFCA5A5), fontSize = 12.5.sp)
                                }
                            }
                            else -> {
                                Text(
                                    text = if (message == true) copy[5] else copy[6],
                                    color = if (message == true) Color(0xFFF5F3FF) else Color(0xFFFCA5A5),
                                    fontSize = 14.sp
                                )
                            }
                        }
                    }

                    // Action Buttons
                    if (!checking) {
                        if (available != null) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                OutlinedButton(
                                    onClick = ::dismiss,
                                    shape = RoundedCornerShape(99.dp),
                                    modifier = Modifier.weight(0.9f).height(46.dp)
                                ) {
                                    Text(copy[2], color = dimText, fontSize = 13.5.sp)
                                }
                                Button(
                                    onClick = {
                                        try {
                                            uriHandler.openUri(available.url)
                                            dismiss()
                                        } catch (_: Exception) {
                                            openFailed = true
                                        }
                                    },
                                    shape = RoundedCornerShape(99.dp),
                                    modifier = Modifier.weight(1.4f).height(46.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = accent,
                                        contentColor = Color(0xFF060913)
                                    )
                                ) {
                                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text(
                                        text = if (available.version == null) copy[4] else copy[3],
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 13.5.sp
                                    )
                                }
                            }
                        } else {
                            OutlinedButton(
                                onClick = ::dismiss,
                                shape = RoundedCornerShape(99.dp),
                                modifier = Modifier.fillMaxWidth().height(44.dp)
                            ) {
                                Text("OK", color = accent, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            }
        }
    }
}
