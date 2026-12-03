package com.miriparent

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

class HealthTest(
    @Autowired val mvc: MockMvc,
) : IntegrationTest() {
    @Test
    fun `health는 로그인 없이 200과 UP을 준다`() {
        mvc.get("/health").andExpect {
            status { isOk() }
            jsonPath("$.status") { value("UP") }
        }
    }
}
