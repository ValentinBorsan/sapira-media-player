package org.sapira.mediaplayer.ui

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.ImageDecoder
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

private data class Photo(val uri: Uri, val name: String, val bytes: Long, val mime: String)
private data class PhotoEdits(val rotation: Int = 0, val mirror: Boolean = false, val light: Float = 1f, val ratio: Float = 0f)
private val photoEditsSaver = listSaver<PhotoEdits, Any>(
    save = { listOf(it.rotation, it.mirror, it.light, it.ratio) },
    restore = { PhotoEdits(it[0] as Int, it[1] as Boolean, it[2] as Float, it[3] as Float) },
)
private enum class PhotoSort { NAME, SIZE, FORMAT }

private fun readPhoto(resolver: ContentResolver, uri: Uri): Photo? {
    val mime = resolver.getType(uri) ?: return null
    if (!mime.startsWith("image/")) return null
    return resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use {
        if (!it.moveToFirst()) return@use null
        Photo(uri, it.getString(0) ?: "Photo", if (it.isNull(1)) 0 else it.getLong(1), mime)
    }
}

private fun readFolder(resolver: ContentResolver, tree: Uri): List<Photo> {
    val folder = DocumentsContract.getTreeDocumentId(tree)
    val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, folder)
    val columns = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, OpenableColumns.DISPLAY_NAME,
        OpenableColumns.SIZE, DocumentsContract.Document.COLUMN_MIME_TYPE)
    return resolver.query(children, columns, null, null, null)?.use { cursor ->
        buildList {
            while (cursor.moveToNext()) {
                val mime = cursor.getString(3) ?: continue
                if (!mime.startsWith("image/")) continue
                add(Photo(DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0)),
                    cursor.getString(1) ?: "Photo", if (cursor.isNull(2)) 0 else cursor.getLong(2), mime))
            }
        }
    }.orEmpty()
}

private fun decodePhoto(resolver: ContentResolver, uri: Uri, maxEdge: Int): Bitmap? {
    if (Build.VERSION.SDK_INT >= 28) {
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
            val scale = (maxEdge.toFloat() / maxOf(info.size.width, info.size.height)).coerceAtMost(1f)
            decoder.setTargetSize((info.size.width * scale).roundToInt().coerceAtLeast(1),
                (info.size.height * scale).roundToInt().coerceAtLeast(1))
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
    }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / sample > maxEdge) sample *= 2
    val options = BitmapFactory.Options().apply { inSampleSize = sample }
    return resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
}

