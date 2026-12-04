package com.miriparent.llm

import org.junit.jupiter.api.Test
import org.springframework.boot.context.properties.bind.Binder
import org.springframework.boot.env.YamlPropertySourceLoader
import org.springframework.core.env.MapPropertySource
import org.springframework.core.env.StandardEnvironment
import org.springframework.core.io.ClassPathResource
import kotlin.test.assertEquals

/** .env의 ANTHROPIC_API_KEY가 miri.llm.api-key로 들어가야 실제 Claude를 부른다 */
class LlmConfigTest {
    private fun bind(env: Map<String, Any>): LlmProperties {
        val e = StandardEnvironment()
        e.propertySources.addFirst(MapPropertySource("test", env))
        YamlPropertySourceLoader().load("app", ClassPathResource("application.yml")).forEach { e.propertySources.addLast(it) }
        return Binder.get(e).bindOrCreate("miri.llm", LlmProperties::class.java)
    }

    @Test
    fun `ANTHROPIC_API_KEY를 읽는다`() {
        assertEquals("test-key", bind(mapOf("ANTHROPIC_API_KEY" to "test-key")).apiKey)
        assertEquals("", bind(emptyMap()).apiKey)
    }
}
