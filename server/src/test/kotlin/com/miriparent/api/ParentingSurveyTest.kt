package com.miriparent.api

import com.miriparent.IntegrationTest
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** 양육관 설문 12문항: 문항 구성, 채점, '처음 생각한 나' 좌표 */
class ParentingSurveyTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    @Test
    fun `12문항, 문항마다 네 유형의 답이 있다`() {
        assertEquals(12, ParentingSurvey.items.size)
        ParentingSurvey.items.forEach { item ->
            val o = item.options
            assertEquals(4, o.size, item.situation)
            assertTrue(o.all { it.warmth in -2..2 && it.structure in -2..2 }, item.situation)
            assertTrue(o.any { it.warmth >= 1 && it.structure >= 1 }, "${item.situation}: 권위 있는")
            assertTrue(o.any { it.warmth <= 0 && it.structure >= 1 }, "${item.situation}: 권위주의")
            assertTrue(o.any { it.structure <= -1 }, "${item.situation}: 허용·방임")
        }
    }

    @Test
    fun `따뜻하고 분명한 답만 고르면 권위 있는 쪽 좌표가 나온다`() {
        val best = ParentingSurvey.items.map { i -> i.options.indexOfFirst { it.warmth >= 1 && it.structure >= 1 } }
        val (w, s) = ParentingSurvey.score(best)
        assertTrue(w >= 1.4 && s >= 1.0, "$w, $s")
        assertFailsWith<ResponseStatusException> { ParentingSurvey.score(List(11) { 0 }) }
        assertFailsWith<ResponseStatusException> { ParentingSurvey.score(List(12) { 4 }) }
    }

    @Test
    fun `설문에 답하면 결산 지도에 처음 생각한 나가 나온다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"parenting-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        val items = mvc.get("/survey/parenting") { header("Authorization", "Bearer $t") }.body()
        assertEquals(12, items.size())
        assertFalse(items[0].has("warmth") || items[0]["options"][0].isObject) // 점수는 보내지 않는다

        val post = { url: String, body: String ->
            mvc.post(url) {
                header("Authorization", "Bearer $t")
                contentType = MediaType.APPLICATION_JSON
                content = body
            }
        }
        post("/me/survey", """{"answers":${List(20) { 3 }},"parenting":${List(12) { 0 }}}""").andExpect { status { isOk() } }
        post("/families", """{"role":"mom"}""")
        val id = post("/children", """{"name":"하린","seed":1}""").body()["childId"].asLong()
        val start = mvc.get("/children/$id/report") { header("Authorization", "Bearer $t") }.body()["startCoord"]
        val (w, s) = ParentingSurvey.score(List(12) { 0 })
        // DB에 소수 둘째 자리까지 저장하므로 ±1
        assertTrue(kotlin.math.abs((w + 2) * 25 - start["warmth"].asInt()) <= 1)
        assertTrue(kotlin.math.abs((s + 2) * 25 - start["rules"].asInt()) <= 1)
    }
}
