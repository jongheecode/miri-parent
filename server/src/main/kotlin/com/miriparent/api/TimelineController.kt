package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildRow
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Catalog
import com.miriparent.engine.EventType
import com.miriparent.image.FaceArt
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.roundToInt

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

data class GraduationStat(
    val label: String,
    val from: Int,
    val to: Int,
)

data class Graduation(
    val fromAge: Int,
    val ageYears: Int, // 2, 6, 12살이 된 날 앞 구간을 졸업한다
    val date: LocalDate,
    val stats: List<GraduationStat>, // 구간 첫날과 졸업 날의 보이는 지표
    val milestones: Int, // 이 구간에 지난 이정표 수
    val next: String, // 다음 구간에서 달라질 것
    val photo: String? = null, // 졸업 앨범: 그 나이 얼굴 사진 (사진이 없는 가족은 null)
)

data class Timeline(
    val milestones: List<MilestoneItem>,
    val memories: List<MemoryItem>,
    val graduations: List<Graduation> = emptyList(),
    val chronicle: List<ChronicleItem> = emptyList(), // 가족 연대기 (PRD-v2 3-4). 세대가 하나면 비어 있다
)

/** 가족 연대기의 한 세대: 1대 하린 → 2대 서아 (부모는 하린과 도윤) */
data class ChronicleItem(
    val generation: Int,
    val name: String,
    val parents: List<String>, // 2대부터: 두 AI 부모의 이름
    val current: Boolean,
)

/**
 * 성장 타임라인 (기획서 화면 8): 지나온 이정표와 기억 카드(메모리 3단계의 '기억', 18세 회고의 재료).
 * 구간 졸업 리포트(기획서 '리포트·엔딩', 2·6·12세): 지표 변화와 다음 구간에서 달라질 것. 18세는 엔딩이 맡는다.
 * ponytail: 졸업 앨범 사진은 아이 사진 생성(실사 얼굴)이 생기면 붙인다
 */
@RestController
class TimelineController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val clock: Clock,
    private val faces: Faces,
) {
    companion object {
        /** 졸업하는 나이 → 다음 구간에서 달라질 것 (장소 해금 나이는 rules/places.json과 맞춘다) */
        private val NEXT =
            linkedMapOf(
                2 to "이제 말이 늘고 '내가 할래'가 많아져요. 5살부터는 학원도 갈 수 있어요.",
                6 to "7살부터 학교에 가요. 동네 편의점이 열리고, 친구 사이의 일이 많아져요.",
                12 to "혼자 있고 싶은 날이 늘어요. 노래방이 열리고, 스스로 정하는 일이 많아져요.",
            )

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
        return Timeline(milestones, memories, graduations(child, milestones), chronicle(child))
    }

    /** 세대 이음으로 이어진 아이들. 다시 키우기(평행세계)로 생긴 아이는 같은 세대라 넣지 않는다 */
    private fun chronicle(child: ChildRow): List<ChronicleItem> {
        val items = mutableListOf<ChronicleItem>()
        var id: Long? = child.id
        while (id != null) {
            val c = repo.find(id) ?: break
            val row =
                jdbc
                    .sql("select generation, parent_a, parent_b from lineage where child_id = ?")
                    .param(id)
                    .query { rs, _ -> Triple(rs.getInt(1), rs.getObject(2) as Long?, rs.getObject(3) as Long?) }
                    .list()
                    .firstOrNull()
            val parents = listOfNotNull(row?.second, row?.third).mapNotNull { repo.find(it) }
            items += ChronicleItem(row?.first ?: 1, c.name, parents.map { it.name }, c.id == child.id)
            // 앞 세대: 우리 집 아이였던 부모
            id = parents.firstOrNull { it.familyId == child.familyId }?.id
        }
        return if (items.size > 1) items.reversed() else emptyList()
    }

    private fun graduations(
        child: ChildRow,
        milestones: List<MilestoneItem>,
    ): List<Graduation> {
        val childId = child.id
        val bornOn = child.bornOn
        val hasFace = faces.has(child.familyId)
        val today = ChronoUnit.DAYS.between(bornOn, LocalDate.now(clock)).toInt()
        return NEXT.mapNotNull { (age, next) ->
            val day = AgeClock.firstDayOfAge(age)
            if (today < day) return@mapNotNull null
            val fromAge = AgeClock.stageOf(age - 1).fromAge
            val date = bornOn.plusDays(day.toLong())
            val from = repo.stateOnOrBefore(childId, bornOn.plusDays(AgeClock.firstDayOfAge(fromAge).toLong()))
            val to = repo.stateOnOrBefore(childId, date)
            val stats =
                if (from == null || to == null) {
                    emptyList()
                } else {
                    visibleStats.map { (k, label) -> GraduationStat(label, from[k].roundToInt(), to[k].roundToInt()) }
                }
            Graduation(
                fromAge,
                age,
                date,
                stats,
                milestones.count {
                    it.ageYears in fromAge until age
                },
                next,
                if (hasFace) FaceArt.dataUri(FaceArt.childFace(child.seed, age)) else null,
            )
        }
    }
}
