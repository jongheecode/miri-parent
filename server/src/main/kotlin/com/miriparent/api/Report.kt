package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Economy
import com.miriparent.engine.Schedule
import com.miriparent.engine.Catalog
import com.miriparent.engine.Couple
import com.miriparent.engine.Effects
import com.miriparent.engine.Response
import com.miriparent.engine.Rules
import com.miriparent.engine.Stat
import com.miriparent.engine.Temperament
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.temporal.ChronoUnit
import java.time.temporal.IsoFields
import kotlin.math.roundToInt

/** 양육 좌표: W·S 평균(−2~2)을 0~100으로 */
data class Coord(
    val warmth: Int,
    val rules: Int,
)

data class Meter(
    val label: String,
    val value: Int,
    val delta: Int?, // 지난주와 비교 (지난주 기록이 없으면 null)
)

data class Moment(
    val day: String,
    val title: String,
    val text: String,
)

data class Tip(
    val title: String,
    val text: String,
)

data class ParentSide(
    val role: String,
    val label: String,
    val style: String?,
    val coord: Coord?,
    val answers: Int, // 육아 분담: 이번 주 이벤트에 답한 횟수
)

data class SplitAnswer(
    val label: String,
    val said: String,
)

data class Split(
    val title: String,
    val answers: List<SplitAnswer>,
    val quote: String?,
)

data class CoupleReport(
    val parents: List<ParentSide>,
    val harmony: Int?, // 둘 다 답한 이벤트 중 의견이 맞은 비율 (없으면 null)
    val splits: List<Split>,
    val question: String,
)

data class WeeklyReport(
    val from: LocalDate,
    val to: LocalDate,
    val title: String,
    val titleText: String,
    val coord: Coord?,
    val lastCoord: Coord?,
    val meters: List<Meter>,
    val stamps: List<String>, // 월~일: stamp | miss | none
    val missed: List<Moment>,
    val tip: Tip,
    val couple: CoupleReport?,
    val talked: Boolean? = null, // 이번 주 질문으로 실제로 이야기했는지 (내 답, 아직 안 했으면 null)
    val startCoord: Coord? = null, // 양육관 설문으로 본 '처음 생각한 나' (설문 전이면 null)
    val hasEarlier: Boolean = false, // 이 주 전에도 아이가 있었는지 (지난주 결산으로 넘길 수 있는지)
    val shopping: String? = null, // 같이 장 보기 한 줄 (PRD-v2 8-1). 장 보러 간 적이 없으면 null
    val schedule: String? = null, // 일과표 한 줄 (PRD-v2 4장). 일과가 없었으면 null
    val personality: String? = null, // 요즘 모습 한 줄 (성격 경로, 판정 없이). 어리거나 아직 없으면 null
)

data class TalkedRequest(
    val talked: Boolean,
)

/**
 * 주간 리포트 (기획서 '리포트·엔딩·교육 효과', Report.dc.html). 점수가 아니라 패턴과 근거를 보여 준다.
 * 모든 값은 interaction 기록과 규칙 엔진(Effects·Couple)으로 다시 계산한다. LLM은 쓰지 않는다.
 * '잘못'이 아니라 '차이'로 쓴다.
 * ponytail: 요청할 때마다 계산한다. report 표 스냅샷은 지난 리포트 목록이 필요해질 때 주간 작업으로 저장한다
 */
