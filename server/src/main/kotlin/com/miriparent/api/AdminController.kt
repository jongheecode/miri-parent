package com.miriparent.api

import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.security.MessageDigest

/**
 * 클로즈드 베타 운영 지표 (기획서 '단계별 게이트': D14 리텐션 40%, 커플 리포트 후 "실제로 대화했다" 50%).
 * 개인을 알아볼 수 있는 값은 내보내지 않고 집계만 돌려준다. ADMIN_TOKEN이 비어 있으면 404.
 */
@RestController
class AdminController(
    private val jdbc: JdbcClient,
    @Value("\${miri.admin-token:}") private val token: String,
) {
    private fun check(given: String?) {
        val ok = token.isNotBlank() && given != null && MessageDigest.isEqual(token.toByteArray(), given.toByteArray())
        if (!ok) throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    private fun one(sql: String): Double =
        jdbc
            .sql(sql)
            .query(Double::class.java)
            .optional()
            .orElse(0.0) ?: 0.0

    /** 가입 n일째 이후에도 답한 적 있는 사람 / 가입한 지 n일 이상 지난 사람 (롤링 리텐션) */
    private fun retention(n: Int): Double? {
        val row =
            jdbc
                .sql(
                    """
                    select count(*) filter (where exists (
                             select 1 from interaction i where i.user_id = u.id and i.created_at >= u.created_at + make_interval(days => ?))),
                           count(*)
                    from users u where u.created_at <= now() - make_interval(days => ?)
                    """,
                ).param(n)
                .param(n)
                .query { rs, _ -> rs.getLong(1) to rs.getLong(2) }
                .single()
        return if (row.second == 0L) null else row.first.toDouble() / row.second
    }

    private fun efficacyAvg(phase: String): Double? =
        jdbc
            .sql(
                """
                select avg((select sum(x) from unnest(e.answers) x)) from efficacy e
                where e.phase = ? and exists (select 1 from efficacy p where p.user_id = e.user_id and p.phase <> e.phase)
                """,
            ).param(phase)
            .query(Double::class.java)
            .list()
            .firstOrNull()

    @GetMapping("/admin/metrics")
    fun metrics(
        @RequestHeader("X-Admin-Token", required = false) given: String?,
    ): Map<String, Any?> {
        check(given)
        val talked =
            jdbc
                .sql("select count(*) filter (where (payload->>'talked')::boolean), count(*) from report where kind = 'talked'")
                .query { rs, _ -> rs.getLong(1) to rs.getLong(2) }
                .single()
        val bothAnswered =
            jdbc
                .sql(
                    """
                    select count(*) filter (where n = 2), count(*) from (
                      select e.id, count(distinct i.user_id) n from child_event e
                      join child c on c.id = e.child_id join family f on f.id = c.family_id and f.mode = 'couple'
                      join interaction i on i.child_event_id = e.id group by e.id) t
                    """,
                ).query { rs, _ -> rs.getLong(1) to rs.getLong(2) }
                .single()
        return mapOf(
            "users" to one("select count(*) from users"),
            "families" to one("select count(*) from family"),
            "couples" to one("select count(*) from family where mode = 'couple'"),
            "children" to one("select count(*) from child"),
            "retentionD1" to retention(1),
            "retentionD7" to retention(7),
            "retentionD14" to retention(14),
            // 답한 날 하루 평균 답 수 (기획서 '하루 평균 응답한 이벤트 수')
            "answersPerActiveDay" to
                one(
                    "select coalesce(avg(n), 0) from (select count(*) n from interaction where child_event_id is not null " +
                        "group by user_id, created_at::date) t",
                ),
            "freeTalkTurnsPerActiveDay" to
                one(
                    "select coalesce(avg(n), 0) from (select count(*) n from chat_message where role = 'parent' " +
                        "group by child_id, created_at::date) t",
                ),
            "talkedRate" to if (talked.second == 0L) null else talked.first.toDouble() / talked.second,
            "talkedResponses" to talked.second,
            // 사전·사후 마음 점검: 둘 다 답한 사람의 4문항 합(4~20) 평균. 오르내림만 보고 판정하지 않는다
            "efficacyPairs" to
                one("select count(*) from efficacy a join efficacy b on b.user_id = a.user_id and b.phase = 'post' where a.phase = 'pre'"),
            "efficacyPreAvg" to efficacyAvg("pre"),
            "efficacyPostAvg" to efficacyAvg("post"),
            "coupleBothAnsweredRate" to if (bothAnswered.second == 0L) null else bothAnswered.first.toDouble() / bothAnswered.second,
        )
    }
}
