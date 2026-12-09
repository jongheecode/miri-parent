package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Personality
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

/** 완료 기준: 쌓인 응답으로 성격 경로가 정해지고, 판정 없는 한 줄로만 보인다 (숫자·경로 이름은 보이지 않는다) */
class PersonalityFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val jdbc: JdbcClient,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun token() =
        mvc
            .post("/auth/dev") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"token":"p-${System.nanoTime()}"}"""
            }.body()["accessToken"]
            .asString()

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
    fun `폭언이 쌓이면 위축이나 공격성 쪽 한 줄이 보이고, 어린아이에게는 없다`() {
        val t = token()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        val id = post(t, "/children", """{"name":"하린","seed":5}""").body()["childId"].asLong()
        val me = get(t, "/me")["userId"].asLong()
        repeat(6) {
            jdbc
                .sql("insert into interaction (child_id, user_id, input_text, warmth, structure) values (?, ?, '시끄러', -2, 2)")
                .param(id)
                .param(me)
                .update()
        }
        assertTrue(get(t, "/children/$id")["personality"].isNull) // 아기에게는 경로가 없다

        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(9)).param(id).update()
        val line = get(t, "/children/$id")["personality"].asString()
        val harsh = listOf(Personality.Path.WITHDRAWN.sign, Personality.Path.AGGRESSIVE.sign)
        assertTrue(line in harsh, line)
        assertEquals(line, get(t, "/children/$id/report")["personality"].asString())
        assertTrue(Personality.Path.entries.none { it.label in line }) // 경로 이름(판정)은 보이지 않는다
    }
}
