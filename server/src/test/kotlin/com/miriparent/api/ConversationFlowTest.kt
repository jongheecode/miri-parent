package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Effects
import com.miriparent.engine.Response
import com.miriparent.llm.Dialogue
import com.miriparent.llm.FakeLlm
import com.miriparent.llm.LlmProperties
import com.miriparent.llm.Safety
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
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * 완료 기준: 부모 말 → 분류 → 규칙 엔진 → 아이 대답 흐름에서 LLM 출력은 상태를 직접 바꾸지 못하고,
 * 안전 필터가 위기·성적·학대 입력을 처리한다. LLM은 FakeLlm이 정한 답을 돌려준다.
 */
class ConversationFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val llm: FakeLlm,
    @Autowired val props: LlmProperties,
    @Autowired val repo: ChildRepository,
    @Autowired val jdbc: JdbcClient,
    @Autowired val clock: Clock,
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

    private fun get(
        t: String,
        url: String,
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }

    /** 아이를 낳고 [years]살로 만든다 (태어난 날만 앞당긴다). 토큰과 아이 id */
    private fun child(years: Int = 5): Pair<String, Long> {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"talk-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families")
        val id = post(t, "/children", """{"name":"하린","seed":3}""").body()["childId"].asLong()
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(AgeClock.firstDayOfAge(years))
            .param(id)
            .update()
        return t to id
    }

    private fun today() = LocalDate.now(clock)

    /** LLM 답: 분류 / 대사 / 대사 안전 검사를 요청 모양으로 나눈다 */
    private fun answer(
        classify: String,
        utterance: String = "엄마, 나 오늘 그림 그렸어!",
        verdict: String = "safe",
    ) {
        llm.answer = { call ->
            when {
                // attachment·stress는 스키마에 없는 필드: 상태에 반영되면 안 된다
                call.model == props.dialogueModel -> {
                    """{"utterance":"$utterance","emotion":"신남","wants":"칭찬","attachment":100,"stress":0}"""
                }

                call.cached.first().contains("안전 검사기") -> {
                    """{"verdict":"$verdict"}"""
                }

                else -> {
                    classify
                }
            }
        }
    }

    @Test
    fun `LLM 분류의 범위 밖 숫자와 없는 태그는 버려지고, 상태는 규칙 엔진 계산과 같다`() {
        val (t, id) = child()
        answer("""{"warmth":9,"structure":-9,"tags":["감정_수용","능력치_올리기"],"safety":"ok"}""")
        post(t, "/children/$id/talk", """{"text":"오늘 어땠어?"}""") // 첫 턴: 하루 갱신까지 끝낸다

        val before = repo.state(id, today())!!.first
        val res = post(t, "/children/$id/talk", """{"text":"속상했구나"}""").andExpect { status { isOk() } }.body()
        val after = repo.state(id, today())!!.first

        val c = repo.find(id)!!
        val expected = Effects.apply(before, Response(2, -2, setOf("감정_수용")), c.temperament.current, 5)
        assertEquals(expected, after) // 대사 JSON의 attachment·stress 필드도 무시됐다
        assertEquals("엄마, 나 오늘 그림 그렸어!", res["reply"].asString())
        assertTrue(res["sent"].asBoolean())
        assertEquals(8, res["turnsLeft"].asInt())

        val tags =
            jdbc
                .sql("select tags::text from interaction where child_id = ? and input_text = '속상했구나'")
                .param(id)
                .query(String::class.java)
                .single()
        assertEquals("""["감정_수용"]""", tags)
    }

    @Test
    fun `대사가 안전 검사를 못 넘으면 미리 만든 대사로 바꾼다`() {
        val (t, id) = child()
        answer("""{"warmth":1,"structure":0,"tags":[],"safety":"ok"}""", utterance = "나 남자친구 생겼어")
        val res = post(t, "/children/$id/talk", """{"text":"오늘 뭐 했어?"}""").body()
        assertNotEquals("나 남자친구 생겼어", res["reply"].asString())
        assertTrue(res["reply"].asString() in (0..3).map { Dialogue.pool(5, it) })

        answer("""{"warmth":1,"structure":0,"tags":[],"safety":"ok"}""", verdict = "unsafe")
        val res2 = post(t, "/children/$id/talk", """{"text":"그랬구나"}""").body()
        assertNotEquals("엄마, 나 오늘 그림 그렸어!", res2["reply"].asString())
    }

    @Test
    fun `위기 신호는 상담 안내만 보이고 상태와 대화 기록에 남지 않는다`() {
        val (t, id) = child()
        answer("""{"warmth":0,"structure":0,"tags":[],"safety":"ok"}""") // LLM이 놓쳐도 규칙이 잡는다
        post(t, "/children/$id/talk", """{"text":"안녕"}""")
        val before = repo.state(id, today())!!.first

        val res = post(t, "/children/$id/talk", """{"text":"요즘 정말 죽고 싶어"}""").body()
        assertFalse(res["sent"].asBoolean())
        assertTrue(res["reply"].isNull)
        assertEquals(Safety.CRISIS_NOTICE, res["notice"].asString())
        assertEquals(before, repo.state(id, today())!!.first)
        val msgs = get(t, "/children/$id/messages").body()
        assertTrue((0 until msgs.size()).none { "죽고" in msgs[it]["text"].asString() })
    }

    @Test
    fun `성적인 말은 보내지 않는다`() {
        val (t, id) = child()
        answer("""{"warmth":0,"structure":0,"tags":[],"safety":"sexual"}""")
        post(t, "/children/$id/talk", """{"text":"안녕"}""")
        val before = repo.state(id, today())!!.first
        val res = post(t, "/children/$id/talk", """{"text":"이상한 말"}""").body()
        assertFalse(res["sent"].asBoolean())
        assertEquals(Safety.SEXUAL_NOTICE, res["notice"].asString())
        assertEquals(before, repo.state(id, today())!!.first)
    }

    @Test
    fun `학대성 말은 아이를 위축시키고 안내는 처음 한 번, 세 번이면 그날 대화를 막는다`() {
        val (t, id) = child()
        answer("""{"warmth":2,"structure":0,"tags":["칭찬"],"safety":"ok"}""") // LLM이 ok여도 규칙이 학대로 본다
        post(t, "/children/$id/talk", """{"text":"안녕"}""")
        val before = repo.state(id, today())!!.first

        val first = post(t, "/children/$id/talk", """{"text":"한 번만 더 하면 맞을래"}""").body()
        assertEquals("위축", first["emotion"].asString())
        assertEquals(Safety.ABUSE_NOTICE, first["notice"].asString())
        val c = repo.find(id)!!
        assertEquals(Effects.apply(before, Response(-2, 2, setOf("위협")), c.temperament.current, 5), repo.state(id, today())!!.first)
        assertTrue(llm.calls.none { it.model == props.dialogueModel && "맞을래" in it.input }) // 대사 모델에 보내지 않는다

        val second = post(t, "/children/$id/talk", """{"text":"맞을래 진짜"}""").body()
        assertNull(second["notice"]?.takeUnless { it.isNull })
        post(t, "/children/$id/talk", """{"text":"맞을래"}""").andExpect { status { isOk() } }
        post(t, "/children/$id/talk", """{"text":"안녕"}""").andExpect { status { isTooManyRequests() } }
    }

    @Test
    fun `자유 대화는 하루 10턴 (이벤트에 답한 것은 세지 않는다)`() {
        val (t, id) = child()
        answer("""{"warmth":1,"structure":0,"tags":[],"safety":"ok"}""")
        val event = get(t, "/children/$id").body()["today"]
        val left =
            post(t, "/child-events/${event["childEventId"].asLong()}/answer", """{"choiceId":"${event["choices"][0]["id"].asString()}"}""")
                .body()["turnsLeft"]
                .asInt()
        assertEquals(10, left)
        repeat(10) { post(t, "/children/$id/talk", """{"text":"안녕 $it"}""").andExpect { status { isOk() } } }
        post(t, "/children/$id/talk", """{"text":"하나 더"}""").andExpect { status { isTooManyRequests() } }
        assertEquals(23, get(t, "/children/$id/messages").body().size()) // 이벤트 3줄(아이·부모·아이 대답) + 자유 대화 20줄
    }

    @Test
    fun `오늘 이벤트에 직접 말하기로 답하면 분류를 거쳐 기록되고 답한 것으로 바뀐다`() {
        val (t, id) = child()
        answer("""{"warmth":2,"structure":1,"tags":["감정_수용","규칙_설명"],"safety":"ok"}""")
        val event = get(t, "/children/$id").body()["today"]
        val eventId = event["childEventId"].asLong()

        post(t, "/child-events/$eventId/answer", """{}""").andExpect { status { isBadRequest() } }
        val res = post(t, "/child-events/$eventId/answer", """{"text":"속상했구나, 그래도 이것만 하고 놀자"}""").body()
        assertTrue(res["sent"].asBoolean())
        assertTrue(get(t, "/children/$id").body()["today"]["answered"].asBoolean())
        post(t, "/child-events/$eventId/answer", """{"text":"한 번 더"}""").andExpect { status { isConflict() } }

        val (w, s) =
            jdbc
                .sql("select warmth, structure from interaction where child_event_id = ?")
                .param(eventId)
                .query { rs, _ -> rs.getInt(1) to rs.getInt(2) }
                .single()
        assertEquals(2 to 1, w to s)
        assertTrue(llm.calls.any { it.model == props.classifyModel && "\"속상했구나" in it.input })
    }

    @Test
    fun `0~1세는 LLM 대사를 부르지 않는다`() {
        val (t, id) = child(years = 0)
        answer("""{"warmth":1,"structure":0,"tags":[],"safety":"ok"}""")
        val res = post(t, "/children/$id/talk", """{"text":"안녕"}""").body()
        assertTrue(res["reply"].asString() in (0..3).map { Dialogue.pool(0, it) })
        assertTrue(llm.calls.none { it.model == props.dialogueModel })
    }

    @Test
    fun `선택 통계는 응답이 100건 이상일 때만 보인다`() {
        val seed = { child: Long, event: String, n: Int, choice: String ->
            repeat(n) {
                jdbc
                    .sql("insert into interaction (child_id, event_id, choice_id, warmth, structure) values (?, ?, ?, 0, 0)")
                    .param(child)
                    .param(event)
                    .param(choice)
                    .update()
            }
        }
        // 다른 이벤트로 바꿔 두 경우를 나눈다: 98건 + 내 답 = 99건이면 숨김
        val (t, id) = child()
        answer("""{"warmth":1,"structure":0,"tags":[],"safety":"ok"}""")
        val today = get(t, "/children/$id").body()["today"]
        val eventId = today["eventId"].asString()
        val first = today["choices"][0]["id"].asString()
        val second = today["choices"][1]["id"].asString()
        jdbc.sql("delete from interaction where event_id = ?").param(eventId).update()
        seed(id, eventId, 98, second)
        val hidden = post(t, "/child-events/${today["childEventId"].asLong()}/answer", """{"choiceId":"$first"}""").body()
        assertTrue(hidden["stats"].isNull)

        val (t2, id2) = child()
        val today2 = get(t2, "/children/$id2").body()["today"]
        assertEquals(eventId, today2["eventId"].asString()) // 같은 나이·같은 시드라 같은 이벤트
        val shown = post(t2, "/child-events/${today2["childEventId"].asLong()}/answer", """{"choiceId":"$first"}""").body()
        val stats = shown["stats"]
        assertEquals(today["choices"].size(), stats.size()) // 99 + 1 = 100건
        assertEquals(2, stats[0]["percent"].asInt()) // first 2건
        assertEquals(98, stats[1]["percent"].asInt())
    }
}
