package com.miriparent

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.jdbc.core.simple.JdbcClient
import kotlin.test.assertEquals

/** '오늘' 비교(created_at >= 날짜)가 서버 위치와 상관없이 한국 날짜로 되도록 DB 세션 시간대를 고정한다 */
class TimeZoneTest(
    @Autowired val jdbc: JdbcClient,
) : IntegrationTest() {
    @Test
    fun `DB 세션 시간대는 Asia-Seoul`() {
        assertEquals("Asia/Seoul", jdbc.sql("select current_setting('TimeZone')").query(String::class.java).single())
    }
}
