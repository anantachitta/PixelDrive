package com.anantachitta.pixeldrive

import androidx.compose.ui.graphics.Color
import kotlin.math.abs

enum class MicaPattern { BARS, ARCS, WAVES, BLOCKS, DIAMOND, PULSE }

data class MicaPalette(
    val id: String,
    val primary: Color,
    val secondary: Color,
    val tertiary: Color,
    val pattern: MicaPattern
)

val MICA_PALETTES = listOf(
    MicaPalette("cobalt", Color(0xFF0078D4), Color(0xFF4CC2FF), Color(0xFF038387), MicaPattern.BARS),
    MicaPalette("iris", Color(0xFF8764B8), Color(0xFFC239B3), Color(0xFF4CC2FF), MicaPattern.ARCS),
    MicaPalette("teal", Color(0xFF038387), Color(0xFF50E6FF), Color(0xFF107C10), MicaPattern.WAVES),
    MicaPalette("amber", Color(0xFFCA5010), Color(0xFFFFB900), Color(0xFFD13438), MicaPattern.BLOCKS),
    MicaPalette("sage", Color(0xFF107C10), Color(0xFF6CCB5F), Color(0xFF038387), MicaPattern.DIAMOND),
    MicaPalette("berry", Color(0xFFC239B3), Color(0xFFFF8AD8), Color(0xFF8764B8), MicaPattern.PULSE),
)

fun micaPaletteFor(seed: String): MicaPalette {
    var h = 2166136261u
    for (ch in seed) {
        h = (h xor ch.code.toUInt()) * 16777619u
    }
    return MICA_PALETTES[abs(h.toInt()) % MICA_PALETTES.size]
}
