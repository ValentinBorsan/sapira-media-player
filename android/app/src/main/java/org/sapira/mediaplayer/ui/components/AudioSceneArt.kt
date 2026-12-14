package org.sapira.mediaplayer.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.dp
import org.sapira.mediaplayer.model.AudioScene
import org.sapira.mediaplayer.model.SapiraTheme
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun AudioSceneArt(scene: AudioScene, isPlaying: Boolean, theme: SapiraTheme) {
    if (!isPlaying) {
        Canvas(Modifier.size(264.dp)) { drawAudioScene(scene, 0f, theme) }
        return
    }

    val transition = rememberInfiniteTransition(label = "audio scene")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(4200, easing = LinearEasing)),
        label = "rotation"
    )
    Canvas(Modifier.size(264.dp)) { drawAudioScene(scene, phase, theme) }
}

private fun DrawScope.drawAudioScene(scene: AudioScene, phase: Float, theme: SapiraTheme) {
    val unit = size.minDimension
    val accent = theme.c0
    val dark = Color(0xFF13192A)

    fun hub(at: Offset, radius: Float, spokes: Int) {
        drawCircle(dark, radius, at)
        drawCircle(accent.copy(alpha = .7f), radius, at, style = Stroke(unit * .005f))
        rotate(phase, at) {
            repeat(spokes) { index ->
                rotate(index * 360f / spokes, at) {
                    drawCircle(accent, radius * .15f, at + Offset(radius * .63f, 0f))
                }
            }
        }
        drawCircle(accent.copy(alpha = .7f), radius * .18f, at)
    }

    when (scene) {
        AudioScene.CASSETTE, AudioScene.REEL -> {
            val reel = scene == AudioScene.REEL
            val radius = unit * if (reel) .20f else .10f
            val left = Offset(unit * .28f, unit * .46f)
            val right = Offset(unit * .72f, unit * .46f)
            val bodyTop = Offset(unit * .04f, unit * .22f)
            val body = Size(unit * .92f, unit * .56f)
            val corner = CornerRadius(unit * .055f)
            drawRoundRect(Brush.verticalGradient(listOf(Color(0xFF343E54), dark)), bodyTop, body, corner)
            drawRoundRect(accent.copy(alpha = .5f), bodyTop, body, corner, style = Stroke(unit * .004f))
            drawLine(Color(0xFF9A674D), left + Offset(0f, radius), right + Offset(0f, radius), unit * .014f)
            hub(left, radius, if (reel) 3 else 6)
            hub(right, radius, if (reel) 3 else 6)
        }
        AudioScene.VINYL, AudioScene.CD -> {
            val cd = scene == AudioScene.CD
            drawCircle(
                Brush.sweepGradient(
                    if (cd) listOf(accent, theme.c1, Color.White, theme.c2, accent)
                    else listOf(dark, Color(0xFF3C4051), dark, Color(0xFF3C4051), dark)
                ),
                unit * .42f
            )
            repeat(if (cd) 4 else 12) { index ->
                drawCircle(Color.White.copy(alpha = .14f), unit * (.39f - index * .019f), style = Stroke(1f))
            }
            hub(center, unit * if (cd) .072f else .15f, if (cd) 3 else 1)
        }
        AudioScene.AURORA -> {
            repeat(8) { index ->
                val ribbon = Path()
                for (step in 0..40) {
                    val x = step / 40f
                    val wave = sin(x * 7f + phase * .0174533f + index * .32f)
                    val y = unit * (.42f + index * .027f + wave * .14f)
                    if (step == 0) ribbon.moveTo(0f, y) else ribbon.lineTo(unit * x, y)
                }
                drawPath(ribbon, Brush.horizontalGradient(listOf(Color.Transparent, accent, theme.c2, Color.Transparent)), alpha = .55f, style = Stroke(unit * .012f))
            }
        }
        AudioScene.ANALOG_VU -> {
            val rad = phase * 0.0174533f
            val chassisCorner = CornerRadius(unit * 0.08f)
            drawRoundRect(
                Brush.verticalGradient(listOf(Color(0xFF161E34), Color(0xFF070B16))),
                Offset(unit * 0.04f, unit * 0.06f),
                Size(unit * 0.92f, unit * 0.88f),
                chassisCorner
            )
            drawRoundRect(
                accent.copy(alpha = 0.28f),
                Offset(unit * 0.04f, unit * 0.06f),
                Size(unit * 0.92f, unit * 0.88f),
                chassisCorner,
                style = Stroke(unit * 0.006f)
            )
            // Dual Stereo VU Dials
            for (ch in 0..1) {
                val dx = unit * (if (ch == 0) 0.08f else 0.52f)
                val dy = unit * 0.12f
                val dw = unit * 0.40f
                val dh = unit * 0.36f
                drawRoundRect(Color(0xFF0A1224), Offset(dx, dy), Size(dw, dh), CornerRadius(unit * 0.04f))
                drawRoundRect(accent.copy(alpha = 0.3f), Offset(dx, dy), Size(dw, dh), CornerRadius(unit * 0.04f), style = Stroke(1.5f))
                val cx = dx + dw * 0.5f
                val cy = dy + dh * 0.98f
                val r = dh * 0.78f
                val level = if (phase == 0f) 0.1f else (0.45f + 0.42f * sin(rad * (if (ch == 0) 3f else 3.7f) + ch * 1.1f)).coerceIn(0.08f, 0.95f)
                val angle = (-140f + 100f * level) * 0.0174533f
                drawArc(
                    color = accent.copy(alpha = 0.55f),
                    startAngle = -140f,
                    sweepAngle = 72f,
                    useCenter = false,
                    topLeft = Offset(cx - r, cy - r),
                    size = Size(r * 2, r * 2),
                    style = Stroke(2.2f)
                )
                drawArc(
                    color = Color(0xFFF87171),
                    startAngle = -68f,
                    sweepAngle = 28f,
                    useCenter = false,
                    topLeft = Offset(cx - r, cy - r),
                    size = Size(r * 2, r * 2),
                    style = Stroke(3f)
                )
                drawLine(
                    color = if (level > 0.78f) Color(0xFFFCA5A5) else accent,
                    start = Offset(cx, cy),
                    end = Offset(cx + cos(angle) * r, cy + sin(angle) * r),
                    strokeWidth = 2.8f
                )
                drawCircle(Color(0xFF1A243E), unit * 0.024f, Offset(cx, cy))
            }
            // Bottom Phosphor Oscilloscope
            val sx = unit * 0.08f
            val sy = unit * 0.53f
            val sw = unit * 0.84f
            val sh = unit * 0.35f
            drawRoundRect(Color(0xFF050914), Offset(sx, sy), Size(sw, sh), CornerRadius(unit * 0.04f))
            drawRoundRect(accent.copy(alpha = 0.28f), Offset(sx, sy), Size(sw, sh), CornerRadius(unit * 0.04f), style = Stroke(1.5f))
            val midY = sy + sh * 0.5f
            drawLine(accent.copy(alpha = 0.16f), Offset(sx, midY), Offset(sx + sw, midY), 1f)
            val trace = Path()
            val amp = if (phase == 0f) unit * 0.012f else unit * 0.11f
            for (i in 0..48) {
                val frac = i / 48f
                val env = sin(frac * Math.PI).toFloat()
                val y = midY + (sin(frac * 14f + rad * 5f) * 0.65f + sin(frac * 29f - rad * 8f) * 0.35f) * amp * env
                val x = sx + sw * frac
                if (i == 0) trace.moveTo(x, y) else trace.lineTo(x, y)
            }
            drawPath(trace, accent, style = Stroke(2.6f))
        }
        AudioScene.SPECTRUM_RACK -> {
            val rad = phase * 0.0174533f
            drawRoundRect(
                Brush.verticalGradient(listOf(Color(0xFF141A2E), Color(0xFF060914))),
                Offset(unit * 0.04f, unit * 0.06f),
                Size(unit * 0.92f, unit * 0.88f),
                CornerRadius(unit * 0.08f)
            )
            drawRoundRect(
                accent.copy(alpha = 0.28f),
                Offset(unit * 0.04f, unit * 0.06f),
                Size(unit * 0.92f, unit * 0.88f),
                CornerRadius(unit * 0.08f),
                style = Stroke(unit * 0.006f)
            )
            // 12-band Segmented LED Spectrum
            val bx = unit * 0.10f
            val by = unit * 0.13f
            val bw = unit * 0.80f
            val bh = unit * 0.38f
            val bands = 12
            val segs = 10
            val colW = bw / bands
            val segH = bh / segs - 3f
            for (b in 0 until bands) {
                val lvl = if (phase == 0f) 0.12f else (0.32f + 0.62f * kotlin.math.abs(sin(rad * (2.2f + b * 0.35f) + b * 0.7f))).coerceIn(0.1f, 0.98f)
                val lit = (lvl * segs).toInt()
                for (s in 0 until segs) {
                    val sy = by + bh - (s + 1) * (segH + 3f)
                    val col = when {
                        s >= lit -> Color.White.copy(alpha = 0.06f)
                        s >= 8 -> Color(0xFFF87171)
                        s >= 6 -> theme.c1
                        else -> accent
                    }
                    drawRoundRect(col, Offset(bx + b * colW + 2f, sy), Size(colW - 5f, segH), CornerRadius(3f))
                }
            }
            // Lissajous Stereo Vectorscope
            val vc = Offset(unit * 0.50f, unit * 0.73f)
            val vr = unit * 0.16f
            drawCircle(Color(0xFF050914), vr + 4f, vc)
            drawCircle(accent.copy(alpha = 0.25f), vr + 4f, vc, style = Stroke(1.5f))
            drawCircle(accent.copy(alpha = 0.12f), vr * 0.55f, vc, style = Stroke(1f))
            val liss = Path()
            val scale = if (phase == 0f) 0.22f else 0.82f
            for (i in 0..90) {
                val t = (i / 90f) * (Math.PI * 2.0).toFloat()
                val lx = vc.x + sin(t * 2f + rad * 3f) * vr * scale
                val ly = vc.y + cos(t * 3f - rad * 2f) * vr * scale
                if (i == 0) liss.moveTo(lx, ly) else liss.lineTo(lx, ly)
            }
            drawPath(liss, accent, style = Stroke(2.2f))
        }
        AudioScene.PRISM -> Unit
    }
}
