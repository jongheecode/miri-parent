package com.miriparent.api

import com.miriparent.IntegrationTest
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/** 완료 기준: 실제 계정으로 아이를 낳고 하루 루프를 돈다 (앱이 부르는 순서 그대로) */
class ApiFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun token(name: String) =
        mvc
            .post("/auth/dev") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"token":"$name-${System.nanoTime()}"}"""
            }.body()["accessToken"]
            .asString()

    private fun get(
        t: String,
        url: String,
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }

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
    fun `로그인 - 설문 - 가족 - 탄생 - 오늘 이벤트 답하기 - 다음 날`() {
        val t = token("mom")
        assertFalse(get(t, "/me").body()["hasTraits"].asBoolean())

        post(t, "/me/survey", """{"answers":[3,3,3]}""").andExpect { status { isBadRequest() } }
        val scores = post(t, "/me/survey", """{"answers":${List(20) { 4 }}}""").andExpect { status { isOk() } }.body()
        assertEquals(5, scores.size())
        post(t, "/children", """{"name":"하린","seed":7}""").andExpect { status { isConflict() } } // 가족 먼저

        post(t, "/families").andExpect { status { isOk() } }
        val preview = get(t, "/families/me/birth-preview?seed=7").body()
        val childId = post(t, "/children", """{"name":"하린","seed":7}""").body()["childId"].asLong()
        val me = get(t, "/me").body()
        assertTrue(me["hasTraits"].asBoolean())
        assertEquals(childId, me["childId"].asLong())

        // 미리보기와 같은 아이가 태어난다
        val child = get(t, "/children/$childId").andExpect { status { isOk() } }.body()
        assertEquals(preview["temperament"]["activity"].asInt(), child["temperament"]["ACTIVITY"].asInt())
        assertEquals(0, child["ageYears"].asInt())
        assertEquals(3, child["mood"].size())
        val today = assertNotNull(child["today"])
        assertFalse(today["answered"].asBoolean())

        // 답하면 보이는 지표 변화만 돌려준다 (스트레스·신뢰는 숨은 지표)
        val choice = today["choices"][0]["id"].asString()
        val answer = post(t, "/child-events/${today["childEventId"].asLong()}/answer", """{"choiceId":"$choice"}""").body()
        val changes = answer["changes"]
        val stats = (0 until changes.size()).map { changes[it]["stat"].asString() }
        assertTrue(stats.isNotEmpty() && stats.none { it == "스트레스" || it == "신뢰" })
        assertTrue(get(t, "/children/$childId").body()["today"]["answered"].asBoolean())

        // 다음 날로: 새 이벤트가 오고 하루 더 자랐다
        post(t, "/dev/children/$childId/next-day").andExpect { status { isOk() } }
        val next = get(t, "/children/$childId").body()
        assertEquals(1, next["daysOld"].asInt())
        assertFalse(next["today"]["answered"].asBoolean())
        assertEquals(1, next["daysAway"].asInt()) // 어제 답했다
        assertTrue(next["todayDiff"].isArray)

        // 하루를 그냥 넘기면 '어제를 놓쳤다' (아이가 "어제 바빴어?" 하고 묻는다)
        post(t, "/dev/children/$childId/next-day").andExpect { status { isOk() } }
        assertEquals(2, get(t, "/children/$childId").body()["daysAway"].asInt())

        // 시험용 '한 살 올리기': 다음 생일로 건너뛰고, 그 사이를 놓친 날로 치지 않는다
        repeat(3) { post(t, "/dev/children/$childId/next-day") } // 며칠 답하지 않아도
        post(t, "/dev/children/$childId/grow").andExpect { status { isOk() } }
        val grown = get(t, "/children/$childId").body()
        assertEquals(1, grown["ageYears"].asInt())
        assertFalse(grown["grandparentCare"].asBoolean())

        // 남의 아이는 움직일 수 없다
        val other = token("stranger")
        post(other, "/dev/children/$childId/grow").andExpect { status { isNotFound() } }
        post(other, "/dev/children/$childId/next-day").andExpect { status { isNotFound() } }
    }

    @Test
    fun `남의 아이는 볼 수도 답할 수도 없다`() {
        val owner = token("owner")
        post(owner, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(owner, "/families")
        val childId = post(owner, "/children", """{"name":"서아","seed":1}""").body()["childId"].asLong()
        val eventId = get(owner, "/children/$childId").body()["today"]["childEventId"].asLong()

        val other = token("other")
        get(other, "/children/$childId").andExpect { status { isNotFound() } }
        post(other, "/child-events/$eventId/answer", """{"choiceId":"hold"}""").andExpect { status { isNotFound() } }
    }

    @Test
    fun `푸시 토큰은 Expo 형식만 받는다`() {
        val t = token("device")
        post(t, "/devices", """{"token":"ExponentPushToken[abc]"}""").andExpect { status { isOk() } }
        post(t, "/devices", """{"token":"random"}""").andExpect { status { isBadRequest() } }
    }
}
