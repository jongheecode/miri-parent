package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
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
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** 18세 엔딩과 평행세계 리플레이 */
class EndingTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val repo: ChildRepository,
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
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }

    /** 열여덟 살이 되게 한다: 1부 완결(회고)이 열리고, 아이는 계속 자란다 (30살에 끝) */
    private fun growUp(
        t: String,
        id: Long,
    ) {
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(AgeClock.firstDayOfAge(18))
            .param(id)
            .update()
        post(t, "/dev/children/$id/next-day").andExpect { status { isOk() } }
        assertEquals("growing", repo.find(id)!!.status)
    }

    @Test
    fun `18살이 되면 엔딩이 열리고, 실제 기록으로만 회고하고, 같은 아이를 다시 키워 비교한다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"ending-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 4 }}}""")
        post(t, "/families", """{"role":"dad"}""")
        val first = post(t, "/children", """{"name":"하린","seed":11}""").body()["childId"].asLong()
        get(t, "/children/$first/ending").andExpect { status { isConflict() } } // 아직 0살
        val today = get(t, "/children/$first").body()["today"]
        post(t, "/child-events/${today["childEventId"].asLong()}/answer", """{"choiceId":"smile_back"}""")

        growUp(t, first)
        val ending = get(t, "/children/$first/ending").andExpect { status { isOk() } }.body()
        assertEquals(2, ending["profile"].size())
        assertEquals(5, ending["interview"].size())
        assertTrue(ending["interview"][0]["answer"].asString().contains("헤에")) // 기억 카드를 인용한다 (LLM 없이)
        assertTrue(ending["notice"].asString().contains("예측하지 않아요"))
        assertTrue(ending["previous"].isNull)
        assertEquals(1, ending["answers"].asInt())
        // 한 번 만들면 저장된 것을 돌려준다
        assertEquals(ending.toString(), get(t, "/children/$first/ending").body().toString())

        // 평행세계: 같은 시드, 같은 기질로 다시 태어난다
        val again = post(t, "/children/$first/replay").andExpect { status { isOk() } }.body()["childId"].asLong()
        assertNotEquals(first, again)
        assertEquals(again, get(t, "/me").body()["childId"].asLong())
        assertEquals(repo.find(first)!!.temperament.born, repo.find(again)!!.temperament.born)
        post(t, "/children/$again/replay").andExpect { status { isConflict() } } // 아직 자라는 중
        post(t, "/children/$first/replay").andExpect { status { isConflict() } } // 이미 다시 키우는 중 (두 번 눌러도 한 아이)
        // 엔딩은 아이 하나에 한 장: 같은 아이로 또 넣어도 무시된다
        val dup =
            jdbc
                .sql("insert into report (family_id, period, kind, payload) values (1, ?, 'ending', '{}') on conflict do nothing")
                .param(first.toString())
                .update()
        assertEquals(0, dup)

        growUp(t, again)
        val second = get(t, "/children/$again/ending").body()
        assertEquals(first, second["previous"]["childId"].asLong())
        assertEquals(5, second["previous"]["interview"].size()) // 두 아이의 회고를 나란히
        assertEquals(6, second["previous"]["stats"].size())
    }

    @Test
    fun `부모가 쓴 심한 말은 편지에 인용되지 않는다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"ending-safe-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        val id = post(t, "/children", """{"name":"서아","seed":3}""").body()["childId"].asLong()
        val today = get(t, "/children/$id").body()["today"]
        post(t, "/child-events/${today["childEventId"].asLong()}/answer", """{"text":"한 번만 더 울면 맞을래"}""")
        growUp(t, id)
        val letter = get(t, "/children/$id/ending").body()["interview"].toString()
        kotlin.test.assertFalse(letter.contains("맞을래"))
    }

    @Test
    fun `서른 살까지 결혼하지 않고 자라면 독립한 어른의 편지가 붙는다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"e30-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 4 }}}""")
        post(t, "/families", """{"role":"dad"}""")
        val id = post(t, "/children", """{"name":"하린","seed":31}""").body()["childId"].asLong()
        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(30)).param(id).update()
        post(t, "/dev/children/$id/next-day").andExpect { status { isOk() } }
        assertEquals("ended", repo.find(id)!!.status)
        val e = get(t, "/children/$id/ending").andExpect { status { isOk() } }.body()
        assertTrue("서른 살" in e["closing"].asString())
        val letter = e["letter30"]
        assertEquals("엄마 아빠에게. 저 서른이 됐어요.", letter[0].asString())
        assertEquals("이제는 제 힘으로 살아 볼게요. 키워 줘서 고마워요.", letter[letter.size() - 1].asString())
    }
}
