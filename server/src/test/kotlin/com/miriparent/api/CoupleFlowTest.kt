package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildService
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Couple
import com.miriparent.engine.Effects
import com.miriparent.engine.Response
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
import java.time.Clock
import java.time.LocalDate
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** 완료 기준: 초대 코드로 커플이 연결되고, 같은 이벤트에 따로 답하고, 의견이 갈리면 아이가 혼란스러워하고, 주간 리포트에 남는다 */
class CoupleFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val llm: FakeLlm,
    @Autowired val repo: ChildRepository,
    @Autowired val children: ChildService,
    @Autowired val jdbc: JdbcClient,
    @Autowired val clock: Clock,
) : IntegrationTest() {
    // 분류: "안아" → 따뜻하게, "울게 둬" → 차갑고 엄하게, 그 밖 → 조금 따뜻하게. 대사는 LLM 없이 미리 만든 대사
    private val warm = Response(2, 0, setOf("감정_수용"))
    private val strict = Response(-1, 2, setOf("단호함"))

    @AfterEach
    fun reset() = llm.reset()

    private fun fakeClassifier() {
        llm.answer = { call ->
            when {
                call.model.contains("sonnet") -> null
                "안아" in call.input -> """{"warmth":2,"structure":0,"tags":["감정_수용"],"safety":"ok"}"""
                "울게 둬" in call.input -> """{"warmth":-1,"structure":2,"tags":["단호함"],"safety":"ok"}"""
                else -> """{"warmth":1,"structure":0,"tags":[],"safety":"ok"}"""
            }
        }
    }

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

    /** 엄마가 가족을 만들고 코드를 주면 아빠가 들어온다. 아이는 다섯 살로 맞춘다 */
    private fun couple(): Triple<String, String, Long> {
        val mom = token("mom")
        survey(mom)
        post(mom, "/families", """{"role":"mom"}""")
        val code = post(mom, "/families/me/invite").body()["code"].asString()
        val dad = token("dad")
        survey(dad)
        post(dad, "/families/join", """{"code":"${code.lowercase()}","role":"dad"}""").andExpect { status { isOk() } }
        val id = post(mom, "/children", """{"name":"하린","seed":5}""").body()["childId"].asLong()
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(AgeClock.firstDayOfAge(5))
            .param(id)
            .update()
        return Triple(mom, dad, id)
    }

    private fun today() = LocalDate.now(clock)

    @Test
    fun `초대 코드로 연결된다`() {
        val mom = token("mom")
        survey(mom)
        post(mom, "/families/me/invite").andExpect { status { isConflict() } } // 가족 먼저
        post(mom, "/families", """{"role":"grandma"}""").andExpect { status { isBadRequest() } }
        post(mom, "/families", """{"role":"mom"}""")
        val code = post(mom, "/families/me/invite").body()["code"].asString()
        assertEquals(6, code.length)
        assertEquals(code, post(mom, "/families/me/invite").body()["code"].asString()) // 다시 눌러도 같은 코드
        assertEquals(code, get(mom, "/me").body()["inviteCode"].asString())

        val dad = token("dad")
        post(dad, "/families/join", """{"code":"$code","role":"dad"}""").andExpect { status { isConflict() } } // 설문 먼저
        survey(dad)
        post(dad, "/families", """{"role":"dad"}""") // 혼자 시작했다가 들어와도 된다 (아이가 없으면)
        post(dad, "/families/join", """{"code":"NOPE00","role":"dad"}""").andExpect { status { isNotFound() } }
        post(dad, "/families/join", """{"code":"$code","role":"dad"}""").andExpect { status { isOk() } }

        val me = get(mom, "/me").body()
        assertEquals("mom", me["role"].asString())
        assertEquals("dad", me["partnerRole"].asString())
        assertTrue(me["inviteCode"].isNull) // 연결되면 코드는 지운다
        assertEquals(me["familyId"].asLong(), get(dad, "/me").body()["familyId"].asLong())

        val third = token("third")
        survey(third)
        post(third, "/families/join", """{"code":"$code","role":"mom"}""").andExpect { status { isNotFound() } }
    }

    @Test
    fun `먼저 답한 쪽은 기다리고, 둘 다 답하면 두 답을 합쳐 반영한다 - 의견이 갈리면 아이가 혼란스러워한다`() {
        val (mom, dad, id) = couple()
        fakeClassifier()
        val eventId = get(mom, "/children/$id").body()["today"]["childEventId"].asLong()
        val before = repo.state(id, today())!!.first

        val first = post(mom, "/child-events/$eventId/answer", """{"text":"이리 와, 안아 줄게"}""").andExpect { status { isOk() } }.body()
        assertEquals("아빠", first["waitingFor"].asString())
        assertTrue(first["changes"].isEmpty)
        assertEquals(before, repo.state(id, today())!!.first) // 아직 반영 전
        post(mom, "/child-events/$eventId/answer", """{"text":"한 번 더"}""").andExpect { status { isConflict() } }

        val momView = get(mom, "/children/$id").body()["today"]
        assertTrue(momView["answered"].asBoolean())
        assertEquals("아빠", momView["waitingFor"].asString())
        val dadView = get(dad, "/children/$id").body()["today"]
        assertFalse(dadView["answered"].asBoolean())
        assertEquals("엄마", dadView["partnerAnswered"].asString())

        val second = post(dad, "/child-events/$eventId/answer", """{"text":"그냥 울게 둬"}""").andExpect { status { isOk() } }.body()
        assertTrue(second["waitingFor"].isNull)
        assertEquals("엄마랑 아빠 말이 달라… 누구 말 들어?", second["reply"].asString())
        val c = repo.find(id)!!
        assertEquals(Couple.apply(before, warm, strict, c.temperament.current, 5), repo.state(id, today())!!.first)
        assertTrue(get(dad, "/children/$id").body()["today"]["answered"].asBoolean())

        // 주간 리포트: 두 사람의 좌표, 갈린 이벤트와 아이 반응, 육아 분담
        val report = get(mom, "/children/$id/report").andExpect { status { isOk() } }.body()
        val couple = report["couple"]
        assertEquals(0, couple["harmony"].asInt())
        assertEquals(1, couple["splits"].size())
        assertEquals("“엄마랑 아빠 말이 달라… 누구 말 들어?”", couple["splits"][0]["quote"].asString())
        assertEquals(2, couple["splits"][0]["answers"].size())
        assertEquals(listOf(1, 1), (0 until 2).map { couple["parents"][it]["answers"].asInt() })
        assertEquals("먼저 들어 주는 편", couple["parents"][0]["style"].asString())
        assertEquals("먼저 정해 주는 편", couple["parents"][1]["style"].asString())
        assertEquals(100, report["coord"]["warmth"].asInt()) // 엄마 W +2 → 100
        assertTrue(couple["question"].asString().isNotBlank())
    }

    @Test
    fun `한 명만 답하고 12시간이 지나면 그 답으로 진행한다`() {
        val (mom, _, id) = couple()
        fakeClassifier()
        val eventId = get(mom, "/children/$id").body()["today"]["childEventId"].asLong()
        val before = repo.state(id, today())!!.first
        post(mom, "/child-events/$eventId/answer", """{"text":"안아 줄게"}""")

        assertEquals(0, children.settleWaiting(clock.instant().plusSeconds(3600))) // 1시간: 아직
        assertTrue(children.settleWaiting(clock.instant().plusSeconds(13 * 3600)) >= 1)
        val c = repo.find(id)!!
        assertEquals(Effects.apply(before, warm, c.temperament.current, 5), repo.state(id, today())!!.first)
        val status =
            jdbc
                .sql("select status from child_event where id = ?")
                .param(eventId)
                .query(String::class.java)
                .single()
        assertEquals("answered", status)
    }

    @Test
    fun `혼자 키우는 집의 주간 리포트에는 우리 두 사람 탭이 없고, 기질에 덜 맞았던 순간이 남는다`() {
        val t = token("solo")
        survey(t)
        post(t, "/families", """{"role":"dad"}""")
        val id = post(t, "/children", """{"name":"서아","seed":2}""").body()["childId"].asLong()
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(AgeClock.firstDayOfAge(5))
            .param(id)
            .update()
        // 태어난 날의 상태 기록도 같이 옮긴다 (지난 결산은 첫 기록부터 볼 수 있다)
        jdbc
            .sql("update child_state set date = date - ? where child_id = ?")
            .param(AgeClock.firstDayOfAge(5))
            .param(id)
            .update()
        fakeClassifier()
        val empty = get(t, "/children/$id/report").body()
        assertEquals("쉬어 간 주", empty["title"].asString())

        val eventId = get(t, "/children/$id").body()["today"]["childEventId"].asLong()
        val res = post(t, "/child-events/$eventId/answer", """{"text":"그냥 울게 둬"}""").body()
        assertTrue(res["waitingFor"].isNull) // 혼자면 바로 반영
        val report = get(t, "/children/$id/report").body()
        assertTrue(report["couple"].isNull)
        assertNotEquals("쉬어 간 주", report["title"].asString())
        assertEquals(7, report["stamps"].size())
        assertTrue((0 until 7).any { report["stamps"][it].asString() == "miss" })
        assertEquals(1, report["missed"].size())
        assertTrue(report["missed"][0]["text"].asString().contains("서아"))
        assertTrue(report["tip"]["title"].asString().isNotBlank())
        assertTrue(report["hasEarlier"].asBoolean())

        // 지난주 결산: 그 주에는 답이 없었다. 태어나기 전 주는 없다
        val last = get(t, "/children/$id/report?weeksAgo=1").body()
        assertEquals("쉬어 간 주", last["title"].asString())
        mvc.get("/children/$id/report?weeksAgo=400") { header("Authorization", "Bearer $t") }.andExpect { status { isNotFound() } }
        mvc.get("/children/$id/report?weeksAgo=2000000000") { header("Authorization", "Bearer $t") }.andExpect { status { isBadRequest() } }
    }
}
