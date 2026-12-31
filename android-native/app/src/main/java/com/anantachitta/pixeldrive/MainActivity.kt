package com.anantachitta.pixeldrive

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var player: ExoPlayer

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        player = ExoPlayer.Builder(this).build()
        setContent {
            PixelDriveNativeApp(player = player)
        }
    }

    override fun onDestroy() {
        player.release()
        super.onDestroy()
    }
}

private enum class NavTab(val label: String, val uri: String?) {
    FILES("Files", "cloudreve://my"),
    PHOTOS("Photos", "cloudreve://my?category=image"),
    SHARED("Shared", "cloudreve://shared_with_me"),
    TASKS("Tasks", null),
    SETTINGS("Settings", null)
}

private val QUICK_FILTERS = listOf(
    "All" to "cloudreve://my",
    "Recent" to "cloudreve://my?type=file",
    "Photos" to "cloudreve://my?category=image",
    "Videos" to "cloudreve://my?category=video",
    "Docs" to "cloudreve://my?category=document",
    "Audio" to "cloudreve://my?category=audio",
    "Shared" to "cloudreve://shared_with_me"
)

@Composable
fun PixelDriveNativeApp(player: ExoPlayer) {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("pixeldrive_native", Context.MODE_PRIVATE) }
    val scope = rememberCoroutineScope()

    var darkMode by remember { mutableStateOf(prefs.getBoolean("dark_mode", true)) }
    var serverUrl by remember { mutableStateOf(prefs.getString("server_url", "") ?: "") }
    var session by remember {
        val tok = prefs.getString("token", "") ?: ""
        val em = prefs.getString("email", "") ?: ""
        val nm = prefs.getString("display_name", "") ?: ""
        val srv = prefs.getString("server_url", "") ?: ""
        mutableStateOf(
            if (tok.isNotBlank() && srv.isNotBlank()) UserSession(srv, tok, em, nm) else null
        )
    }

    var activeTab by remember { mutableStateOf(NavTab.FILES) }
    var currentUri by remember { mutableStateOf("cloudreve://my") }
    var items by remember { mutableStateOf<List<DriveItem>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var search by remember { mutableStateOf("") }

    var activeAudio by remember { mutableStateOf<DriveItem?>(null) }
    var isPlaying by remember { mutableStateOf(false) }

    val ambientPalette = remember(activeAudio) {
        activeAudio?.let { micaPaletteFor("${it.id}-${it.name}") } ?: MICA_PALETTES[0]
    }

    val colorScheme = if (darkMode) {
        darkColorScheme(
            primary = Color(0xFF4CC2FF),
            background = Color(0xFF111418),
            surface = Color(0xFF1B1F24),
            onBackground = Color(0xFFF0F4F8),
            onSurface = Color(0xFFF0F4F8)
        )
    } else {
        lightColorScheme(
            primary = Color(0xFF0078D4),
            background = Color(0xFFF3F6FA),
            surface = Color(0xFFFFFFFF),
            onBackground = Color(0xFF1B1F24),
            onSurface = Color(0xFF1B1F24)
        )
    }

    LaunchedEffect(session, currentUri) {
        val s = session ?: return@LaunchedEffect
        loading = true
        errorMsg = null
        PixelDriveApi.listFiles(s, currentUri)
            .onSuccess { items = it }
            .onFailure { errorMsg = it.message }
        loading = false
    }

    MaterialTheme(colorScheme = colorScheme) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(colorScheme.background)
        ) {
            // Hardware-accelerated ambient Mica gradient spillover across the whole viewport
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer { alpha = if (activeAudio != null) 0.34f else 0.14f }
                    .background(
                        Brush.radialGradient(
                            colors = listOf(ambientPalette.primary, Color.Transparent),
                            center = Offset(180f, 220f),
                            radius = 900f
                        )
                    )
                    .background(
                        Brush.radialGradient(
                            colors = listOf(ambientPalette.secondary, Color.Transparent),
                            center = Offset(900f, 1100f),
                            radius = 950f
                        )
                    )
            )

            when {
                serverUrl.isBlank() -> ServerSetupScreen(
                    darkMode = darkMode,
                    onToggleTheme = {
                        darkMode = !darkMode
                        prefs.edit().putBoolean("dark_mode", darkMode).apply()
                    },
                    onConnected = { url ->
                        serverUrl = url
                        prefs.edit().putString("server_url", url).apply()
                    }
                )

                session == null -> LoginScreen(
                    serverUrl = serverUrl,
                    darkMode = darkMode,
                    onToggleTheme = {
                        darkMode = !darkMode
                        prefs.edit().putBoolean("dark_mode", darkMode).apply()
                    },
                    onChangeServer = {
                        serverUrl = ""
                        prefs.edit().remove("server_url").apply()
                    },
                    onSignedIn = { s ->
                        session = s
                        prefs.edit()
                            .putString("token", s.token)
                            .putString("email", s.email)
                            .putString("display_name", s.displayName)
                            .apply()
                    }
                )

                else -> Scaffold(
                    containerColor = Color.Transparent,
                    bottomBar = {
                        Column {
                            // Mini-player with ambient gradient spillover
                            activeAudio?.let { track ->
                                val pal = micaPaletteFor("${track.id}-${track.name}")
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .graphicsLayer { shadowElevation = 0f },
                                    color = colorScheme.surface.copy(alpha = 0.88f),
                                    tonalElevation = 2.dp
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .background(
                                                Brush.horizontalGradient(
                                                    listOf(
                                                        pal.primary.copy(alpha = 0.24f),
                                                        pal.secondary.copy(alpha = 0.14f),
                                                        Color.Transparent
                                                    )
                                                )
                                            )
                                            .padding(horizontal = 12.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        FlattenedMicaArtwork(seed = "${track.id}-${track.name}", size = 42.dp)
                                        Spacer(Modifier.width(10.dp))
                                        Column(Modifier.weight(1f)) {
                                            Text(track.name, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 14.sp)
                                            Text("Playing via PixelDrive", color = colorScheme.onSurface.copy(alpha = 0.65f), fontSize = 11.sp)
                                        }
                                        IconButton(onClick = {
                                            openCompanionApp(context, "pixelmelody://play?origin=pixeldrive&fileId=${track.id}&uri=${Uri.encode(track.uri)}")
                                        }) {
                                            Icon(Icons.AutoMirrored.Outlined.OpenInNew, contentDescription = "Open in PixelMelody")
                                        }
                                        IconButton(onClick = {
                                            if (isPlaying) {
                                                player.pause()
                                                isPlaying = false
                                            } else {
                                                player.play()
                                                isPlaying = true
                                            }
                                        }) {
                                            Icon(
                                                if (isPlaying) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                                                contentDescription = "Play or pause"
                                            )
                                        }
                                    }
                                }
                            }

                            NavigationBar(containerColor = colorScheme.surface.copy(alpha = 0.96f)) {
                                NavTab.entries.forEach { tab ->
                                    NavigationBarItem(
                                        selected = activeTab == tab,
                                        onClick = {
                                            activeTab = tab
                                            tab.uri?.let { currentUri = it }
                                        },
                                        icon = {
                                            val icon = when (tab) {
                                                NavTab.FILES -> Icons.Outlined.Folder
                                                NavTab.PHOTOS -> Icons.Outlined.Image
                                                NavTab.SHARED -> Icons.Outlined.Share
                                                NavTab.TASKS -> Icons.Outlined.CloudDone
                                                NavTab.SETTINGS -> Icons.Outlined.Settings
                                            }
                                            Icon(icon, contentDescription = tab.label)
                                        },
                                        label = { Text(tab.label, fontSize = 11.sp) }
                                    )
                                }
                            }
                        }
                    }
                ) { padding ->
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(padding)
                            .padding(horizontal = 14.dp)
                    ) {
                        Spacer(Modifier.height(10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            PixelDriveWordmark(darkMode = darkMode)
                            Row {
                                IconButton(onClick = {
                                    darkMode = !darkMode
                                    prefs.edit().putBoolean("dark_mode", darkMode).apply()
                                }) {
                                    Icon(
                                        if (darkMode) Icons.Outlined.LightMode else Icons.Outlined.DarkMode,
                                        contentDescription = "Toggle theme"
                                    )
                                }
                            }
                        }

                        if (activeTab == NavTab.SETTINGS) {
                            Spacer(Modifier.height(16.dp))
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = colorScheme.surface,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Text("Account", fontWeight = FontWeight.SemiBold)
                                    Text(session!!.email, color = colorScheme.onSurface.copy(alpha = 0.7f), fontSize = 13.sp)
                                    Text("Server: $serverUrl", color = colorScheme.onSurface.copy(alpha = 0.7f), fontSize = 13.sp)
                                    Text("Owner: PixelDrive, Anantachitta · v4.52.0", color = colorScheme.onSurface.copy(alpha = 0.55f), fontSize = 12.sp)
                                    Text("Hardware Acceleration: Enabled (Compose GPU + Media3)", color = colorScheme.primary, fontSize = 12.sp)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedButton(onClick = {
                                            session = null
                                            prefs.edit().remove("token").apply()
                                        }) { Text("Sign out") }
                                        OutlinedButton(onClick = {
                                            session = null
                                            serverUrl = ""
                                            prefs.edit().remove("token").remove("server_url").apply()
                                        }) { Text("Switch server") }
                                    }
                                }
                            }
                        } else {
                            Spacer(Modifier.height(8.dp))
                            OutlinedTextField(
                                value = search,
                                onValueChange = { search = it },
                                placeholder = { Text("Search files...") },
                                leadingIcon = { Icon(Icons.Outlined.Search, null) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(10.dp))
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(QUICK_FILTERS) { (label, uri) ->
                                    FilterChip(
                                        selected = currentUri == uri,
                                        onClick = { currentUri = uri },
                                        label = { Text(label, fontSize = 12.sp) }
                                    )
                                }
                            }
                            Spacer(Modifier.height(10.dp))

                            errorMsg?.let { msg ->
                                Text(msg, color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
                                Spacer(Modifier.height(8.dp))
                            }

                            if (loading) {
                                Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                                    CircularProgressIndicator()
                                }
                            } else {
                                val filtered = remember(items, search) {
                                    if (search.isBlank()) items else items.filter { it.name.contains(search, ignoreCase = true) }
                                }
                                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    items(filtered, key = { it.id }) { item ->
                                        FileRowCard(
                                            item = item,
                                            onClick = {
                                                if (item.isFolder) {
                                                    currentUri = item.uri
                                                } else if (item.isAudio) {
                                                    scope.launch {
                                                        PixelDriveApi.getFileUrl(session!!, item.uri).onSuccess { streamUrl ->
                                                            activeAudio = item
                                                            player.setMediaItem(MediaItem.fromUri(streamUrl))
                                                            player.prepare()
                                                            player.play()
                                                            isPlaying = true
                                                        }.onFailure { errorMsg = it.message }
                                                    }
                                                }
                                            },
                                            onOpenPixelSync = {
                                                openCompanionApp(context, "pixelsync://open?origin=pixeldrive&fileId=${item.id}&uri=${Uri.encode(item.uri)}")
                                            },
                                            onOpenPixelMelody = {
                                                openCompanionApp(context, "pixelmelody://play?origin=pixeldrive&fileId=${item.id}&uri=${Uri.encode(item.uri)}")
                                            }
                                        )
                                    }
                                    item { Spacer(Modifier.height(24.dp)) }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PixelDriveWordmark(darkMode: Boolean) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(
            modifier = Modifier
                .size(26.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF0078D4), Color(0xFF4CC2FF)))),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Outlined.Cloud, null, tint = Color.White, modifier = Modifier.size(16.dp))
        }
        Text(
            text = "PixelDrive",
            fontWeight = FontWeight.Bold,
            fontSize = 18.sp,
            color = if (darkMode) Color(0xFFF0F4F8) else Color(0xFF1B1F24)
        )
    }
}

