package com.miriparent.image

import java.awt.BasicStroke
import java.awt.Color
import java.awt.Graphics2D
import java.awt.RenderingHints
import java.awt.geom.Arc2D
import java.awt.geom.Ellipse2D
import java.awt.geom.RoundRectangle2D
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.SplittableRandom
import javax.imageio.ImageIO

/**
 * 아이 얼굴과 우정 사진의 목업 (기획서 '실사 얼굴: 1살마다 새 사진').
 * 이미지 생성 서비스가 붙기 전까지 시드와 나이로 같은 아이가 자라는 모습을 그림으로 그린다. 같은 시드면 늘 같은 얼굴이다.
 * ponytail: 목업이라 표정 5장 세트와 이정표 장면 사진은 없다. 실제 생성으로 바꿀 때 이 객체만 바꾸고(생성 결과는 저장), 앱은 그대로 둔다
 */
object FaceArt {
    private const val SIZE = 320

    // 최근에 그린 것만 남긴다 (오래 안 쓴 것부터 버림). 그리기는 몇 ms라 놓쳐도 다시 그리면 된다
    private const val CACHE_MAX = 512
    private val cache =
        java.util.Collections.synchronizedMap(
            object : LinkedHashMap<String, ByteArray>(64, 0.75f, true) {
                override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ByteArray>) = size > CACHE_MAX
            },
        )

    private val skins = listOf(Color(0xFFE3CC), Color(0xF8D3B2), Color(0xEFC29C))
    private val hairs = listOf(Color(0x3B2A22), Color(0x24191A), Color(0x5A3A26))
    private val backs = listOf(Color(0xFFE3EB), Color(0xDDF3EA), Color(0xFFF1CF), Color(0xE4E6FA))
    private val shirts = listOf(Color(0xF58AA6), Color(0x7FCDB4), Color(0xF6C35C), Color(0x9AA7E8))

    private data class Look(
        val skin: Color,
        val hair: Color,
        val back: Color,
        val shirt: Color,
        val longHair: Boolean,
    )

    private fun look(seed: Long): Look {
        val r = SplittableRandom(seed * 31 + 7)
        return Look(
            skins[r.nextInt(skins.size)],
            hairs[r.nextInt(hairs.size)],
            backs[r.nextInt(backs.size)],
            shirts[r.nextInt(shirts.size)],
            r.nextBoolean(),
        )
    }

    private fun cached(
        key: String,
        draw: (String) -> ByteArray,
    ): ByteArray = cache[key] ?: draw(key).also { cache[key] = it }

    /** 앱이 그리는 캐릭터에 쓰는 생김새 (얼굴 사진과 같은 아이로 보이게 같은 값). 사진 동의와 상관없이 쓴다 */
    fun colors(seed: Long): Map<String, Any> {
        val l = look(seed)
        val hex = { c: Color -> "#%06X".format(c.rgb and 0xFFFFFF) }
        return mapOf("skin" to hex(l.skin), "hair" to hex(l.hair), "shirt" to hex(l.shirt), "longHair" to l.longHair)
    }

    fun dataUri(png: ByteArray): String = "data:image/png;base64," + Base64.getEncoder().encodeToString(png)

    /** [age]살 얼굴 (0~18). 나이가 들수록 얼굴이 길어지고 머리가 자란다 */
    fun childFace(
        seed: Long,
        age: Int,
    ): ByteArray =
        cached("face:$seed:$age") {
            png(SIZE, SIZE) { g ->
                val l = look(seed)
                g.color = l.back
                g.fillRect(0, 0, SIZE, SIZE)
                drawChild(g, l, age.coerceIn(0, 18), SIZE / 2.0, SIZE * 0.56, 1.0)
            }
        }

    /** 두 아이가 함께 나온 우정 사진. [close]면 서로 붙어 서고 배경이 밝다 */
    fun together(
        seedA: Long,
        ageA: Int,
        seedB: Long,
        ageB: Int,
        close: Boolean,
    ): ByteArray =
        cached("together:$seedA:$ageA:$seedB:$ageB:$close") {
            val w = 480
            val h = 320
            png(w, h) { g ->
                g.color = if (close) Color(0xFFF1CF) else Color(0xE9EEF5)
                g.fillRect(0, 0, w, h)
                // 놀이터 바닥과 하늘 구름
                g.color = if (close) Color(0xC8EBC0) else Color(0xD6DEE6)
                g.fill(RoundRectangle2D.Double(-40.0, h * 0.72, w + 80.0, h * 0.6, 120.0, 120.0))
                g.color = Color(255, 255, 255, 200)
                g.fill(Ellipse2D.Double(40.0, 30.0, 90.0, 34.0))
                g.fill(Ellipse2D.Double(330.0, 46.0, 110.0, 38.0))
                val gap = if (close) 92.0 else 128.0
                drawChild(g, look(seedA), ageA.coerceIn(0, 18), w / 2.0 - gap, h * 0.6, 0.82)
                drawChild(g, look(seedB), ageB.coerceIn(0, 18), w / 2.0 + gap, h * 0.6, 0.82)
            }
        }

    private fun png(
        w: Int,
        h: Int,
        draw: (Graphics2D) -> Unit,
    ): ByteArray {
        val img = BufferedImage(w, h, BufferedImage.TYPE_INT_RGB)
        val g = img.createGraphics()
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
        g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE)
        draw(g)
        g.dispose()
        return ByteArrayOutputStream().use {
            ImageIO.write(img, "png", it)
            it.toByteArray()
        }
    }

    /** 얼굴 중심 (cx, cy), 배율 k */
    private fun drawChild(
        g: Graphics2D,
        l: Look,
        age: Int,
        cx: Double,
        cy: Double,
        k: Double,
    ) {
        val grow = age / 18.0
        val fw = (150 - 10 * grow) * k // 아기일수록 얼굴이 둥글고 넓다
        val fh = (138 + 42 * grow) * k
        val top = cy - fh / 2

        // 어깨와 옷
        g.color = l.shirt
        val sw = (150 + 70 * grow) * k
        g.fill(RoundRectangle2D.Double(cx - sw / 2, cy + fh * 0.38, sw, 200 * k, 90 * k, 90 * k))
        // 목
        g.color = l.skin.darker().let { Color(it.red, it.green, it.blue, 255) }
        g.fill(RoundRectangle2D.Double(cx - 18 * k, cy + fh * 0.3, 36 * k, (18 + 26 * grow) * k, 16 * k, 16 * k))

        // 긴 머리는 얼굴 뒤로
        if (l.longHair && age >= 4) {
            g.color = l.hair
            val len = (70 + 80 * grow) * k
            g.fill(RoundRectangle2D.Double(cx - fw * 0.56, top + fh * 0.1, fw * 1.12, fh * 0.55 + len * 0.5, 60 * k, 60 * k))
        }

        // 얼굴
        g.color = l.skin
        g.fill(Ellipse2D.Double(cx - fw / 2, top, fw, fh))
        // 귀
        g.fill(Ellipse2D.Double(cx - fw / 2 - 10 * k, cy - 4 * k, 22 * k, 30 * k))
        g.fill(Ellipse2D.Double(cx + fw / 2 - 12 * k, cy - 4 * k, 22 * k, 30 * k))

        // 앞머리
        g.color = l.hair
        when {
            age <= 1 -> {
                // 정수리 곱슬 한 가닥
                g.stroke = BasicStroke((6 * k).toFloat(), BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)
                g.draw(Arc2D.Double(cx - 14 * k, top - 10 * k, 28 * k, 26 * k, 200.0, 250.0, Arc2D.OPEN))
            }

            else -> {
                val cap = fh * (0.42 - 0.06 * grow)
                g.fill(Arc2D.Double(cx - fw * 0.54, top - 8 * k, fw * 1.08, cap * 2, 0.0, 180.0, Arc2D.PIE))
                // 앞머리 끝을 둥글게 잘라 이마를 보인다
                g.color = l.skin
                g.fill(Ellipse2D.Double(cx - fw * 0.3, top + cap * 0.62, fw * 0.6, cap * 0.9))
                g.color = l.hair
                if (age >= 13) g.fill(Ellipse2D.Double(cx - fw * 0.36, top + cap * 0.35, fw * 0.4, cap * 0.5)) // 옆으로 넘긴 앞머리
            }
        }

        // 눈: 아기일수록 크고 아래쪽에
        val eyeY = cy - fh * (0.02 - 0.1 * grow)
        val eyeX = fw * 0.2
        val er = (13 - 4 * grow) * k
        g.color = Color(0x2B2024)
        for (side in listOf(-1, 1)) {
            g.fill(Ellipse2D.Double(cx + side * eyeX - er, eyeY - er * 1.1, er * 2, er * 2.2))
        }
        g.color = Color.WHITE
        for (side in listOf(-1, 1)) {
            g.fill(Ellipse2D.Double(cx + side * eyeX - er * 0.25, eyeY - er * 0.8, er * 0.7, er * 0.7))
        }
        // 눈썹 (자랄수록 진하게)
        if (age >= 3) {
            g.color = l.hair
            g.stroke = BasicStroke(((2 + 2 * grow) * k).toFloat(), BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)
            for (side in listOf(-1, 1)) {
                g.draw(Arc2D.Double(cx + side * eyeX - er * 1.3, eyeY - er * 3.0, er * 2.6, er * 1.6, 30.0, 120.0, Arc2D.OPEN))
            }
        }
        // 볼
        g.color = Color(0xFF, 0x9C, 0xB0, 110)
        val blushY = eyeY + er * 1.6
        g.fill(Ellipse2D.Double(cx - fw * 0.38, blushY, fw * 0.2, er * 1.3))
        g.fill(Ellipse2D.Double(cx + fw * 0.18, blushY, fw * 0.2, er * 1.3))
        // 입
        g.color = Color(0xB4505E)
        g.stroke = BasicStroke((4 * k).toFloat(), BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)
        val mw = (30 - 6 * grow) * k
        g.draw(Arc2D.Double(cx - mw / 2, blushY - er * 0.2, mw, mw * 0.8, 200.0, 140.0, Arc2D.OPEN))
    }
}
