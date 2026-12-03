package com.miriparent.llm

import com.anthropic.client.AnthropicClient
import com.anthropic.client.okhttp.AnthropicOkHttpClient
import com.anthropic.core.JsonValue
import com.anthropic.errors.AnthropicException
import com.anthropic.errors.AnthropicServiceException
import com.anthropic.errors.RateLimitException
import com.anthropic.models.messages.CacheControlEphemeral
import com.anthropic.models.messages.JsonOutputFormat
import com.anthropic.models.messages.MessageCreateParams
import com.anthropic.models.messages.OutputConfig
import com.anthropic.models.messages.StopReason
import com.anthropic.models.messages.TextBlockParam
import org.slf4j.LoggerFactory
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/**
 * LLM 호출 한 가지 모양: 고정 프롬프트(앞쪽, 캐시) + 이번 입력 → 스키마에 맞는 JSON 텍스트.
 * 거절·오류·키 없음이면 null을 돌려주고, 부르는 쪽이 미리 만든 대사나 규칙으로 대신한다.
 * LLM은 문장과 분류만 만든다. 상태를 바꾸는 것은 engine 패키지뿐이다.
 */
interface Llm {
    fun json(
        model: String,
        cached: List<String>,
        input: String,
        schema: Map<String, Any>,
        maxTokens: Long,
    ): String?
}

@ConfigurationProperties("miri.llm")
data class LlmProperties(
    val apiKey: String = "",
    val dialogueModel: String = "claude-sonnet-5-5", // 대사 생성: 중간급
    val classifyModel: String = "claude-haiku-5-5", // 응답 분류·안전 분류·주간 요약: 경량
)

/** Claude API (Anthropic Java SDK). effort low: 짧은 대사와 분류라 깊은 추론이 필요 없다 */
class ClaudeLlm(
    private val client: AnthropicClient,
) : Llm {
    private val log = LoggerFactory.getLogger(javaClass)

    override fun json(
        model: String,
        cached: List<String>,
        input: String,
        schema: Map<String, Any>,
        maxTokens: Long,
    ): String? {
        // 바뀌지 않는 앞부분(규칙, 아이 시트)에 캐시 표시. 바뀌는 상태·기억·상황은 뒤의 user 메시지로
        val system =
            cached.mapIndexed { i, text ->
                TextBlockParam
                    .builder()
                    .text(text)
                    .apply { if (i == cached.lastIndex) cacheControl(CacheControlEphemeral.builder().build()) }
                    .build()
            }
        val format =
            JsonOutputFormat
                .builder()
                .schema(
                    JsonOutputFormat.Schema
                        .builder()
                        .putAllAdditionalProperties(schema.mapValues { JsonValue.from(it.value) })
                        .build(),
                ).build()
        val params =
            MessageCreateParams
                .builder()
                .model(model)
                .maxTokens(maxTokens)
                .systemOfTextBlockParams(system)
                .outputConfig(
                    OutputConfig
                        .builder()
                        .effort(OutputConfig.Effort.LOW)
                        .format(format)
                        .build(),
                ).addUserMessage(input)
                .build()
        return try {
            val res = client.messages().create(params)
            if (res.stopReason().orElse(null) == StopReason.REFUSAL) {
                log.info("LLM 거절: model=$model")
                return null
            }
            res
                .content()
                .flatMap { it.text().stream().toList() }
                .joinToString("") { it.text() }
                .ifBlank { null }
        } catch (e: RateLimitException) {
            log.warn("LLM 요청 한도: model=$model")
            null
        } catch (e: AnthropicServiceException) {
            log.warn("LLM 오류 ${e.statusCode()}: model=$model", e)
            null
        } catch (e: AnthropicException) {
            log.warn("LLM 연결 실패: model=$model", e)
            null
        }
    }
}

/** API 키가 없을 때(로컬 개발): 항상 null → 미리 만든 대사와 규칙 분류로 동작한다 */
class OfflineLlm : Llm {
    override fun json(
        model: String,
        cached: List<String>,
        input: String,
        schema: Map<String, Any>,
        maxTokens: Long,
    ): String? = null
}

@Configuration
class LlmConfig {
    @Bean
    fun llm(props: LlmProperties): Llm =
        if (props.apiKey.isBlank()) {
            LoggerFactory.getLogger(javaClass).info("ANTHROPIC_API_KEY 없음: LLM 없이 미리 만든 대사로 동작")
            OfflineLlm()
        } else {
            ClaudeLlm(AnthropicOkHttpClient.builder().apiKey(props.apiKey).build())
        }
}
