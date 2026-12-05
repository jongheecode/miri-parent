package com.miriparent.auth

import com.miriparent.IntegrationTest
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.json.JsonMapper

class AuthTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
) : IntegrationTest() {
    private fun login(
        provider: String,
        token: String,
    ) = mvc.post("/auth/$provider") {
        contentType = MediaType.APPLICATION_JSON
        content = """{"token":"$token"}"""
    }

    @Test
    fun `로그인하면 우리 서버 토큰을 주고, 같은 사람은 같은 사용자다`() {
        val first = json.readTree(login("dev", "parent-a").andReturn().response.contentAsString)
        val again = json.readTree(login("dev", "parent-a").andReturn().response.contentAsString)
        kotlin.test.assertEquals(first["userId"].asLong(), again["userId"].asLong())

        mvc.get("/me") { header("Authorization", "Bearer ${first["accessToken"].asString()}") }.andExpect {
            status { isOk() }
            jsonPath("$.userId") { value(first["userId"].asLong()) }
        }
    }

    @Test
    fun `토큰 없이는 막히고, 가짜 토큰도 막힌다`() {
        mvc.get("/me").andExpect { status { isUnauthorized() } }
        mvc.get("/me") { header("Authorization", "Bearer not-a-jwt") }.andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `모르는 로그인 방식은 404, 설정 안 된 제공자는 401`() {
        login("naver", "x").andExpect { status { isNotFound() } }
        login("kakao", "x").andExpect { status { isUnauthorized() } }
        login("google", "x").andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `카카오 돌아오는 주소는 code와 state만 앱 스킴으로 넘긴다`() {
        val res =
            mvc
                .get("/auth/kakao/callback?code=abc123&state=xyz&evil=https://bad.example")
                .andExpect { status { isFound() } }
                .andReturn()
                .response
        kotlin.test.assertEquals("miriparent://kakao?code=abc123&state=xyz", res.getHeader("Location"))
    }
}
