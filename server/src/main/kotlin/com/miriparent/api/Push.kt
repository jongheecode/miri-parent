package com.miriparent.api

import org.slf4j.LoggerFactory
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient

/**
 * Expo 푸시 (FCM·APNs를 Expo가 대신 보낸다). 실패해도 게임 진행은 막지 않는다.
 * ponytail: 영수증 확인·만료 토큰 정리는 아직 없음. 기기가 늘면 receipts API로 DeviceNotRegistered를 지운다
 */
@Component
class Push(
    private val jdbc: JdbcClient,
    builder: RestClient.Builder = RestClient.builder(),
) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val client = builder.baseUrl("https://exp.host").build()

    /** 한 사람의 기기로 보낸다 */
    fun toUser(
        userId: Long,
        title: String,
        body: String,
        data: Map<String, Any>,
    ) = send(
        jdbc
            .sql("select token from device where user_id = ?")
            .param(userId)
            .query(String::class.java)
            .list()
            .filterNotNull(),
        title,
        body,
        data,
    )

    /** 가족 구성원의 기기로 보낸다 ([exceptUser]는 빼고) */
    fun toFamily(
        familyId: Long,
        title: String,
        body: String,
        data: Map<String, Any>,
        exceptUser: Long? = null,
    ) {
        val tokens =
            jdbc
                .sql("select d.token from device d join family_member m on m.user_id = d.user_id where m.family_id = ? and m.user_id <> ?")
                .param(familyId)
                .param(exceptUser ?: -1L)
                .query(String::class.java)
                .list()
        send(tokens.filterNotNull(), title, body, data)
    }

    private fun send(
        tokens: List<String>,
        title: String,
        body: String,
        data: Map<String, Any>,
    ) {
        if (tokens.isEmpty()) return
        val messages = tokens.map { mapOf("to" to it, "title" to title, "body" to body, "data" to data, "sound" to "default") }
        runCatching {
            client
                .post()
                .uri("/--/api/v2/push/send")
                .contentType(MediaType.APPLICATION_JSON)
                .body(messages)
                .retrieve()
                .toBodilessEntity()
        }.onFailure { log.warn("푸시 실패: ${tokens.size}대", it) }
    }
}