@Composable
private fun FileRowCard(
    item: DriveItem,
    onClick: () -> Unit,
    onOpenPixelSync: () -> Unit,
    onOpenPixelMelody: () -> Unit
) {
    val palette = remember(item.id, item.name) { micaPaletteFor("${item.id}-${item.name}") }
    val surfaceBg = MaterialTheme.colorScheme.surface
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(surfaceBg.copy(alpha = 0.88f))
            .then(
                if (item.isAudio) Modifier.background(
                    Brush.horizontalGradient(
                        listOf(
                            palette.primary.copy(alpha = 0.24f),
                            palette.secondary.copy(alpha = 0.12f),
                            Color.Transparent
                        )
                    )
                ) else Modifier
            )
            .border(1.dp, MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f), RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (item.isAudio) {
                FlattenedMicaArtwork(seed = "${item.id}-${item.name}", size = 46.dp)
            } else {
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = when {
                            item.isFolder -> Icons.Outlined.Folder
                            item.isVisualMedia -> Icons.Outlined.Image
                            else -> Icons.Outlined.Description
                        },
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary
                    )
                }
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(item.name, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 14.sp)
                Text(
                    if (item.isFolder) "Folder" else "${item.size / 1024} KB",
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                    fontSize = 12.sp
                )
            }
            if (item.isVisualMedia) {
                IconButton(onClick = onOpenPixelSync) {
                    Icon(Icons.Outlined.PhotoLibrary, contentDescription = "Open in PixelSync", tint = MaterialTheme.colorScheme.primary)
                }
            }
            if (item.isAudio) {
                IconButton(onClick = onOpenPixelMelody) {
                    Icon(Icons.Outlined.MusicNote, contentDescription = "Open in PixelMelody", tint = palette.secondary)
                }
            }
        }
    }
}

