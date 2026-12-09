package com.miriparent

import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.testcontainers.postgresql.PostgreSQLContainer

/** 실제 PostgreSQL(Testcontainers)로 띄우는 통합 테스트의 공통 설정. 컨테이너는 모든 테스트가 같이 쓴다 */
@SpringBootTest(
    properties = [
        "miri.auth.jwt-secret=test-secret-test-secret-test-secret-0123",
        "miri.auth.dev-login=true",
        "miri.dev-tools=true",
        "miri.admin-token=test-admin-token",
        "spring.config.import=",
        "miri.free-talk-turns=10", // 로컬 .env의 시험용 값과 상관없이 기획서 기본값으로
    ],
)
@AutoConfigureMockMvc
@Import(com.miriparent.llm.FakeLlmConfig::class)
abstract class IntegrationTest {
    companion object {
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine").apply { start() }
    }
}