@RestController
class ReportController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val clock: Clock,
    private val personalities: com.miriparent.child.Personalities,
) {
    private data class Row(
        val userId: Long,
        val childEventId: Long?,
        val eventId: String?,
        val response: Response,
        val said: String,
        val day: LocalDate,
    )

    private enum class Reason { SENSITIVE_CONTROL, CURIOUS_DISMISS, ACTIVE_RESTRICT, COLD, LOOSE, OTHER }

    companion object {
        private const val MAX_WEEKS_AGO = 1000 // 18년이 넘는 앞은 볼 일이 없다
        private val DAYS = listOf("월", "화", "수", "목", "금", "토", "일")

        /** 받침이 있는 이름은 '이'를 붙여 부른다 (하린 → 하린이) */
        fun called(name: String): String {
            val last = name.lastOrNull() ?: return name
            return if (last in '가'..'힣' && (last - '가') % 28 != 0) "${name}이" else name
        }

        private val questions =
            listOf(
                "아이가 친구와 다퉜을 때, 우리 집은 무엇부터 물어볼까요?",
                "아이가 거짓말을 했을 때, 우리 둘은 어떻게 말해 줄까요?",
                "게임이나 영상 시간은 누가, 어떻게 정할까요?",
                "아이가 떼를 쓸 때, 기다려 줄까요 바로 정해 줄까요?",
                "우리 어릴 때 가장 듣고 싶었던 말은 무엇이었나요?",
                "한 사람이 안 된다고 했을 때, 다른 사람은 어떻게 할까요?",
                "아이가 울 때, 우리 둘 중 누가 먼저 달래는 편일까요?",
                "용돈은 몇 살부터, 얼마나 줄까요?",
                "아이가 시험을 못 봤을 때 가장 먼저 할 말은 무엇일까요?",
                "우리 부모님께 받은 것 중 아이에게도 물려주고 싶은 건 무엇인가요?",
                "반대로 우리 대에서 끊고 싶은 습관이 있나요?",
                "둘 다 지쳤을 때, 서로 어떻게 쉬는 시간을 만들어 줄까요?",
                "아이가 친구 집에서 자고 오겠다고 하면, 언제부터 괜찮을까요?",
                "아이에게 '미안해'라고 먼저 말할 수 있을까요? 언제가 어려울까요?",
                "휴대폰은 몇 살에, 어떤 약속과 함께 줄까요?",
            )

        // 이유마다 세 장. 같은 이유가 몇 주 이어져도 같은 카드만 보지 않게 주마다 돌린다. 감수 전 초안
        private val tips =
            mapOf(
                Reason.OTHER to
                    listOf(
                        Tip("감정 먼저, 규칙은 그다음", "아이의 감정을 먼저 말로 인정해 주면, 뒤따르는 규칙을 덜 반발하며 받아들이는 경우가 많아요."),
                        Tip("한 문장으로 짧게", "아이는 긴 설명보다 짧고 분명한 한 문장을 더 잘 기억하는 경우가 많아요."),
                        Tip("잘한 순간을 구체적으로", "\"잘했어\"보다 \"끝까지 기다렸구나\"처럼 무엇을 잘했는지 말해 주면 그 행동이 이어지기 쉬워요."),
                    ),
                Reason.COLD to
                    listOf(
                        Tip("감정 먼저, 규칙은 그다음", "아이의 감정을 먼저 말로 인정해 주면, 뒤따르는 규칙을 덜 반발하며 받아들이는 경우가 많아요."),
                        Tip("이름 불러 주기", "바쁠 때 한마디라도 이름을 불러 눈을 맞추면 아이는 무시당했다고 느끼는 일이 줄어요."),
                        Tip("하루 10분, 아이가 정한 놀이", "짧더라도 아이가 고른 놀이를 함께하는 시간이 쌓이면 서운함을 털어놓기 쉬워져요."),
                    ),
                Reason.SENSITIVE_CONTROL to
                    listOf(
                        Tip("이유를 한 줄 덧붙이기", "예민한 아이는 지시만 들을 때보다 이유를 함께 들을 때 덜 긴장하는 경우가 많아요."),
                        Tip("미리 알려 주기", "예민한 아이는 갑작스러운 변화보다 \"5분 뒤에 정리할 거야\"처럼 미리 들을 때 마음의 준비를 하기 쉬워요."),
                        Tip("목소리 낮추기", "같은 말이라도 낮고 느린 목소리로 하면 예민한 아이가 내용에 더 귀를 기울이는 경우가 많아요."),
                    ),
                Reason.CURIOUS_DISMISS to
                    listOf(
                        Tip("질문은 짧게라도 받아 주기", "호기심 많은 아이는 질문이 받아들여질 때 배우려는 마음이 이어지는 경우가 많아요."),
                        Tip("\"너는 어떻게 생각해?\"", "답을 바로 주기보다 아이 생각을 먼저 물으면 스스로 생각해 보는 연습이 돼요."),
                        Tip("나중으로 미룰 때는 약속하기", "지금 답하기 어렵다면 \"저녁에 같이 찾아보자\"처럼 미루는 때를 정해 주면 질문이 막혔다고 느끼지 않아요."),
                    ),
                Reason.ACTIVE_RESTRICT to
                    listOf(
                        Tip("막기 전에 다른 길 보여 주기", "활발한 아이는 '안 돼'만 들을 때보다 대신 할 수 있는 놀이를 함께 들을 때 덜 답답해해요."),
                        Tip("몸을 쓸 시간 먼저", "활발한 아이는 충분히 움직인 뒤에 앉아서 하는 일에 더 잘 집중하는 경우가 많아요."),
                        Tip("규칙은 장소와 함께", "\"집 안에서는 걷고, 놀이터에서는 뛰자\"처럼 어디서 되는지 함께 말하면 받아들이기 쉬워요."),
                    ),
                Reason.LOOSE to
                    listOf(
                        Tip("작은 약속 하나 정하기", "아이는 지킬 수 있는 작은 약속이 있을 때 스스로 조절하는 연습을 하기 쉬워요."),
                        Tip("한 번 정한 건 같게", "같은 상황에 같은 반응이 돌아오면 아이는 무엇을 기대해야 하는지 알고 덜 떼를 써요."),
                        Tip("선택지를 두 개로", "\"이거 아니면 저거\"처럼 고를 수 있는 범위를 정해 주면 자유와 규칙을 함께 줄 수 있어요."),
                    ),
            )
    }

    private fun coord(rows: List<Row>): Coord? =
        if (rows.isEmpty()) {
            null
        } else {
            Coord(
                ((rows.map { it.response.warmth }.average() + 2) * 25).roundToInt(),
                ((rows.map { it.response.structure }.average() + 2) * 25).roundToInt(),
            )
        }

    /** 이 답이 보이는 지표에 준 영향 (스트레스는 빼서 계산). 음수면 기질에 덜 맞았던 순간 */
    private fun score(
        r: Response,
        t: Temperament,
        age: Int,
    ): Double {
        val d = Effects.deltas(r, t, age)
        return listOf(Stat.ATTACHMENT, Stat.REGULATION, Stat.SELF_ESTEEM, Stat.SOCIAL, Stat.LEARNING).sumOf { d[it] ?: 0.0 } -
            (d[Stat.STRESS] ?: 0.0)
    }

    private fun reason(
        r: Response,
        t: Temperament,
    ): Reason =
        when {
            t.sensitivity >= Rules.HIGH && r.structure == 2 && r.warmth <= 0 -> Reason.SENSITIVE_CONTROL
            t.curiosity >= Rules.HIGH && Rules.TAG_DISMISS_QUESTION in r.tags -> Reason.CURIOUS_DISMISS
            t.activity >= Rules.HIGH && Rules.TAG_RESTRICT_OUTING in r.tags -> Reason.ACTIVE_RESTRICT
            r.warmth < 0 -> Reason.COLD
            r.structure < 0 -> Reason.LOOSE
            else -> Reason.OTHER
        }

    private fun explain(
        reason: Reason,
        name: String,
    ): String =
        when (reason) {
            Reason.SENSITIVE_CONTROL -> "예민한 편인 ${name}에게는 이유 없는 지시가 스트레스로 쌓였어요."
            Reason.CURIOUS_DISMISS -> "호기심 많은 ${name}는 질문이 막히자 궁금한 마음도 같이 줄었어요."
            Reason.ACTIVE_RESTRICT -> "활발한 ${name}는 밖에 못 나가게 되자 친구와 어울릴 기회가 줄었어요."
            Reason.COLD -> "${name}는 마음을 알아주지 않는다고 느꼈어요."
            Reason.LOOSE -> "정해 준 것이 없어서 ${name}가 어떻게 해야 할지 헷갈렸어요."
            Reason.OTHER -> "${name}에게는 조금 어려운 답이었어요."
        }

    private fun rows(
        childId: Long,
        from: LocalDate,
        to: LocalDate,
    ): List<Row> =
        jdbc
            .sql(
                """
                select user_id, child_event_id, event_id, choice_id, input_text, warmth, structure, tags::text, created_at
                from interaction where child_id = ? and created_at >= ?::date and created_at < ?::date order by id
                """,
            ).param(childId)
            .param(from)
            .param(to.plusDays(1))
            .query { rs, _ ->
                val choice =
                    rs.getString(4)?.let { cid ->
                        Catalog.events
                            .firstOrNull { it.id == rs.getString(3) }
                            ?.choices
                            ?.firstOrNull { it.id == cid }
                    }
                val tags =
                    Regex("\"([^\"]*)\"")
                        .findAll(rs.getString(8))
                        .map { it.groupValues[1] }
                        .toSet()
                Row(
                    userId = rs.getLong(1),
                    childEventId = rs.getLong(2).takeIf { !rs.wasNull() },
                    eventId = rs.getString(3),
                    response = choice?.toResponse() ?: Response(rs.getInt(6), rs.getInt(7), tags),
                    said = choice?.label ?: rs.getString(5).orEmpty(),
                    day =
                        rs
                            .getObject(9, OffsetDateTime::class.java)
                            .atZoneSameInstant(clock.zone)
                            .toLocalDate(),
                )
            }.list()

    private fun short(
        text: String,
        max: Int,
    ) = if (text.length <= max) text else text.take(max - 1) + "…"

    @GetMapping("/children/{id}/report")
    fun weekly(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestParam(defaultValue = "0") weeksAgo: Int, // 지난 결산 다시 보기: 0이면 이번 주
    ): WeeklyReport {
        val child = repo.find(id)?.takeIf { repo.isMember(it.familyId, jwt.userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (weeksAgo !in 0..MAX_WEEKS_AGO) throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        val firstDay = repo.firstDay(child)
        val from = LocalDate.now(clock).with(DayOfWeek.MONDAY).minusWeeks(weeksAgo.toLong())
        val to = from.plusDays(6)
        if (to.isBefore(firstDay)) throw ResponseStatusException(HttpStatus.NOT_FOUND, "아이가 태어나기 전 주다")
        val today = minOf(LocalDate.now(clock), to) // 지난주면 그 주 마지막 날 기준 나이
        val name = called(child.name)
        val t = child.temperament.current
        val age =
            AgeClock
                .ageAt(
                    ChronoUnit.DAYS
                        .between(child.bornOn, today)
                        .toInt()
                        .coerceAtLeast(0),
                ).years

        val week = rows(id, from, to)
        val mine = week.filter { it.userId == jwt.userId }
        val lastMine = rows(id, from.minusDays(7), from.minusDays(1)).filter { it.userId == jwt.userId }
        val coord = coord(mine)
        val lastCoord = coord(lastMine)

        // 칭호: 이번 주 좌표가 어느 쪽에 있는지 (판정이 아니라 경향)
        val (title, titleText) =
            when {
                coord == null && weeksAgo > 0 -> "쉬어 간 주" to "이 주에는 답한 일이 없었어요."
                coord == null -> "쉬어 간 주" to "이번 주는 답한 일이 없었어요. 다음 주에 다시 만나요."
                coord.warmth >= 60 && coord.rules >= 60 -> "다정한 규칙쟁이" to "따뜻하게 들어 주면서 할 일도 분명히 알려 줬어요."
                coord.warmth >= 60 -> "포근한 이야기꾼" to "규칙보다 마음을 먼저 들어 주는 편이었어요."
                coord.rules >= 60 -> "든든한 원칙파" to "할 일과 한계를 분명히 정해 주는 편이었어요."
                else -> "느긋한 관찰자" to "한 걸음 물러서서 지켜보는 편이었어요."
            }

        // 지난 결산이면 그 주 마지막 날의 애착
        val attachment = (repo.stateOnOrBefore(id, today)?.get(Stat.ATTACHMENT) ?: 50.0).roundToInt()
        val lastAttachment =
            repo
                .state(id, from.minusDays(1))
                ?.first
                ?.get(Stat.ATTACHMENT)
                ?.roundToInt()
        val meters =
            listOfNotNull(
                coord?.let { Meter("따뜻함", it.warmth, lastCoord?.let { l -> it.warmth - l.warmth }) },
                coord?.let { Meter("규칙과 설명", it.rules, lastCoord?.let { l -> it.rules - l.rules }) },
                Meter("$name 애착", attachment, lastAttachment?.let { attachment - it }),
            )

        val scored = mine.map { it to score(it.response, t, age) }
        val stamps =
            (0..6).map { i ->
                val day = from.plusDays(i.toLong())
                val that = scored.filter { it.first.day == day }
                when {
                    that.isEmpty() -> "none"
                    that.any { it.second < 0 } -> "miss"
                    else -> "stamp"
                }
            }
        val worst = scored.filter { it.second < 0 }.sortedBy { it.second }.take(3)
        val missed =
            worst.sortedBy { it.first.day }.map { (r, _) ->
                val line =
                    r.eventId?.let { e -> Catalog.events.firstOrNull { it.id == e }?.childLine }?.let { "${short(it, 10)}에 " } ?: ""
                Moment(
                    DAYS[r.day.dayOfWeek.value - 1],
                    "$line“${short(r.said, 12)}”",
                    explain(reason(r.response, t), name),
                )
            }
        val tipReason =
            worst
                .map { reason(it.first.response, t) }
                .groupingBy { it }
                .eachCount()
                .maxByOrNull { it.value }
                ?.key ?: Reason.OTHER

        return WeeklyReport(
            from,
            to,
            title,
            titleText,
            coord,
            lastCoord,
            meters,
            stamps,
            missed,
            // 아이가 시작한 뒤 몇 번째 주인지로 돌린다 (해가 바뀌어도 같은 카드가 이어지지 않게)
            tips.getValue(tipReason).let {
                it[
                    (
                        ChronoUnit.WEEKS
                            .between(firstDay, from)
                            .toInt()
                            .coerceAtLeast(0)
                    ) % it.size,
                ]
            },
            couple(child.familyId, week, from),
            talked(child.familyId, jwt.userId, from),
            startCoord(jwt.userId),
            hasEarlier = from.isAfter(firstDay),
            shopping = shopping(id, from, to),
            schedule = schedule(id, from, to),
            personality = if (weeksAgo == 0) personalities.of(child)?.sign else null,
        )
    }

    private fun shopping(
        childId: Long,
        from: LocalDate,
        to: LocalDate,
    ): String? {
        val visits =
            jdbc
                .sql("select reply, item_id is not null as bought from purchase where child_id = ? and day between ? and ?")
                .param(childId)
                .param(from)
                .param(to)
                .query { rs, _ -> Economy.Reply.valueOf(rs.getString("reply")) to rs.getBoolean("bought") }
                .list()
        val soothed = Economy.soothed(visits.count { it.first == Economy.Reply.BUY })
        return Economy.weekLine(visits.map { it.first }, visits.count { it.second }, soothed)
    }

    private fun schedule(
        childId: Long,
        from: LocalDate,
        to: LocalDate,
    ): String? {
        val runs =
            jdbc
                .sql(
                    "select r.first, r.reply, (r.outcome = 'SNEAKED' and r.day < ?) as sneaked from schedule_run r join schedule_block b on b.id = r.block_id where b.child_id = ? and r.day between ? and ?",
                ).param(LocalDate.now(clock)) // 오늘 몰래 빠진 건 학원 연락이 오기 전이라 결산에도 아직 없다
                .param(childId)
                .param(from)
                .param(to)
                .query { rs, _ -> Triple(rs.getString("first"), rs.getString("reply"), rs.getBoolean("sneaked")) }
                .list()
        val runLine =
            Schedule.weekLine(
                runs.size,
                runs.count { it.first == "REFUSED" },
                runs.count { it.first == "SKIPPED" },
                runs.mapNotNull { it.second?.let { r -> Schedule.Reply.valueOf(r) } },
                runs.count { it.third },
            )
        // 그 주 끝에 있던 일정으로 자유 시간을 세고 지난주와 비교한다 (일정을 한 번도 안 짰으면 말하지 않는다)
        val blocksAt = { end: LocalDate ->
            jdbc
                .sql(
                    "select weekdays, minutes from schedule_block where child_id = ? and created_at < ?::date and (deleted_at is null or deleted_at >= ?::date)",
                ).param(childId)
                .param(end.plusDays(1))
                .param(end.plusDays(1))
                .query { rs, _ -> rs.getInt(1) to rs.getInt(2) }
                .list()
        }
        val ever =
            jdbc
                .sql("select exists(select 1 from schedule_block where child_id = ? and created_at < ?::date)")
                .param(childId)
                .param(to.plusDays(1))
                .query(Boolean::class.java)
                .single()
        val freeLine =
            if (ever) {
                val lastWeek = blocksAt(from.minusDays(1))
                val hadLast =
                    jdbc
                        .sql("select exists(select 1 from schedule_block where child_id = ? and created_at < ?::date)")
                        .param(childId)
                        .param(from)
                        .query(Boolean::class.java)
                        .single()
                Schedule.freeLine(Schedule.freeHours(blocksAt(minOf(to, LocalDate.now(clock)))), if (hadLast) Schedule.freeHours(lastWeek) else null) + "."
            } else {
                null
            }
        return listOfNotNull(freeLine, runLine).joinToString(" ").ifEmpty { null }
    }

    private fun startCoord(userId: Long): Coord? =
        jdbc
            .sql("select parenting_w, parenting_s from trait_profile where user_id = ? and parenting_w is not null")
            .param(userId)
            .query { rs, _ -> Coord(((rs.getDouble(1) + 2) * 25).roundToInt(), ((rs.getDouble(2) + 2) * 25).roundToInt()) }
            .optional()
            .orElse(null)

    private fun period(from: LocalDate) = "${from.get(IsoFields.WEEK_BASED_YEAR)}-W${from.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR)}"

    private fun talked(
        familyId: Long,
        userId: Long,
        from: LocalDate,
    ): Boolean? =
        jdbc
            .sql(
                "select (payload->>'talked')::boolean from report " +
                    "where family_id = ? and period = ? and kind = 'talked' and (payload->>'userId')::bigint = ?",
            ).param(familyId)
            .param(period(from))
            .param(userId)
            .query(Boolean::class.java)
            .optional()
            .orElse(null)

    /** 기획서 핵심 효과 지표: 커플 리포트 후 "실제로 대화했다" 응답 비율. 이번 주 질문으로 이야기했는지 답한다 (다시 답하면 바뀐다) */
    @PostMapping("/children/{id}/report/talked")
    @Transactional
    fun answerTalked(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody body: TalkedRequest,
    ): Map<String, Boolean> {
        val child = repo.find(id)?.takeIf { repo.isMember(it.familyId, jwt.userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val p = period(LocalDate.now(clock).with(DayOfWeek.MONDAY))
        jdbc
            .sql("delete from report where family_id = ? and period = ? and kind = 'talked' and (payload->>'userId')::bigint = ?")
            .param(child.familyId)
            .param(p)
            .param(jwt.userId)
            .update()
        jdbc
            .sql("insert into report (family_id, period, kind, payload) values (?, ?, 'talked', cast(? as jsonb))")
            .param(child.familyId)
            .param(p)
            .param("""{"userId":${jwt.userId},"talked":${body.talked}}""")
            .update()
        return mapOf("talked" to body.talked)
    }

    private fun couple(
        familyId: Long,
        week: List<Row>,
        from: LocalDate,
    ): CoupleReport? {
        val members =
            jdbc
                .sql("select user_id, role from family_member where family_id = ? order by user_id")
                .param(familyId)
                .query { rs, _ -> rs.getLong(1) to rs.getString(2) }
                .list()
        if (members.size < 2) return null
        val roleOf = members.toMap()
        val parents =
            members.map { (uid, role) ->
                val rows = week.filter { it.userId == uid }
                val c = coord(rows)
                ParentSide(
                    role,
                    Roles.label(role),
                    c?.let { if (it.warmth >= it.rules) "먼저 들어 주는 편" else "먼저 정해 주는 편" },
                    c,
                    rows.count { it.childEventId != null },
                )
            }
        // 둘 다 답한 이벤트
        val both =
            week
                .filter { it.childEventId != null }
                .groupBy { it.childEventId!! }
                .filter { (_, rs) -> rs.map { it.userId }.distinct().size == 2 }
        val splitIds = both.filter { (_, rs) -> Couple.mismatch(rs[0].response, rs[1].response) }
        val reactions =
            if (splitIds.isEmpty()) {
                emptyMap()
            } else {
                jdbc
                    .sql("select id, reaction from child_event where id = any(?)")
                    .param(splitIds.keys.toTypedArray())
                    .query { rs, _ -> rs.getLong(1) to rs.getString(2) }
                    .list()
                    .toMap()
            }
        val splits =
            splitIds.entries.take(3).map { (eid, rs) ->
                Split(
                    short(rs[0].eventId?.let { e -> Catalog.events.firstOrNull { it.id == e }?.childLine } ?: "", 16),
                    rs.map { SplitAnswer(Roles.label(roleOf[it.userId]), short(it.said, 14)) },
                    reactions[eid]?.let { "“$it”" },
                )
            }
        val harmony = if (both.isEmpty()) null else (100.0 * (both.size - splitIds.size) / both.size).roundToInt()
        val question = questions[from.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR) % questions.size]
        return CoupleReport(parents, harmony, splits, question)
    }
}
