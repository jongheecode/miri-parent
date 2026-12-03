package com.miriparent.llm

import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Primary

/** 테스트용 LLM: 실제 API를 부르지 않고, 테스트가 정한 답을 돌려준다. 받은 요청은 calls에 남는다 */
class FakeLlm : Llm {
    data class Call(
        val model: String,
        val cached: List<String>,
        val input: String,
    )

    val calls = mutableListOf<Call>()
    var answer: (Call) -> String? = { null }

    fun reset() {
        calls.clear()
        answer = { null }
    }

    override fun json(
        model: String,
        cached: List<String>,
        input: String,
        schema: Map<String, Any>,
        maxTokens: Long,
    ): String? {
        val call = Call(model, cached, input)
        calls += call
        return answer(call)
    }
}

@TestConfiguration
class FakeLlmConfig {
    @Bean
    @Primary
    fun fakeLlm() = FakeLlm()
}
