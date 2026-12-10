package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.engine.AgeClock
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
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** 완료 기준: 성인 아이 가족끼리 신청·수락하면 연애가 시작된다. 상대에게는 아바타·나이·성격 한 줄만, 차단하면 서로 안 보인다 */
class MatchFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val jdbc: JdbcClient,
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

    private fun family(
        name: String,
        age: Int,
    ): Pair<String, Long> {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"m-$name-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"dad"}""")
        val id = post(t, "/children", """{"name":"$name","seed":${name.hashCode()}}""").body()["childId"].asLong()
        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(age)).param(id).update()
        return t to id
    }

    @Test
    fun `서로 신청하고 수락하면 연애가 시작되고, 상대에게는 아바타와 성격 한 줄만 보인다`() {
        jdbc.sql("delete from match_listing").update()
        val (a, ca) = family("가온", 25)
        val (b, cb) = family("나래", 26)
        val (kid, _) = family("다솜", 15)
        post(kid, "/matchmaking/listing").andExpect { status { isConflict() } } // 미성년은 올릴 수 없다
        assertTrue(get(a, "/matchmaking")["candidates"].isEmpty) // 올리기 전에는 목록을 못 본다
        post(a, "/matchmaking/listing").andExpect { status { isOk() } }
        val seen = post(b, "/matchmaking/listing").body()["candidates"]
        assertEquals(1, seen.size())
        val card = seen[0]
        assertEquals(ca, card["childId"].asLong())
        assertEquals("가", card["initial"].asString())
        assertEquals(25, card["age"].asInt())
        assertFalse(card.has("name") || card.has("face") || card.has("familyId")) // 이름·얼굴·가족은 없다

        post(b, "/matchmaking/ask", """{"childId":$ca}""").andExpect { status { isOk() } }
        val incoming = get(a, "/matchmaking")["incoming"]
        assertEquals(cb, incoming[0]["from"]["childId"].asLong())
        post(a, "/matchmaking/requests/${incoming[0]["id"].asLong()}/accept").andExpect { status { isOk() } }
        assertEquals("DATING", get(a, "/romance")["stage"].asString())
        assertEquals("가온", get(b, "/romance")["partner"].asString())
        assertFalse(get(a, "/matchmaking")["eligible"].asBoolean()) // 만나는 사람이 생겼다
    }

    @Test
    fun `차단하면 서로 보이지 않는다`() {
        jdbc.sql("delete from match_listing").update()
        val (a, ca) = family("라온", 24)
        val (b, cb) = family("마루", 24)
        post(a, "/matchmaking/listing")
        post(b, "/matchmaking/listing")
        post(a, "/matchmaking/ask", """{"childId":$cb}""")
        post(b, "/matchmaking/block", """{"childId":$ca,"report":true}""").andExpect { status { isOk() } }
        assertTrue(get(a, "/matchmaking")["candidates"].isEmpty)
        assertTrue(get(b, "/matchmaking")["incoming"].isEmpty)
        assertEquals(1, jdbc.sql("select count(*) from match_block where reported").query(Int::class.java).single())
    }
}
