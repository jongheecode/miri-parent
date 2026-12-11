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
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.LocalDateTime
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** 완료 기준: 일과표에 블록을 넣고, 시간이 되면 보내고, 거부하면 대응하고, 커플 중 먼저 정한 쪽만 적용된다 */
class ScheduleFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val jdbc: JdbcClient,
    @Autowired val repo: ChildRepository,
    @Autowired val clock: Clock,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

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

    private fun survey(t: String) = post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")

    private fun couple(seed: Int = 5): Triple<String, String, Long> {
        val mom = token("mom")
        survey(mom)
        post(mom, "/families", """{"role":"mom"}""")
        val code = post(mom, "/families/me/invite").body()["code"].asString()
        val dad = token("dad")
        survey(dad)
        post(dad, "/families/join", """{"code":"$code","role":"dad"}""")
        val id = post(mom, "/children", """{"name":"하린","seed":$seed}""").body()["childId"].asLong()
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(AgeClock.firstDayOfAge(8))
            .param(id)
            .update()
        return Triple(mom, dad, id)
    }

    /** 지금 시각을 덮는 블록 (검증을 거치지 않고 바로 넣는다: 테스트가 밤에 돌아도 되게) */
    private fun blockNow(
        childId: Long,
        activity: String = "english",
    ): Long {
        val now = LocalDateTime.now(clock)
        val t = now.toLocalTime().toSecondOfDay() / 60
        return jdbc
            .sql("insert into schedule_block (child_id, weekdays, start_min, minutes, activity) values (?, ?, ?, 60, ?) returning id")
            .param(childId)
            .param(1 shl (now.dayOfWeek.value - 1))
            .param(t / 30 * 30)
            .param(activity)
            .query(Long::class.java)
            .single()
    }

    @Test
    fun `일과표에 나이에 맞는 블록만 넣고, 겹치면 거절하고, 지울 수 있다`() {
        val (mom, dad, id) = couple()
        val start = get(mom, "/children/$id/schedule").body()
        assertEquals(0, start["blocks"].size())
        assertEquals(98, start["freeHours"].asInt())
        val added = post(mom, "/children/$id/schedule", """{"weekdays":21,"start":1020,"minutes":90,"activity":"english"}""").body()
        assertEquals(1, added["blocks"].size())
        assertEquals(98 - 3 * 90 / 60 - 1, added["freeHours"].asInt()) // 4.5시간 → 93
        post(dad, "/children/$id/schedule", """{"weekdays":1,"start":1050,"minutes":60,"activity":"art"}""").andExpect { status { isConflict() } }
        post(dad, "/children/$id/schedule", """{"weekdays":2,"start":1050,"minutes":60,"activity":"art"}""").andExpect { status { isOk() } }
        post(mom, "/children/$id/schedule", """{"weekdays":1,"start":1015,"minutes":60,"activity":"art"}""").andExpect { status { isBadRequest() } } // 30분 단위
        post(mom, "/children/$id/schedule", """{"weekdays":1,"start":300,"minutes":60,"activity":"art"}""").andExpect { status { isBadRequest() } } // 6시 전
        post(mom, "/children/$id/schedule", """{"weekdays":1,"start":600,"minutes":45,"activity":"art"}""").andExpect { status { isBadRequest() } }
        post(mom, "/children/$id/schedule", """{"weekdays":1,"start":600,"minutes":60,"activity":"nope"}""").andExpect { status { isBadRequest() } }

        val blockId = added["blocks"][0]["id"].asLong()
        val left = mvc.delete("/children/$id/schedule/$blockId") { header("Authorization", "Bearer $dad") }.body()
        assertEquals(1, left["blocks"].size())
        val stranger = token("x")
        get(stranger, "/children/$id/schedule").andExpect { status { isNotFound() } }
    }

    @Test
    fun `시간이 되면 보내고, 먼저 정한 쪽만 적용된다`() {
        val (mom, dad, id) = couple()
        assertTrue(get(mom, "/children/$id/schedule/now").andReturn().response.contentAsString.isBlank()) // 일정 없음
        val blockId = blockNow(id)
        val now = get(dad, "/children/$id/schedule/now").body()
        assertEquals(blockId, now["block"]["id"].asLong())
        assertTrue(now["run"].isNull)

        val sent = post(mom, "/children/$id/schedule/$blockId/send").body()
        assertTrue(sent["run"]["mine"].asBoolean())
        assertTrue(sent["run"]["line"].asString().isNotBlank())
        val late = post(dad, "/children/$id/schedule/$blockId/send", """{"rest":true}""")
        late.andExpect { status { isConflict() } }
        assertTrue("이미 엄마가 정했어요" in late.andReturn().response.errorMessage!!)
        val seen = get(dad, "/children/$id/schedule/now").body()["run"]
        assertEquals("엄마", seen["by"].asString())
        assertFalse(seen["mine"].asBoolean())
    }

    @Test
    fun `거부하면 대응을 고르고, 대응은 지표에 쌓이며 한 번만 된다`() {
        val (mom, dad, id) = couple()
        val blockId = blockNow(id)
        // 거부하도록 상태를 맞춘다: 스트레스 최고, 신뢰 최저 → 거부 확률 0.9. 그래도 안 나오면 다른 결과로 남는다
        val (date, stats) = repo.latestState(id)!!
        repo.saveState(id, date, stats.plus(mapOf(Stat.STRESS to 100.0, Stat.TRUST to -100.0)), false)
        val sent = post(mom, "/children/$id/schedule/$blockId/send").body()["run"]
        if (sent["first"].asString() != "REFUSED") {
            post(mom, "/children/$id/schedule/$blockId/reply", """{"reply":"ASK"}""").andExpect { status { isConflict() } } // 거부가 아니면 대응도 없다
            return
        }
        assertTrue(sent["needsReply"].asBoolean())
        val trust = repo.latestState(id)!!.second[Stat.TRUST]
        val replied = post(dad, "/children/$id/schedule/$blockId/reply", """{"reply":"ASK"}""").body()["run"]
        assertEquals("LATE", replied["outcome"].asString())
        assertFalse(replied["needsReply"].asBoolean())
        assertTrue("사실" in replied["line"].asString())
        assertNotEquals(trust, repo.latestState(id)!!.second[Stat.TRUST])
        post(mom, "/children/$id/schedule/$blockId/reply", """{"reply":"FORCE"}""").andExpect { status { isConflict() } }
        assertTrue(get(mom, "/children/$id/schedule/now").body()["notice"].isNull) // 이유를 물었으면 안내 없음
        assertTrue("가기 싫다고 한 날 1번" in get(mom, "/children/$id/report").body()["schedule"].asString())
    }

    @Test
    fun `쉬게 하면 기록되고, 지금 일정이 아닌 블록은 보낼 수 없다`() {
        val (mom, _, id) = couple()
        val blockId = blockNow(id, "playground")
        assertEquals("SKIPPED", post(mom, "/children/$id/schedule/$blockId/send", """{"rest":true}""").body()["run"]["outcome"].asString())
        val other =
            jdbc
                .sql("insert into schedule_block (child_id, weekdays, start_min, minutes, activity) values (?, 127, 0, 30, 'reading') returning id")
                .param(id)
                .query(Long::class.java)
                .single()
        if (LocalDateTime.now(clock).hour > 0) {
            post(mom, "/children/$id/schedule/$other/send").andExpect { status { isConflict() } }
        }
        assertTrue("쉬게 해 준 날 1번" in get(mom, "/children/$id/report").body()["schedule"].asString())
    }

    @Test
    fun `나이가 지나면 예전 일정은 쉰다 - 놀이터는 12살까지`() {
        val (mom, _, id) = couple()
        blockNow(id, "playground")
        assertTrue(!get(mom, "/children/$id/schedule/now").andReturn().response.contentAsString.isBlank())
        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(13) - AgeClock.firstDayOfAge(8)).param(id).update()
        assertTrue(get(mom, "/children/$id/schedule/now").andReturn().response.contentAsString.isBlank())
    }

    @Test
    fun `화내며 강요하면 아동학대 예방 안내가 보인다`() {
        val (mom, _, id) = couple()
        val blockId = blockNow(id)
        val (date, stats) = repo.latestState(id)!!
        repo.saveState(id, date, stats.plus(mapOf(Stat.STRESS to 100.0, Stat.TRUST to -100.0)), false)
        if (post(mom, "/children/$id/schedule/$blockId/send").body()["run"]["first"].asString() != "REFUSED") return
        val after = post(mom, "/children/$id/schedule/$blockId/reply", """{"reply":"FORCE"}""").body()
        assertTrue("1577-1391" in after["notice"].asString())
    }

    @Test
    fun `결산에 자유 시간과 지난주 비교가 나오고, 지운 일정도 지난주 계산에는 남는다`() {
        val (mom, _, id) = couple()
        val first = post(mom, "/children/$id/schedule", """{"weekdays":21,"start":1020,"minutes":90,"activity":"english"}""").body()["blocks"][0]["id"].asLong()
        assertTrue(get(mom, "/children/$id/report").body()["schedule"].asString().startsWith("자유 시간 일주일 93시간."))
        // 지난주부터 있던 일정으로 돌리고, 이번 주에 하나 더 넣었다가 처음 것을 지운다
        jdbc.sql("update schedule_block set created_at = now() - interval '14 days' where id = ?").param(first).update()
        post(mom, "/children/$id/schedule", """{"weekdays":127,"start":600,"minutes":60,"activity":"art"}""")
        mvc.delete("/children/$id/schedule/$first") { header("Authorization", "Bearer $mom") }
        assertEquals(1, get(mom, "/children/$id/schedule").body()["blocks"].size())
        assertTrue("자유 시간 일주일 91시간, 지난주보다 2시간 줄었어요" in get(mom, "/children/$id/report").body()["schedule"].asString())
    }
}