private fun renderPhoto(source: Bitmap, edits: PhotoEdits): Bitmap {
    val sideways = edits.rotation % 180 != 0
    val ratio = if (sideways && edits.ratio > 0) 1 / edits.ratio else edits.ratio
    val width = if (ratio > 0) minOf(source.width, (source.height * ratio).roundToInt().coerceAtLeast(1)) else source.width
    val height = if (ratio > 0) minOf(source.height, (source.width / ratio).roundToInt().coerceAtLeast(1)) else source.height
    val left = (source.width - width) / 2
    val top = (source.height - height) / 2
    val output = Bitmap.createBitmap(if (sideways) height else width, if (sideways) width else height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(output)
    canvas.translate(output.width / 2f, output.height / 2f)
    canvas.rotate(edits.rotation.toFloat())
    canvas.scale(if (edits.mirror) -1f else 1f, 1f)
    val paint = Paint(Paint.FILTER_BITMAP_FLAG).apply {
        colorFilter = ColorMatrixColorFilter(ColorMatrix().apply {
            setScale(edits.light, edits.light, edits.light, 1f)
        })
    }
    canvas.drawBitmap(source, Rect(left, top, left + width, top + height),
        RectF(-width / 2f, -height / 2f, width / 2f, height / 2f), paint)
    return output
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PhotoLibrary(ro: Boolean, onClose: () -> Unit) {
    val context = LocalContext.current
    val resolver = context.contentResolver
    val prefs = remember(context) { context.getSharedPreferences("sapira_photos", Context.MODE_PRIVATE) }
    val scope = rememberCoroutineScope()
    fun label(romanian: String, english: String) = if (ro) romanian else english

    var sources by rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    var tree by rememberSaveable { mutableStateOf<String?>(null) }
    var favorites by remember { mutableStateOf(prefs.getStringSet("favorites", emptySet()).orEmpty().toSet()) }
    var favoriteView by rememberSaveable { mutableStateOf(false) }
    var sort by rememberSaveable { mutableStateOf(PhotoSort.NAME) }
    var selection by rememberSaveable { mutableStateOf<String?>(null) }
    var editing by rememberSaveable { mutableStateOf(false) }
    var confirmClose by remember { mutableStateOf(false) }
    var edits by rememberSaveable(stateSaver = photoEditsSaver) { mutableStateOf(PhotoEdits()) }
    var savedEdits by rememberSaveable(stateSaver = photoEditsSaver) { mutableStateOf(PhotoEdits()) }
    var past by remember { mutableStateOf(emptyList<PhotoEdits>()) }
    var future by remember { mutableStateOf(emptyList<PhotoEdits>()) }
    var compare by remember { mutableStateOf(false) }
    var slideshow by rememberSaveable { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    fun commit(next: PhotoEdits) {
        if (next == edits) return
        past = past + edits
        edits = next
        future = emptyList()
    }

    fun closeViewer() {
        if (busy) return
        if (editing && edits != savedEdits) { confirmClose = true; return }
        if (editing) { editing = false; compare = false; return }
        if (selection != null) { selection = null; slideshow = false; return }
        onClose()
    }
    BackHandler { closeViewer() }

    fun persistRead(uri: Uri) {
        runCatching { resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
    }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) {
            uris.forEach(::persistRead)
            sources = ArrayList(uris.map(Uri::toString).distinct())
            tree = null
            favoriteView = false
            selection = null
        }
    }
    val folderPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            persistRead(uri)
            tree = uri.toString()
            favoriteView = false
            selection = null
        }
    }

    val photos by produceState<List<Photo>>(emptyList(), tree, sources, favorites, favoriteView) {
        value = withContext(Dispatchers.IO) {
            when {
                favoriteView -> favorites.mapNotNull { runCatching { readPhoto(resolver, Uri.parse(it)) }.getOrNull() }
                tree != null -> runCatching { readFolder(resolver, Uri.parse(tree!!)) }.getOrDefault(emptyList())
                else -> sources.mapNotNull { runCatching { readPhoto(resolver, Uri.parse(it)) }.getOrNull() }
            }
        }
    }
    val sorted = remember(photos, sort) {
        val names = compareBy<Photo> { it.name.lowercase() }
        photos.sortedWith(when (sort) {
            PhotoSort.NAME -> names
            PhotoSort.SIZE -> compareByDescending<Photo> { it.bytes }.then(names)
            PhotoSort.FORMAT -> compareBy<Photo> { it.mime }.then(names)
        })
    }
    val index = sorted.indexOfFirst { it.uri.toString() == selection }
    val photo = sorted.getOrNull(index)
    var zoom by remember(selection) { mutableFloatStateOf(1f) }
    var pan by remember(selection) { mutableStateOf(Offset.Zero) }
    var light by remember(edits.light) { mutableFloatStateOf(edits.light) }

    LaunchedEffect(slideshow, selection, sorted) {
        if (!slideshow || index < 0) return@LaunchedEffect
        delay(4000)
        val next = sorted.getOrNull(index + 1)
        if (next == null) slideshow = false else selection = next.uri.toString()
    }

    val source by produceState<Bitmap?>(null, editing, photo?.uri) {
        value = null
        val uri = photo?.uri ?: return@produceState
        if (editing) value = withContext(Dispatchers.IO) { runCatching { decodePhoto(resolver, uri, 1200) }.getOrNull() }
    }
    val preview by produceState<Bitmap?>(null, source, edits, light, compare) {
        val image = source
        value = if (image == null) null else if (compare) image else withContext(Dispatchers.Default) { renderPhoto(image, edits.copy(light = light)) }
    }
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("image/png")) { destination ->
        val original = selection?.let(Uri::parse)
        val exportEdits = edits
        if (destination != null && original != null) {
            busy = true
            scope.launch {
                try {
                    withContext(Dispatchers.IO) {
                        val input = checkNotNull(decodePhoto(resolver, original, 4096))
                        val output = renderPhoto(input, exportEdits)
                        try {
                            checkNotNull(resolver.openOutputStream(destination, "wt")).use {
                                check(output.compress(Bitmap.CompressFormat.PNG, 100, it))
                            }
                        } finally {
                            input.recycle()
                            output.recycle()
                        }
                    }
                    message = label("Copia PNG a fost salvată.", "PNG copy saved.")
                    savedEdits = exportEdits
                } catch (error: CancellationException) {
                    throw error
                } catch (_: Exception) {
                    message = label("Copia nu a putut fi salvată.", "Unable to save the copy.")
                } finally {
                    busy = false
                }
            }
        }
    }

    fun toggleFavorite(item: Photo) {
        val key = item.uri.toString()
        favorites = if (key in favorites) favorites - key else favorites + key
        prefs.edit().putStringSet("favorites", favorites).apply()
        if (favoriteView && key !in favorites) { selection = null; slideshow = false }
    }

    Scaffold(topBar = {
        TopAppBar(
            title = { Text(photo?.name ?: label("Fotografii", "Photos"), maxLines = 1) },
            navigationIcon = { TextButton(onClick = ::closeViewer) { Text(label("Înapoi", "Back")) } },
        )
    }) { insets ->
        Column(Modifier.fillMaxSize().padding(insets).padding(horizontal = 16.dp)) {
            if (photo == null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { picker.launch(arrayOf("image/*")) }) { Text(label("Imagini", "Images")) }
                    OutlinedButton(onClick = { folderPicker.launch(tree?.let(Uri::parse)) }) { Text(label("Folder", "Folder")) }
                    FilterChip(selected = favoriteView, onClick = { favoriteView = !favoriteView }, label = { Text(label("Favorite", "Favorites")) })
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    PhotoSort.entries.forEach { mode ->
                        val title = when (mode) {
                            PhotoSort.NAME -> label("Nume", "Name")
                            PhotoSort.SIZE -> label("Mărime", "Size")
                            PhotoSort.FORMAT -> "Format"
                        }
                        FilterChip(selected = sort == mode, onClick = { sort = mode }, label = { Text(title) })
                    }
                }
                if (sorted.isEmpty()) Text(label("Alege imagini sau un folder.", "Choose images or a folder."))
                if (sorted.size > 1) TextButton(onClick = { selection = sorted.first().uri.toString(); slideshow = true }) {
                    Text(label("Pornește prezentarea", "Start slideshow"))
                }
                LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    items(sorted, key = { it.uri.toString() }) { item ->
                        ListItem(
                            headlineContent = { Text(item.name, maxLines = 1) },
                            supportingContent = { Text("${item.mime.substringAfter('/').uppercase()} · ${android.text.format.Formatter.formatFileSize(context, item.bytes)}") },
                            leadingContent = { AsyncImage(item.uri, null, Modifier.size(48.dp), contentScale = ContentScale.Crop) },
                            trailingContent = { TextButton(onClick = { toggleFavorite(item) }) { Text(if (item.uri.toString() in favorites) "★" else "☆") } },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 60.dp).clickable { selection = item.uri.toString() },
                        )
                    }
                }
            } else {
                Box(Modifier.weight(1f).fillMaxWidth().clipToBounds().pointerInput(editing) {
                    if (!editing) detectTransformGestures { _, translation, factor, _ ->
                        zoom = (zoom * factor).coerceIn(1f, 4f)
                        val limitX = size.width * (zoom - 1) / 2
                        val limitY = size.height * (zoom - 1) / 2
                        pan = Offset((pan.x + translation.x).coerceIn(-limitX, limitX),
                            (pan.y + translation.y).coerceIn(-limitY, limitY))
                    }
                }, contentAlignment = Alignment.Center) {
                    val bitmap = preview
                    if (editing && bitmap != null) {
                        Image(bitmap.asImageBitmap(), photo.name, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                    } else {
                        AsyncImage(photo.uri, photo.name, Modifier.fillMaxSize().graphicsLayer { scaleX = zoom; scaleY = zoom; translationX = pan.x; translationY = pan.y }, contentScale = ContentScale.Fit)
                    }
                }
                if (editing) {
                    Column(Modifier.heightIn(max = 275.dp).verticalScroll(rememberScrollState())) {
                        Row {
                            TextButton(enabled = past.isNotEmpty() && !busy, onClick = { future = listOf(edits) + future; edits = past.last(); past = past.dropLast(1) }) { Text(label("Anulează", "Undo")) }
                            TextButton(enabled = future.isNotEmpty() && !busy, onClick = { past = past + edits; edits = future.first(); future = future.drop(1) }) { Text(label("Refă", "Redo")) }
                            TextButton(enabled = !busy, onClick = { compare = !compare }) { Text(if (compare) label("Editată", "Edited") else "Original") }
                        }
                        Row {
                            TextButton(enabled = !busy, onClick = { commit(edits.copy(rotation = (edits.rotation + 90) % 360)) }) { Text(label("Rotește", "Rotate")) }
                            TextButton(enabled = !busy, onClick = { commit(edits.copy(mirror = !edits.mirror)) }) { Text(label("Oglindește", "Mirror")) }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            listOf(0f to label("Întreagă", "Full"), 1f to "1:1", 4f / 3f to "4:3", 16f / 9f to "16:9").forEach { (ratio, title) ->
                                FilterChip(selected = edits.ratio == ratio, enabled = !busy, onClick = { commit(edits.copy(ratio = ratio)) }, label = { Text(title) })
                            }
                        }
                        Text("${label("Luminozitate", "Brightness")} · ${(light * 100).roundToInt()}%")
                        Slider(light, { light = it }, enabled = !busy, valueRange = .4f..1.6f,
                            onValueChangeFinished = { commit(edits.copy(light = light)) })
                        Button(enabled = !busy && source != null, onClick = { export.launch(photo.name.substringBeforeLast('.') + "-edit.png") }) {
                            Text(label("Salvează copie PNG", "Save PNG copy"))
                        }
                        if (message.isNotBlank()) Text(message)
                    }
                } else {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(enabled = index > 0, onClick = { slideshow = false; selection = sorted[index - 1].uri.toString() }) { Text(label("Anterior", "Previous")) }
                        TextButton(onClick = { toggleFavorite(photo) }) { Text(if (photo.uri.toString() in favorites) "★" else "☆") }
                        TextButton(onClick = {
                            slideshow = false; edits = PhotoEdits(); savedEdits = edits
                            past = emptyList(); future = emptyList(); compare = false; message = ""; editing = true
                        }) { Text(label("Editează", "Edit")) }
                        TextButton(enabled = index < sorted.lastIndex, onClick = { slideshow = false; selection = sorted[index + 1].uri.toString() }) { Text(label("Următor", "Next")) }
                    }
                    if (slideshow) TextButton(onClick = { slideshow = false }) { Text(label("Oprește prezentarea", "Stop slideshow")) }
                }
            }
        }
    }
    if (confirmClose) AlertDialog(
        onDismissRequest = { confirmClose = false },
        title = { Text(label("Modificări nesalvate", "Unsaved edits")) },
        text = { Text(label("Renunți la modificări?", "Discard your changes?")) },
        confirmButton = { TextButton(onClick = { confirmClose = false; editing = false; compare = false }) { Text(label("Renunță", "Discard")) } },
        dismissButton = { TextButton(onClick = { confirmClose = false }) { Text(label("Continuă editarea", "Keep editing")) } }
    )
}