@Composable
fun FlattenedMicaArtwork(seed: String, size: Dp) {
    val palette = remember(seed) { micaPaletteFor(seed) }
    Canvas(
        modifier = Modifier
            .size(size)
            .clip(RoundedCornerShape(10.dp))
            .graphicsLayer { clip = true }
    ) {
        val w = this.size.width
        val h = this.size.height
        drawRect(color = palette.primary)
        when (palette.pattern) {
            MicaPattern.BARS -> {
                drawRoundRect(palette.secondary, Offset(w * 0.14f, h * 0.42f), Size(w * 0.12f, h * 0.38f), CornerRadius(w * 0.06f))
                drawRoundRect(Color.White.copy(alpha = 0.9f), Offset(w * 0.33f, h * 0.20f), Size(w * 0.12f, h * 0.60f), CornerRadius(w * 0.06f))
                drawRoundRect(palette.secondary.copy(alpha = 0.85f), Offset(w * 0.52f, h * 0.32f), Size(w * 0.12f, h * 0.48f), CornerRadius(w * 0.06f))
                drawRoundRect(palette.tertiary, Offset(w * 0.71f, h * 0.48f), Size(w * 0.12f, h * 0.32f), CornerRadius(w * 0.06f))
            }
            MicaPattern.ARCS -> {
                drawCircle(palette.secondary.copy(alpha = 0.85f), w * 0.56f, Offset(w * 0.82f, h * 0.82f))
                drawCircle(palette.tertiary.copy(alpha = 0.72f), w * 0.28f, Offset(w * 0.24f, h * 0.24f))
                drawCircle(Color.White.copy(alpha = 0.9f), w * 0.14f, Offset(w * 0.50f, h * 0.50f))
            }
            MicaPattern.WAVES -> {
                val p = Path().apply {
                    moveTo(0f, h * 0.65f)
                    quadraticTo(w * 0.25f, h * 0.45f, w * 0.5f, h * 0.65f)
                    quadraticTo(w * 0.75f, h * 0.85f, w, h * 0.65f)
                    lineTo(w, h)
                    lineTo(0f, h)
                    close()
                }
                drawPath(p, palette.secondary.copy(alpha = 0.85f))
                drawCircle(Color.White.copy(alpha = 0.9f), w * 0.13f, Offset(w * 0.3f, h * 0.3f))
            }
            MicaPattern.BLOCKS -> {
                drawRoundRect(palette.secondary, Offset(w * 0.14f, h * 0.14f), Size(w * 0.38f, h * 0.38f), CornerRadius(w * 0.08f))
                drawRoundRect(palette.tertiary, Offset(w * 0.48f, h * 0.48f), Size(w * 0.38f, h * 0.38f), CornerRadius(w * 0.08f))
                drawCircle(Color.White.copy(alpha = 0.9f), w * 0.14f, Offset(w * 0.70f, h * 0.28f))
            }
            MicaPattern.DIAMOND -> {
                val p = Path().apply {
                    moveTo(w * 0.5f, h * 0.14f)
                    lineTo(w * 0.86f, h * 0.5f)
                    lineTo(w * 0.5f, h * 0.86f)
                    lineTo(w * 0.14f, h * 0.5f)
                    close()
                }
                drawPath(p, palette.secondary.copy(alpha = 0.9f))
                drawCircle(Color.White.copy(alpha = 0.9f), w * 0.14f, Offset(w * 0.5f, h * 0.5f))
            }
            MicaPattern.PULSE -> {
                drawCircle(palette.tertiary.copy(alpha = 0.65f), w * 0.38f, Offset(w * 0.5f, h * 0.5f))
                drawCircle(palette.secondary.copy(alpha = 0.88f), w * 0.26f, Offset(w * 0.5f, h * 0.5f))
                drawRoundRect(Color.White.copy(alpha = 0.95f), Offset(w * 0.43f, h * 0.34f), Size(w * 0.14f, h * 0.32f), CornerRadius(w * 0.07f))
            }
        }
    }
}

