package com.miriparent.api

import com.miriparent.auth.userId
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException

data class EfficacyRequest(
    val answers: List<Int>,
)

/**
 * 사전·사후 마음 점검 (기획서 '교육 효과는 측정해야 한다'). 문항 문장은 앱(src/survey.ts)에 있고 서버는 1~5 답만 받는다.
 * pre는 설문과 함께 처음 한 번만(다시 해도 덮어쓰지 않는다), post는 18세 엔딩에서 받고 마지막 답으로 덮어쓴다.
 * 판정하지 않는다: 점수가 올랐다고 '준비됐다'고 말하지 않는다.
 * ponytail: 양육 지식 10문항은 정답이 있는 내용이라 전문가 감수 뒤에 붙인다
 */
@RestController
class EfficacyController(
    private val jdbc: JdbcClient,
) {
    companion object {
        const val ITEMS = 4

        fun valid(answers: List<Int>) = answers.size == ITEMS && answers.all { it in 1..5 }

        fun save(
            jdbc: JdbcClient,
            userId: Long,
            phase: String,
            answers: List<Int>,
        ) {
            if (!valid(answers)) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "마음 점검은 1~5 답 4개")
            val onConflict = if (phase == "pre") "do nothing" else "do update set answers = excluded.answers, created_at = now()"
            jdbc
                .sql(
                    "insert into efficacy (user_id, phase, answers) values (?, ?, cast(? as smallint[])) on conflict (user_id, phase) $onConflict",
                ).param(userId)
                .param(phase)
                .param(answers.joinToString(",", "{", "}"))
                .update()
        }
    }

    @GetMapping("/me/efficacy")
    fun mine(
        @AuthenticationPrincipal jwt: Jwt,
    ): Map<String, List<Int>?> {
        val rows =
            jdbc
                .sql("select phase, answers::text from efficacy where user_id = ?")
                .param(jwt.userId)
                .query { rs, _ ->
                    rs.getString(1) to
                        rs
                            .getString(2)
                            .trim('{', '}')
                            .split(",")
                            .map { it.toInt() }
                }.list()
                .toMap()
        return mapOf("pre" to rows["pre"], "post" to rows["post"])
    }

    /** 엔딩에서 받는 사후 점검 */
    @PostMapping("/me/efficacy")
    fun post(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: EfficacyRequest,
    ) = save(jdbc, jwt.userId, "post", body.answers).let { mine(jwt) }
}
