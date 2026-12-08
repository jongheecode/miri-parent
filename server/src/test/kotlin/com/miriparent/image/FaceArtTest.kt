package com.miriparent.image

import org.junit.jupiter.api.Test
import java.io.ByteArrayInputStream
import java.io.File
import javax.imageio.ImageIO
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class FaceArtTest {
    @Test
    fun `같은 아이는 늘 같은 얼굴이고, 나이가 들면 얼굴이 바뀐다`() {
        val baby = FaceArt.childFace(7, 0)
        assertContentEquals(baby, FaceArt.childFace(7, 0))
        assertFalse(baby.contentEquals(FaceArt.childFace(7, 12)))
        assertFalse(baby.contentEquals(FaceArt.childFace(8, 0)))
        assertNotNull(ImageIO.read(ByteArrayInputStream(baby)))
        assertTrue(FaceArt.dataUri(baby).startsWith("data:image/png;base64,"))
        val look = FaceArt.colors(7)
        assertTrue((look["skin"] as String).matches(Regex("#[0-9A-F]{6}")))
        assertEquals(look, FaceArt.colors(7))

        // 눈으로 확인할 때: build/faces에 나이별 얼굴과 우정 사진을 남긴다
        val dir = File("build/faces").apply { mkdirs() }
        for (age in listOf(0, 3, 8, 15, 18)) File(dir, "face-7-$age.png").writeBytes(FaceArt.childFace(7, age))
        File(dir, "face-12-8.png").writeBytes(FaceArt.childFace(12, 8))
        File(dir, "together.png").writeBytes(FaceArt.together(7, 8, 12, 8, close = true))
    }
}
