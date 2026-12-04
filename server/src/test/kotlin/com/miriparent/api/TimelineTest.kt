package com.miriparent.api

import com.miriparent.IntegrationTest
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 성장 타임라인 (기획서 화면 8): 이정표와 기억 카드 */
class TimelineTest(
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

    @Test
    fun `태어난 날의 첫 이정표에 답하면 타임라인과 기억 카드에 남는다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"timeline-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"dad"}""")
        val id = post(t, "/children", """{"name":"하린","seed":1}""").body()["childId"].asLong()
        val today = mvc.get("/children/$id") { header("Authorization", "Bearer $t") }.body()["today"]
        assertEquals("first_smile", today["eventId"].asString())

        val before = mvc.get("/children/$id/timeline") { header("Authorization", "Bearer $t") }.body()
        assertTrue(before["milestones"][0]["answers"].isEmpty)

        post(t, "/child-events/${today["childEventId"].asLong()}/answer", """{"choiceId":"smile_back"}""")
        val after = mvc.get("/children/$id/timeline") { header("Authorization", "Bearer $t") }.andExpect { status { isOk() } }.body()
        val m = after["milestones"][0]
        assertEquals(0, m["ageYears"].asInt())
        assertEquals("아빠", m["answers"][0]["label"].asString())
        assertTrue(m["answers"][0]["said"].asString().contains("같이 웃으면서"))
        val card = after["memories"][0]
        assertTrue(card["childSaid"].asString().startsWith("헤에"))
        assertTrue(card["parentSaid"].asString().contains("같이 웃으면서"))

        val other =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"stranger-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        mvc.get("/children/$id/timeline") { header("Authorization", "Bearer $other") }.andExpect { status { isNotFound() } }
    }
}
