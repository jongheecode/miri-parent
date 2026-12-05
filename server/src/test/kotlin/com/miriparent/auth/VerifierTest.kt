package com.miriparent.auth

import org.springframework.http.MediaType
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.header
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withStatus
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess
import org.springframework.web.client.RestClient
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

/** 제공자 서버 응답을 흉내 내서 토큰 확인 규칙만 본다 */
class VerifierTest {
    private val props = AuthProperties(kakaoAppId = 111, googleClientIds = listOf("our-client"))

    @Test
    fun `카카오 - 우리 앱 토큰이면 통과, 다른 앱이거나 거절되면 실패`() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        val kakao = KakaoVerifier(props, builder)
        server
            .expect(requestTo("https://kapi.kakao.com/v1/user/access_token_info"))
            .andExpect(header("Authorization", "Bearer good"))
            .andRespond(withSuccess("""{"id":42,"app_id":111,"expires_in":100}""", MediaType.APPLICATION_JSON))
        server
            .expect(requestTo("https://kapi.kakao.com/v1/user/access_token_info"))
            .andRespond(withSuccess("""{"id":43,"app_id":999}""", MediaType.APPLICATION_JSON))
        server
            .expect(requestTo("https://kapi.kakao.com/v1/user/access_token_info"))
            .andRespond(withStatus(org.springframework.http.HttpStatus.UNAUTHORIZED))

        assertEquals("42", kakao.verify("good").subject)
        assertFailsWith<InvalidLoginException> { kakao.verify("other-app") }
        assertFailsWith<InvalidLoginException> { kakao.verify("expired") }
    }

    @Test
    fun `구글 - aud가 우리 클라이언트일 때만 통과`() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        val google = GoogleVerifier(props, builder)
        server
            .expect(requestTo("https://oauth2.googleapis.com/tokeninfo?id_token=t1"))
            .andRespond(withSuccess("""{"aud":"our-client","sub":"g-1","email":"a@b.c"}""", MediaType.APPLICATION_JSON))
        server
            .expect(requestTo("https://oauth2.googleapis.com/tokeninfo?id_token=t2"))
            .andRespond(withSuccess("""{"aud":"someone-else","sub":"g-2"}""", MediaType.APPLICATION_JSON))

        assertEquals(Identity("g-1", "a@b.c"), google.verify("t1"))
        assertFailsWith<InvalidLoginException> { google.verify("t2") }
    }

    @Test
    fun `개발용 로그인은 꺼져 있으면 실패`() {
        assertFailsWith<InvalidLoginException> { DevVerifier(AuthProperties()).verify("x") }
    }

    @Test
    fun `카카오 인가 코드 교환 - 서버가 REST 키와 시크릿으로 토큰을 받는다`() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        val withSecret = AuthProperties(kakaoRestKey = "rest-key", kakaoClientSecret = "secret")
        val exchanger = KakaoCodeExchanger(withSecret, builder)
        server
            .expect(requestTo("https://kauth.kakao.com/oauth/token"))
            .andExpect(
                org.springframework.test.web.client.match.MockRestRequestMatchers
                    .method(org.springframework.http.HttpMethod.POST),
            ).andExpect(
                org.springframework.test.web.client.match.MockRestRequestMatchers.content().formDataContains(
                    mapOf(
                        "grant_type" to "authorization_code",
                        "client_id" to "rest-key",
                        "client_secret" to "secret",
                        "code" to "abc",
                        "redirect_uri" to "miriparent://kakao",
                    ),
                ),
            ).andRespond(withSuccess("""{"access_token":"kakao-token","token_type":"bearer"}""", MediaType.APPLICATION_JSON))
        server
            .expect(requestTo("https://kauth.kakao.com/oauth/token"))
            .andRespond(withStatus(org.springframework.http.HttpStatus.BAD_REQUEST))

        assertEquals("kakao-token", exchanger.exchange("abc", "miriparent://kakao", null))
        assertFailsWith<InvalidLoginException> { exchanger.exchange("used", "miriparent://kakao", null) }
        assertFailsWith<InvalidLoginException> { KakaoCodeExchanger(AuthProperties()).exchange("abc", "x", null) } // 키가 없으면
    }
}
