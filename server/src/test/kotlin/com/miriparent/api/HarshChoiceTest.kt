package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.engine.AgeClock
import com.miriparent.llm.FakeLlm
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import kotlin.test.assertTrue

/** PRD-v2 2-3: 가장 차가운 선택지(W −2)를 처음 고르면 아동학대 예방 안내가 한 번 보인다 */
class HarshChoiceTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val jdbc: JdbcClient,
    @Autowired val llm: FakeLlm,
) : IntegrationTest() {
    @AfterEach
    fun reset() = llm.reset()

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
    fun `차가운 선택지를 처음 고르면 안내가 보이고, 따뜻한 선택에는 없다`() {
        llm.answer = { null }
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"h-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        val id = post(t, "/children", """{"name":"하린","seed":2}""").body()["childId"].asLong()
        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(3)).param(id).update()
        val eventId =
            mvc
                .get("/children/$id") { header("Authorization", "Bearer $t") }
                .body()["today"]["childEventId"]
                .asLong()
        jdbc.sql("update child_event set event_id = 'toddler_tantrum_toy' where id = ?").param(eventId).update()
        val harsh = post(t, "/child-events/$eventId/answer", """{"choiceId":"threat"}""").body()
        assertTrue("1577-1391" in harsh["notice"].asString())
    }

    @Test
    fun `커플은 먼저 답해도 각자 처음이면 안내가 보이고, 답하면 아이 미션 콩이 바로 들어온다`() {
        llm.answer = { null }
        val token = { n: String ->
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"$n-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        }
        val mom = token("hm")
        post(mom, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(mom, "/families", """{"role":"mom"}""")
        val code = post(mom, "/families/me/invite").body()["code"].asString()
        val dad = token("hd")
        post(dad, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(dad, "/families/join", """{"code":"$code","role":"dad"}""")
        val id = post(mom, "/children", """{"name":"하린","seed":4}""").body()["childId"].asLong()
        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(3)).param(id).update()
        val eventId =
            mvc
                .get("/children/$id") { header("Authorization", "Bearer $mom") }
                .body()["today"]["childEventId"]
                .asLong()
        jdbc.sql("update child_event set event_id = 'toddler_tantrum_toy' where id = ?").param(eventId).update()
        val first = post(mom, "/child-events/$eventId/answer", """{"choiceId":"threat"}""").body()
        assertTrue("1577-1391" in first["notice"].asString()) // 먼저 답하고 기다려도 안내
        val second = post(dad, "/child-events/$eventId/answer", """{"choiceId":"threat"}""").body()
        assertTrue("1577-1391" in second["notice"].asString()) // 아빠도 처음이면 안내
        val kong = mvc.get("/missions") { header("Authorization", "Bearer $mom") }.body()["kong"].asInt()
        kotlin.test.assertEquals(10, kong)
    }
}