@Composable
private fun ServerSetupScreen(
    darkMode: Boolean,
    onToggleTheme: () -> Unit,
    onConnected: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var urlDraft by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }

    Box(Modifier.fillMaxSize().padding(20.dp), contentAlignment = Alignment.Center) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
            modifier = Modifier.fillMaxWidth().widthIn(max = 380.dp)
        ) {
            Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    PixelDriveWordmark(darkMode)
                    IconButton(onClick = onToggleTheme) {
                        Icon(if (darkMode) Icons.Outlined.LightMode else Icons.Outlined.DarkMode, null)
                    }
                }
                Text("Connect to server", fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                OutlinedTextField(
                    value = urlDraft,
                    onValueChange = { urlDraft = it },
                    placeholder = { Text("https://your-server.example") },
                    singleLine = true,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
                Button(
                    enabled = !busy && urlDraft.isNotBlank(),
                    onClick = {
                        scope.launch {
                            busy = true
                            err = null
                            PixelDriveApi.ping(urlDraft)
                                .onSuccess { onConnected(PixelDriveApi.normalizeUrl(urlDraft)) }
                                .onFailure { err = it.message ?: "Could not reach server" }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(44.dp),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text(if (busy) "Checking..." else "Continue")
                }
            }
        }
    }
}

@Composable
private fun LoginScreen(
    serverUrl: String,
    darkMode: Boolean,
    onToggleTheme: () -> Unit,
    onChangeServer: () -> Unit,
    onSignedIn: (UserSession) -> Unit
) {
    val scope = rememberCoroutineScope()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }

    Box(Modifier.fillMaxSize().padding(20.dp), contentAlignment = Alignment.Center) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
            modifier = Modifier.fillMaxWidth().widthIn(max = 380.dp)
        ) {
            Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    PixelDriveWordmark(darkMode)
                    IconButton(onClick = onToggleTheme) {
                        Icon(if (darkMode) Icons.Outlined.LightMode else Icons.Outlined.DarkMode, null)
                    }
                }
                Text("Sign in", fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                Text(serverUrl, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email") },
                    singleLine = true,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password") },
                    singleLine = true,
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        IconButton(onClick = { showPassword = !showPassword }) {
                            Icon(
                                imageVector = if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                contentDescription = if (showPassword) "Hide password" else "Show password",
                                tint = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                err?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
                Button(
                    enabled = !busy && email.isNotBlank() && password.isNotBlank(),
                    onClick = {
                        scope.launch {
                            busy = true
                            err = null
                            PixelDriveApi.signIn(serverUrl, email, password)
                                .onSuccess(onSignedIn)
                                .onFailure { err = it.message ?: "Sign-in failed" }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(44.dp),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text(if (busy) "Signing in..." else "Sign in")
                }
                TextButton(onClick = onChangeServer, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                    Text("Change server", fontSize = 12.sp)
                }
            }
        }
    }
}

private fun openCompanionApp(context: Context, uriString: String) {
    runCatching {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uriString)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
}
