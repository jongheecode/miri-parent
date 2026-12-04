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

/** 베타 게이트 지표: "실제로 대화했다" 응답과 운영 지표 API */
class BetaMetricsTest(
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
    fun `이번 주 질문으로 이야기했는지 답하면 결산에 남고, 다시 답하면 바뀐다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"talked-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        val id = post(t, "/children", """{"name":"하린","seed":1}""").body()["childId"].asLong()
        val report = { mvc.get("/children/$id/report") { header("Authorization", "Bearer $t") }.body() }

        assertTrue(report()["talked"].isNull)
        post(t, "/children/$id/report/talked", """{"talked":false}""").andExpect { status { isOk() } }
        post(t, "/children/$id/report/talked", """{"talked":true}""")
        assertTrue(report()["talked"].asBoolean())

        val m = mvc.get("/admin/metrics") { header("X-Admin-Token", "test-admin-token") }.andExpect { status { isOk() } }.body()
        assertTrue(m["users"].asDouble() >= 1)
        assertTrue(m["talkedResponses"].asLong() >= 1) // 같은 주에 두 번 답해도 한 건
        assertTrue(m["talkedRate"].asDouble() in 0.0..1.0)
    }

    @Test
    fun `운영 지표는 토큰이 맞을 때만 보인다`() {
        mvc.get("/admin/metrics").andExpect { status { isNotFound() } }
        mvc.get("/admin/metrics") { header("X-Admin-Token", "wrong") }.andExpect { status { isNotFound() } }
        val m = mvc.get("/admin/metrics") { header("X-Admin-Token", "test-admin-token") }.body()
        assertEquals(setOf("retentionD1", "retentionD7", "retentionD14").all { m.has(it) }, true)
    }
}
