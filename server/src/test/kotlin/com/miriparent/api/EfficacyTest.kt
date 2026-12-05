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
import kotlin.test.assertTrue

/** 사전·사후 마음 점검: pre는 설문과 함께 처음 한 번, post는 엔딩에서 */
class EfficacyTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun post(
        t: String,
        url: String,
        body: String,
    ) = mvc.post(url) {
        header("Authorization", "Bearer $t")
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    @Test
    fun `처음 답은 덮어쓰지 않고, 엔딩 답과 나란히 돌려준다`() {
        val t =
            mvc
                .post("/auth/dev") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"token":"efficacy-${System.nanoTime()}"}"""
                }.body()["accessToken"]
                .asString()
        val mine = { mvc.get("/me/efficacy") { header("Authorization", "Bearer $t") }.body() }
        assertTrue(mine()["pre"].isNull)

        post(t, "/me/survey", """{"answers":${List(20) { 3 }},"efficacy":[2,3,2,4]}""").andExpect { status { isOk() } }
        post(t, "/me/survey", """{"answers":${List(20) { 3 }},"efficacy":[5,5,5,5]}""").andExpect { status { isOk() } }
        assertEquals("[2,3,2,4]", mine()["pre"].toString())
        post(t, "/me/survey", """{"answers":${List(20) { 3 }},"efficacy":[6,1,1,1]}""").andExpect { status { isBadRequest() } }

        post(t, "/me/efficacy", """{"answers":[1,2,3]}""").andExpect { status { isBadRequest() } }
        val both = post(t, "/me/efficacy", """{"answers":[3,4,3,4]}""").andExpect { status { isOk() } }.body()
        assertEquals("[2,3,2,4]", both["pre"].toString())
        assertEquals("[3,4,3,4]", both["post"].toString())

        val m = mvc.get("/admin/metrics") { header("X-Admin-Token", "test-admin-token") }.body()
        assertTrue(m["efficacyPairs"].asDouble() >= 1.0)
        assertTrue(m["efficacyPostAvg"].asDouble() > 0)
    }
}
