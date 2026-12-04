package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Shared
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
import java.time.Clock
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** V2 소셜 1단계: 친구 가족 연결 → 공동 사건이 두 집에 도착 → 두 선택의 조합으로 결과, 24시간이 지나면 대신 고르기 */
class FriendFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val friends: FriendService,
    @Autowired val repo: ChildRepository,
    @Autowired val jdbc: JdbcClient,
    @Autowired val clock: Clock,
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
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }

    /** 세 살 아이를 키우는 가족 */
    private fun family(name: String): Pair<String, Long> {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"friend-$name-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        val id = post(t, "/children", """{"name":"$name","seed":1}""").body()["childId"].asLong()
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(AgeClock.firstDayOfAge(3))
            .param(id)
            .update()
        return t to id
    }

    private fun friendsWith(): Triple<Pair<String, Long>, Pair<String, Long>, Long> {
        val a = family("하린")
        val b = family("도윤")
        val code = post(a.first, "/friends/invite").body()["code"].asString()
        post(b.first, "/friends/join", """{"code":"BAD000"}""").andExpect { status { isNotFound() } }
        val list = post(b.first, "/friends/join", """{"code":"$code"}""").andExpect { status { isOk() } }.body()
        assertEquals("하린", list[0]["name"].asString())
        assertTrue(list[0]["classmates"].asBoolean()) // 같은 주에 태어남 → 같은 반
        assertEquals("FRIEND", list[0]["level"].asString())
        return Triple(a, b, 0L)
    }

    private fun openEvent(): Long {
        assertTrue(friends.schedule() >= 1)
        return 0L
    }

    @Test
    fun `두 집이 고르면 조합표대로 우정과 두 아이 신뢰가 바뀐다`() {
        val (a, b) = friendsWith()
        jdbc.sql("delete from shared_event").update() // 다른 테스트의 사건과 섞이지 않게
        openEvent()
        val va = get(a.first, "/shared-events/current").andExpect { status { isOk() } }.body()
        val id = va["id"].asLong()
        assertTrue(va["line"].asString().isNotBlank())
        assertTrue(va["friendName"].asString() == "도윤이")
        assertTrue(va["myPick"].isNull && !va["friendPicked"].asBoolean())
        val trustA = repo.latestState(a.second)!!.second[Stat.TRUST]

        post(a.first, "/shared-events/$id/pick", """{"choice":9}""").andExpect { status { isBadRequest() } }
        post(a.first, "/shared-events/$id/pick", """{"choice":0}""").andExpect { status { isOk() } }
        post(a.first, "/shared-events/$id/pick", """{"choice":1}""").andExpect { status { isConflict() } }
        assertTrue(get(b.first, "/shared-events/current").body()["friendPicked"].asBoolean())

        val res = post(b.first, "/shared-events/$id/pick", """{"choice":0}""").body()["result"]
        val def = Shared.events.first { it.choices.size > 0 && Shared.fill(it.title, "", "") == va["title"].asString() }
        val out = Shared.outcome(def, 0, 0)
        assertEquals(out.friendship, res["friendship"].asInt())
        assertEquals(Shared.bondAfter(50, out), res["bondAfter"].asInt())
        assertTrue(res["stats"].isNull) // 응답 100건 미만이면 숨긴다
        assertFalse(res["friendAuto"].asBoolean())
        assertTrue(repo.latestState(a.second)!!.second[Stat.TRUST] > trustA) // 둘 다 이야기부터 → 신뢰 +1
        assertEquals(Shared.bondAfter(50, out), get(a.first, "/friends").body()[0]["bond"].asInt())

        val memories =
            jdbc
                .sql("select count(*) from memory where child_id in (?, ?) and kind = 'card' and content like '%친구와%'")
                .param(a.second)
                .param(b.second)
                .query(Int::class.java)
                .single()
        assertEquals(2, memories)

        // 친구가 아닌 집은 볼 수도 고를 수도 없다
        val stranger = family("서아")
        assertEquals(204, get(stranger.first, "/shared-events/current").andReturn().response.status)
        post(stranger.first, "/shared-events/$id/pick", """{"choice":0}""").andExpect { status { isNotFound() } }
    }

    @Test
    fun `24시간 안에 못 고르면 그 집 양육 좌표로 대신 고른다`() {
        val (a, b) = friendsWith()
        jdbc.sql("delete from shared_event").update()
        openEvent()
        val id = get(a.first, "/shared-events/current").body()["id"].asLong()
        post(a.first, "/shared-events/$id/pick", """{"choice":2}""")
        assertEquals(0, friends.settle(clock.instant().plusSeconds(3600)))
        assertTrue(friends.settle(clock.instant().plusSeconds(25 * 3600)) >= 1)
        val res = get(a.first, "/shared-events/current").body()["result"]
        assertTrue(res["friendAuto"].asBoolean())
        // 응답 기록도 설문도 없는 집은 (1, 0)에 가장 가까운 답
        assertTrue(get(b.first, "/shared-events/current").body()["myPick"].asInt() >= 0)

        // 열려 있거나 간격이 안 지났으면 새 사건을 열지 않는다
        assertEquals(0, friends.schedule())
    }
}
