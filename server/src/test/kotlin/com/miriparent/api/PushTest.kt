package com.miriparent.api

import org.mockito.Mockito
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.content
import org.springframework.test.web.client.match.MockRestRequestMatchers.method
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withServerError
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess
import org.springframework.web.client.RestClient
import kotlin.test.Test

class PushTest {
    private fun jdbcReturning(tokens: List<String>): JdbcClient {
        val jdbc = Mockito.mock(JdbcClient::class.java, Mockito.RETURNS_DEEP_STUBS)
        Mockito
            .`when`(
                jdbc
                    .sql(Mockito.anyString())
                    .param(Mockito.any())
                    .param(Mockito.any())
                    .query(String::class.java)
                    .list(),
            ).thenReturn(tokens)
        return jdbc
    }

    @Test
    fun `가족 기기로 Expo 푸시를 보내고, 실패해도 예외를 던지지 않는다`() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        server
            .expect(requestTo("https://exp.host/--/api/v2/push/send"))
            .andExpect(method(HttpMethod.POST))
            .andExpect(content().json("""[{"to":"ExponentPushToken[a]","title":"하린","body":"엄…마!"}]"""))
            .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON))
        server.expect(requestTo("https://exp.host/--/api/v2/push/send")).andRespond(withServerError())

        val push = Push(jdbcReturning(listOf("ExponentPushToken[a]")), builder)
        push.toFamily(1, "하린", "엄…마!", mapOf("childId" to 1))
        push.toFamily(1, "하린", "엄…마!", mapOf("childId" to 1))
        server.verify()
    }

    @Test
    fun `기기가 없으면 보내지 않는다`() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        Push(jdbcReturning(emptyList()), builder).toFamily(1, "t", "b", emptyMap())
        server.verify()
    }
}
