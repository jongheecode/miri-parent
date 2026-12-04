package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildService
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.LocalDate
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** 설정 (기획서 화면 10): 알림 시간, 휴가 모드, 커플 해제, 계정 삭제 */
class SettingsFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val repo: ChildRepository,
    @Autowired val children: ChildService,
    @Autowired val jdbc: JdbcClient,
    @Autowired val clock: Clock,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun today() = LocalDate.now(clock)

    private fun token(name: String) =
        mvc
            .post("/auth/dev") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"token":"$name-${System.nanoTime()}"}"""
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
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }

    private fun solo(): Pair<String, Long> {
        val t = token("solo")
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        return t to post(t, "/children", """{"name":"하린","seed":1}""").body()["childId"].asLong()
    }

    private fun couple(): Triple<String, String, Long> {
        val (mom, id) = solo()
        val code = post(mom, "/families/me/invite").body()["code"].asString()
        val dad = token("dad")
        post(dad, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(dad, "/families/join", """{"code":"$code","role":"dad"}""").andExpect { status { isOk() } }
        return Triple(mom, dad, id)
    }

    @Test
    fun `알림 시간은 6~22시, 그 시간에 아직 답하지 않은 사람에게만 알린다`() {
        val (t, id) = solo()
        assertEquals(8, get(t, "/me/settings").body()["pushHour"].asInt())
        mvc
            .put("/me/settings") {
                header("Authorization", "Bearer $t")
                contentType = MediaType.APPLICATION_JSON
                content = """{"pushHour":23}"""
            }.andExpect { status { isBadRequest() } }
        mvc.put("/me/settings") {
            header("Authorization", "Bearer $t")
            contentType = MediaType.APPLICATION_JSON
            content = """{"pushHour":21}"""
        }
        assertEquals(21, get(t, "/me/settings").body()["pushHour"].asInt())

        assertTrue(repo.dueToday(21, today()).any { it.childId == id })
        assertTrue(repo.dueToday(8, today()).none { it.childId == id })
        val event = get(t, "/children/$id").body()["today"]
        post(t, "/child-events/${event["childEventId"].asLong()}/answer", """{"choiceId":"${event["choices"][0]["id"].asString()}"}""")
        assertTrue(repo.dueToday(21, today()).none { it.childId == id }) // 답했으면 알리지 않는다
    }

    @Test
    fun `휴가 중에는 나이와 지표가 그대로이고 답할 수 없다`() {
        val (t, id) = solo()
        post(t, "/children/$id/vacation", """{"days":15}""").andExpect { status { isBadRequest() } }
        val v = post(t, "/children/$id/vacation", """{"days":3}""").andExpect { status { isOk() } }.body()
        assertEquals(today().plusDays(2).toString(), v["pausedUntil"].asString())
        post(t, "/children/$id/vacation", """{"days":3}""").andExpect { status { isConflict() } } // 이미 휴가 중
        post(t, "/children/$id/talk", """{"text":"안녕"}""").andExpect { status { isConflict() } }
        assertEquals(today().plusDays(2).toString(), get(t, "/children/$id").body()["pausedUntil"].asString())

        // 사흘 뒤: 휴가 이틀(+1, +2일)은 멈추고 하루(+3일)만 자란다
        val before = repo.find(id)!!
        val stats = repo.latestState(id)!!.second
        assertNull(children.morning(id, today().plusDays(1)))
        children.dailyTick(id, today().plusDays(3))
        val after = repo.find(id)!!
        assertEquals(before.bornOn.plusDays(2), after.bornOn)
        assertEquals(before.lastResponseOn.plusDays(2), after.lastResponseOn)
        // 휴가 이틀은 지표가 그대로라, 사흘 뒤 상태는 하루만 갱신한 것과 같다 (조부모 돌봄도 아니다)
        val oneDay =
            com.miriparent.engine.DailyTick
                .tick(stats, before.temperament.current, before.temperament.born, 1, 1)
        assertEquals(
            oneDay.stats[com.miriparent.engine.Stat.STRESS],
            repo.state(id, today().plusDays(3))!!.first[com.miriparent.engine.Stat.STRESS],
        )
        assertEquals(false, repo.state(id, today().plusDays(3))!!.second)
    }

    @Test
    fun `휴가를 일찍 끝내면 오늘 이벤트가 온다`() {
        val (t, id) = solo()
        post(t, "/children/$id/vacation", """{"days":5}""")
        val v = mvc.delete("/children/$id/vacation") { header("Authorization", "Bearer $t") }.andExpect { status { isOk() } }.body()
        assertTrue(v["pausedUntil"].isNull)
        post(t, "/children/$id/talk", """{"text":"안녕"}""").andExpect { status { isOk() } }
    }

    @Test
    fun `커플 해제하면 아이는 멈추고, 30일 동안 기록만 보이다가 지워진다`() {
        val (mom, dad, id) = couple()
        post(mom, "/families/me/unlink").andExpect { status { isOk() } }
        val child = get(dad, "/children/$id").andExpect { status { isOk() } }.body()
        assertEquals("stopped", child["status"].asString())
        assertEquals(today().plusDays(30).toString(), child["deleteOn"].asString())
        post(dad, "/children/$id/talk", """{"text":"안녕"}""").andExpect { status { isConflict() } }
        get(dad, "/children/$id/report").andExpect { status { isOk() } }
        assertTrue(repo.growingIds().none { it == id })

        assertEquals(0, repo.purgeStopped(30, today().plusDays(30)))
        assertTrue(repo.purgeStopped(30, today().plusDays(31)) >= 1)
        assertNull(repo.find(id))
        assertTrue(get(mom, "/me").body()["familyId"].isNull) // 다시 시작할 수 있다
    }

    @Test
    fun `혼자 키우다 계정을 지우면 아이까지 지워진다`() {
        val (t, id) = solo()
        post(t, "/children", """{"name":"서아","seed":2}""").andExpect { status { isConflict() } } // 가족당 한 명
        mvc.delete("/me") { header("Authorization", "Bearer $t") }.andExpect { status { isOk() } }
        assertNull(repo.find(id))
    }

    @Test
    fun `커플 중 한 명이 계정을 지우면 상대에게 기록이 30일 남고 작성자만 비워진다`() {
        val (mom, dad, id) = couple()
        val event = get(mom, "/children/$id").body()["today"]
        post(mom, "/child-events/${event["childEventId"].asLong()}/answer", """{"choiceId":"${event["choices"][0]["id"].asString()}"}""")
        mvc.delete("/me") { header("Authorization", "Bearer $mom") }.andExpect { status { isOk() } }

        assertEquals("stopped", get(dad, "/children/$id").body()["status"].asString())
        val authors =
            jdbc
                .sql("select user_id from interaction where child_id = ?")
                .param(id)
                .query { rs, _ -> rs.getObject(1) }
                .list()
        assertTrue(authors.isNotEmpty() && authors.all { it == null })
    }
}
