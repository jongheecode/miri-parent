package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Catalog
import com.miriparent.engine.EventType
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.LocalDate
import java.time.temporal.ChronoUnit

data class MilestoneItem(
    val date: LocalDate,
    val ageYears: Int,
    val childLine: String,
    val answers: List<SplitAnswer>, // 누가 어떻게 답했는지 (아직 안 했으면 빈 목록)
)

data class MemoryItem(
    val date: LocalDate?,
    val childSaid: String?,
    val parentSaid: String?,
    val text: String, // 형식을 못 읽으면 원문
)

data class Timeline(
    val milestones: List<MilestoneItem>,
    val memories: List<MemoryItem>,
)

/**
 * 성장 타임라인 (기획서 화면 8): 지나온 이정표와 기억 카드(메모리 3단계의 '기억', 18세 회고의 재료).
 * ponytail: 구간 졸업 앨범은 아이 사진 생성(실사 얼굴)이 생기면 붙인다
 */
@RestController
class TimelineController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
) {
    companion object {
        private val CARD = Regex("""^(\d{4}-\d{2}-\d{2}) 아이: "(.*)" → 부모: "(.*)"$""")
    }

    @GetMapping("/children/{id}/timeline")
    fun timeline(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
    ): Timeline {
        val child = repo.find(id)?.takeIf { repo.isMember(it.familyId, jwt.userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val milestoneIds =
            Catalog.events
                .filter { it.type == EventType.MILESTONE }
                .map { it.id }
                .toSet()

        data class Row(
            val eventId: String,
            val childEventId: Long,
            val date: LocalDate,
        )
        val rows =
            jdbc
                .sql("select id, event_id, date from child_event where child_id = ? order by date")
                .param(id)
                .query { rs, _ -> Row(rs.getString(2), rs.getLong(1), rs.getObject(3, LocalDate::class.java)) }
                .list()
                .filter { it.eventId in milestoneIds }
        val milestones =
            rows.map { r ->
                val event = Catalog.events.first { it.id == r.eventId }
                val answers =
                    jdbc
                        .sql(
                            """
                            select m.role, i.choice_id, i.input_text from interaction i
                            left join family_member m on m.user_id = i.user_id and m.family_id = ?
                            where i.child_event_id = ? order by i.id
                            """,
                        ).param(child.familyId)
                        .param(r.childEventId)
                        .query { rs, _ ->
                            val label = rs.getString(2)?.let { cid -> event.choices.firstOrNull { it.id == cid }?.label }
                            SplitAnswer(Roles.label(rs.getString(1)), label ?: rs.getString(3).orEmpty())
                        }.list()
                val days =
                    ChronoUnit.DAYS
                        .between(child.bornOn, r.date)
                        .toInt()
                        .coerceAtLeast(0)
                MilestoneItem(r.date, AgeClock.ageAt(days).years, event.childLine, answers)
            }
        val memories =
            jdbc
                .sql("select content from memory where child_id = ? and kind = 'card' order by created_at desc")
                .param(id)
                .query(String::class.java)
                .list()
                .filterNotNull()
                .map { text ->
                    CARD.matchEntire(text)?.let { m ->
                        MemoryItem(LocalDate.parse(m.groupValues[1]), m.groupValues[2], m.groupValues[3], text)
                    } ?: MemoryItem(null, null, null, text)
                }
        return Timeline(milestones, memories)
    }
}
