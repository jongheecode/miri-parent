package com.miriparent.api

import com.miriparent.IntegrationTest
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 완료 기준: 동 이름과 장소 이름을 적으면 우리 아이 화면에만 붙고, 기호·모르는 장소는 거절한다 */
class NeighborhoodFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun put(
        t: String,
        body: String,
    ) = mvc.put("/me/neighborhood") {
        header("Authorization", "Bearer $t")
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    @Test
    fun `동네 이름을 적으면 지도 이름표에 쓰이고, 기호나 모르는 장소는 안 된다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"n-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        val auth = { b: org.springframework.test.web.servlet.MockHttpServletRequestDsl -> b.header("Authorization", "Bearer $t") }
        mvc.post("/me/survey") {
            auth(this)
            contentType = MediaType.APPLICATION_JSON
            content = """{"answers":${List(20) { 3 }}}"""
        }
        mvc.post("/families") {
            auth(this)
            contentType = MediaType.APPLICATION_JSON
            content = """{"role":"mom"}"""
        }
        val id =
            mvc
                .post("/children") {
                    auth(this)
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"name":"하린","seed":1}"""
                }.body()["childId"]
                .asLong()

        val saved = put(t, """{"dong":" 망원동 ","names":{"school":"망원초등학교","park":""}}""").body()
        assertEquals("망원동", saved["dong"].asString())
        assertEquals(1, saved["names"].size()) // 빈 이름은 지운다
        assertEquals("망원초등학교", mvc.get("/children/$id") { auth(this) }.body()["placeNames"]["school"].asString())

        put(t, """{"names":{"school":"학교★"}}""").andExpect { status { isBadRequest() } }
        put(t, """{"names":{"moon":"달나라"}}""").andExpect { status { isBadRequest() } }
        put(t, """{"names":{"school":"${"가".repeat(21)}"}}""").andExpect { status { isBadRequest() } }
        assertTrue(mvc.get("/me/neighborhood") { auth(this) }.body()["names"].has("school")) // 거절되면 그대로
    }
}
