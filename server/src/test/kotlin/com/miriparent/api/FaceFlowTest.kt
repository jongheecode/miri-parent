package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.image.FaceArt
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.util.Base64
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** 부모 얼굴 사진: 동의를 받고 본인 사진만, 원본은 남기지 않고, 아이 얼굴 사진이 생긴다 */
class FaceFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun post(
        t: String,
        url: String,
        body: String = "{}",
    ) = mvc.post(url) {
        header("Authorization", "Bearer $t")
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    private fun get(
        t: String,
        url: String,
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }.body()

    @Test
    fun `사진을 올리면 아이 얼굴 사진이 생기고, 거두면 사라진다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"face-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        assertTrue(get(t, "/families/me/birth-preview?seed=5")["face"].isNull)
        val id = post(t, "/children", """{"name":"하린","seed":5}""").body()["childId"].asLong()
        assertTrue(get(t, "/children/$id")["face"].isNull)
        assertFalse(get(t, "/me")["hasFace"].asBoolean())

        val photo = Base64.getEncoder().encodeToString(FaceArt.childFace(99, 30)) // 아무 사진
        post(t, "/me/face", """{"image":"$photo","consent":false}""").andExpect { status { isBadRequest() } }
        post(t, "/me/face", """{"image":"${Base64.getEncoder().encodeToString("not an image".toByteArray())}","consent":true}""")
            .andExpect { status { isBadRequest() } }
        // 작은 파일이 60000×60000을 주장해도 픽셀을 풀지 않고 거절한다
        post(t, "/me/face", """{"image":"${Base64.getEncoder().encodeToString(hugePngHeader())}","consent":true}""")
            .andExpect { status { isBadRequest() } }
        post(t, "/me/face", """{"image":"data:image/png;base64,$photo","consent":true}""").andExpect { status { isOk() } }

        assertTrue(get(t, "/me")["hasFace"].asBoolean())
        val face = get(t, "/children/$id")["face"].asString()
        assertEquals(FaceArt.dataUri(FaceArt.childFace(5, 0)), face) // 0살 얼굴
        assertTrue(get(t, "/families/me/birth-preview?seed=5")["face"].asString().startsWith("data:image/png;base64,"))

        mvc.delete("/me/face") { header("Authorization", "Bearer $t") }.andExpect { status { isOk() } }
        assertTrue(get(t, "/children/$id")["face"].isNull)
    }

    /** 머리말(IHDR)만 있고 크기는 60000×60000이라고 적힌 PNG */
    private fun hugePngHeader(): ByteArray {
        val ihdr =
            java.nio.ByteBuffer
                .allocate(17)
                .put("IHDR".toByteArray())
                .putInt(60000)
                .putInt(60000)
                .put(byteArrayOf(8, 2, 0, 0, 0))
                .array()
        val crc =
            java.util.zip
                .CRC32()
                .apply { update(ihdr) }
                .value
                .toInt()
        return java.nio.ByteBuffer
            .allocate(8 + 4 + 17 + 4)
            .put(byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10))
            .putInt(13)
            .put(ihdr)
            .putInt(crc)
            .array()
    }
}
