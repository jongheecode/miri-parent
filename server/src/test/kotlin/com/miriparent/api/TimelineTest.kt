package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Stat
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
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 성장 타임라인 (기획서 화면 8): 이정표와 기억 카드 */
class TimelineTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val jdbc: JdbcClient,
    @Autowired val repo: ChildRepository,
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

    @Test
    fun `2살이 되면 0~2세 졸업 기록이 생긴다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"grad-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        val id = post(t, "/children", """{"name":"하린","seed":1}""").body()["childId"].asLong()
        val timeline = { mvc.get("/children/$id/timeline") { header("Authorization", "Bearer $t") }.body() }
        assertTrue(timeline()["graduations"].isEmpty) // 아직 0살

        // 2살 다음 날로 옮기고, 졸업 날 지표를 올려 둔다
        val day2 = AgeClock.firstDayOfAge(2)
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(day2 + 1)
            .param(id)
            .update()
        jdbc
            .sql("update child_event set date = date - ? where child_id = ?")
            .param(day2 + 1)
            .param(id)
            .update()
        val child = repo.find(id)!!
        val birth = repo.latestState(id)!!.second
        repo.saveState(id, child.bornOn, birth, false)
        repo.saveState(id, child.bornOn.plusDays(day2.toLong()), birth.plus(mapOf(Stat.ATTACHMENT to 10.0)), false)

        val g = timeline()["graduations"]
        assertEquals(1, g.size())
        assertEquals(2, g[0]["ageYears"].asInt())
        assertEquals(0, g[0]["fromAge"].asInt())
        assertEquals(child.bornOn.plusDays(day2.toLong()).toString(), g[0]["date"].asString())
        val attachment = g[0]["stats"][0]
        assertEquals("애착", attachment["label"].asString())
        assertEquals(10, attachment["to"].asInt() - attachment["from"].asInt())
        assertEquals(1, g[0]["milestones"].asInt()) // 태어난 날의 첫 이정표
        assertTrue(g[0]["next"].asString().contains("학원"))
    }
}
