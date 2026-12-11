package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildRow
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Effects
import com.miriparent.engine.Personality
import com.miriparent.engine.Response
import com.miriparent.engine.Schedule
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit

data class ActivityView(
    val id: String,
    val name: String,
    val place: Schedule.Place,
    val cue: String = name, // "영어 학원 갈 시간", "책 읽을 시간"
)

data class BlockView(
    val id: Long,
    val weekdays: Int, // 월=1, 화=2 … 일=64
    val start: Int, // 0시부터 분
    val minutes: Int,
    val activity: ActivityView,
)

data class ScheduleView(
    val blocks: List<BlockView>,
    val activities: List<ActivityView>, // 지금 나이에 넣을 수 있는 활동
    val freeHours: Int, // 일주일 중 정한 일정 밖 깨어 있는 시간 (7~21시 기준)
)

data class BlockRequest(
    val weekdays: Int,
    val start: Int,
    val minutes: Int,
    val activity: String,
)

data class RunView(
    val first: Schedule.Outcome,
    val outcome: Schedule.Outcome,
    val line: String,
    val by: String?, // 정한 사람 (엄마·아빠)
    val mine: Boolean, // 내가 정했는지
    val reply: String?, // 거부 뒤 고른 대응
    val needsReply: Boolean, // 거부했고 아직 대응하지 않았다
)

data class NowView(
    val block: BlockView,
    val at: String, // "17:00"
    val started: Boolean, // 시작 시각이 지났는지
    val run: RunView?,
    val replies: List<Map<String, String>>, // 거부 대응 선택지 [{id, label}]
    val doing: String, // 홈 상태 문장 (가는 중, 도착, 몰래 PC방)
    val phase: Schedule.Phase = Schedule.Phase.HOME, // 아이가 지금 어디쯤인지
    val notice: String? = null, // 학원 연락처럼 나중에 드러난 일
)

data class SendRequest(
    val rest: Boolean = false, // [오늘은 쉬게]
)

data class ReplyRequest(
    val reply: Schedule.Reply,
)

/**
 * 부모가 짜는 일과표 (PRD-v2 4장): 블록을 넣고, 시간이 되면 보내고, 아이가 거부하면 대응한다.
 * 결과는 규칙 데이터(Schedule)로 정하고, 대응은 다른 응답과 같은 엔진(Effects)으로 지표에 쌓인다.
 * 블록·날짜마다 한 번만: 커플 중 먼저 정한 쪽이 적용되고, 나중 쪽은 409로 "이미 엄마가 정했어요"를 본다.
 * ponytail: 이동 중 상태, 몰래 PC방(청소년), 일과표 일관성 지표는 다음 단계
 */
@RestController
class ScheduleController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val clock: Clock,
    private val push: Push,
    private val personalities: com.miriparent.child.Personalities,
) {
    private fun now() = LocalDateTime.now(clock)

    private fun today() = now().toLocalDate()

    private fun child(
        id: Long,
        userId: Long,
    ) = repo.find(id)?.takeIf { repo.isMember(it.familyId, userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)

    private fun ageOf(c: ChildRow) = AgeClock.ageAt(ChronoUnit.DAYS.between(c.bornOn, today()).toInt().coerceAtLeast(0)).years

    private fun Schedule.Activity.view() = ActivityView(id, name, place, cue)

    private fun blocks(childId: Long): List<BlockView> =
        jdbc
            .sql("select id, weekdays, start_min, minutes, activity from schedule_block where child_id = ? and deleted_at is null order by start_min, id")
            .param(childId)
            .query { rs, _ ->
                Schedule.activity(rs.getString("activity"))?.let {
                    BlockView(rs.getLong("id"), rs.getInt("weekdays"), rs.getInt("start_min"), rs.getInt("minutes"), it.view())
                }
            }.list()
            .filterNotNull()

    private fun dayBit(day: LocalDate) = 1 shl (day.dayOfWeek.value - 1)

    private fun view(c: ChildRow): ScheduleView {
        val list = blocks(c.id)
        // 7~21시(하루 14시간) 중 일정이 차지한 시간을 뺀다
        val busy = list.sumOf { b -> Integer.bitCount(b.weekdays) * b.minutes }
        return ScheduleView(list, Schedule.allowed(ageOf(c)).map { it.view() }, ((14 * 7 * 60 - busy) / 60).coerceAtLeast(0))
    }

    @GetMapping("/children/{id}/schedule")
    fun schedule(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
    ) = view(child(id, jwt.userId))

    @PostMapping("/children/{id}/schedule")
    @Transactional
    fun add(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody req: BlockRequest,
    ): ScheduleView {
        val c = child(id, jwt.userId)
        val a =
            Schedule.allowed(ageOf(c)).firstOrNull { it.id == req.activity }
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "지금 나이에 넣을 수 없는 활동")
        if (req.weekdays !in 1..127) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "요일")
        if (req.start !in Schedule.EARLIEST..Schedule.LATEST || req.start % 30 != 0) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "시각")
        if (req.minutes !in Schedule.LENGTHS) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "길이")
        val clash =
            blocks(c.id).any { b ->
                b.weekdays and req.weekdays != 0 && req.start < b.start + b.minutes && b.start < req.start + req.minutes
            }
        if (clash) throw ResponseStatusException(HttpStatus.CONFLICT, "같은 시간에 다른 일정이 있다")
        jdbc
            .sql("insert into schedule_block (child_id, weekdays, start_min, minutes, activity, created_by) values (?, ?, ?, ?, ?, ?)")
            .param(c.id)
            .param(req.weekdays)
            .param(req.start)
            .param(req.minutes)
            .param(a.id)
            .param(jwt.userId)
            .update()
        return view(c)
    }

    @DeleteMapping("/children/{id}/schedule/{blockId}")
    fun remove(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @PathVariable blockId: Long,
    ): ScheduleView {
        val c = child(id, jwt.userId)
        jdbc
            .sql("update schedule_block set deleted_at = now() where id = ? and child_id = ? and deleted_at is null")
            .param(blockId)
            .param(c.id)
            .update()
        return view(c)
    }

    private fun roleLabel(userId: Long?): String? =
        userId?.let {
            jdbc
                .sql("select role from family_member where user_id = ?")
                .param(it)
                .query(String::class.java)
                .list()
                .firstOrNull()
                ?.let { r -> Roles.label(r) }
        }

    private fun run(
        blockId: Long,
        day: LocalDate,
        me: Long,
    ): RunView? =
        jdbc
            .sql("select * from schedule_run where block_id = ? and day = ?")
            .param(blockId)
            .param(day)
            .query { rs, _ ->
                val first = Schedule.Outcome.valueOf(rs.getString("first"))
                val reply = rs.getString("reply")
                val by = (if (reply != null) rs.getObject("replied_by") else rs.getObject("sent_by")) as Long?
                RunView(
                    first = first,
                    outcome = Schedule.Outcome.valueOf(rs.getString("outcome")),
                    line = rs.getString("line"),
                    by = roleLabel(by),
                    mine = by == me,
                    reply = reply?.let { Schedule.Reply.valueOf(it).label },
                    needsReply = first == Schedule.Outcome.REFUSED && reply == null,
                )
            }.list()
            .firstOrNull()

    /** 지금 다룰 일정: 시작 10분 전부터 끝날 때까지. 없으면 null */
    private fun current(c: ChildRow): BlockView? {
        val t = now().toLocalTime().toSecondOfDay() / 60
        val allowed = Schedule.allowed(ageOf(c)).map { it.id }.toSet() // 나이가 지나면 예전 일정은 쉰다 (놀이터는 12살까지, 성인은 없음)
        return blocks(c.id).firstOrNull { b ->
            b.activity.id in allowed &&
            b.weekdays and dayBit(today()) != 0 && t >= b.start - Schedule.NOTICE_MINUTES && t < b.start + b.minutes
        }
    }

    private fun nowView(
        c: ChildRow,
        b: BlockView,
        me: Long,
    ): NowView {
        val t = now().toLocalTime().toSecondOfDay() / 60
        val r = run(b.id, today(), me)
        val a = Schedule.activity(b.activity.id)!!
        val phase = r?.let { Schedule.phase(it.outcome, a.place, b.start, t) } ?: Schedule.Phase.HOME
        // 몰래 빠진 건 학원 연락이 오기 전까지 부모도 모른다
        val shown = r?.let { if (it.outcome == Schedule.Outcome.SNEAKED && phase != Schedule.Phase.PC) it.copy(outcome = it.first) else it }
        return NowView(
            block = b,
            at = "%02d:%02d".format(b.start / 60, b.start % 60),
            started = t >= b.start,
            run = shown,
            replies = Schedule.Reply.entries.map { mapOf("id" to it.name, "label" to it.label) },
            doing =
                when (phase) {
                    Schedule.Phase.GOING -> a.going
                    Schedule.Phase.PC -> "학원 대신 PC방에 있어요"
                    else -> a.doing
                },
            phase = phase,
            notice =
                when {
                    phase == Schedule.Phase.PC -> "학원에서 연락이 왔어요. 오늘 ${called(c.name)}가 수업에 안 왔대요."
                    // 화내며 강요를 골랐으면 아동학대 예방 안내 (PRD-v2 2-3, 대화와 같은 문구)
                    r?.reply == Schedule.Reply.FORCE.label -> com.miriparent.llm.Safety.ABUSE_NOTICE
                    else -> null
                },
        )
    }

    @GetMapping("/children/{id}/schedule/now")
    fun current(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
    ): NowView? {
        val c = child(id, jwt.userId)
        return current(c)?.let { nowView(c, it, jwt.userId) }
    }

    private fun blockOf(
        c: ChildRow,
        blockId: Long,
    ) = current(c)?.takeIf { it.id == blockId } ?: throw ResponseStatusException(HttpStatus.CONFLICT, "지금 다룰 일정이 아니다")

    private fun conflict(blockId: Long): Nothing =
        throw ResponseStatusException(HttpStatus.CONFLICT, "이미 ${roleLabel(firstActor(blockId)) ?: "가족"}가 정했어요")

    private fun firstActor(blockId: Long): Long? =
        jdbc
            .sql("select coalesce(replied_by, sent_by) from schedule_run where block_id = ? and day = ?")
            .param(blockId)
            .param(today())
            .query(Long::class.java)
            .list()
            .firstOrNull()

    /** [보내기] 또는 [오늘은 쉬게]. 블록·날짜마다 한 번만 */
    @PostMapping("/children/{id}/schedule/{blockId}/send")
    @Transactional
    fun send(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @PathVariable blockId: Long,
        @RequestBody req: SendRequest,
    ): NowView {
        val c = child(id, jwt.userId)
        val b = blockOf(c, blockId)
        val a = Schedule.activity(b.activity.id)!!
        val age = ageOf(c)
        val path = personalities.of(c)
        val first =
            if (req.rest) {
                Schedule.Outcome.SKIPPED
            } else {
                val stats = repo.latestState(c.id)?.second ?: throw ResponseStatusException(HttpStatus.CONFLICT)
                val today = blocks(c.id).count { it.weekdays and dayBit(today()) != 0 }
                Schedule.send(
                    c.seed,
                    b.id,
                    today(),
                    Schedule.refusal(stats, today, a.likes(c.temperament.current), path == Personality.Path.REBEL),
                )
            }
        val outcome =
            if ((first == Schedule.Outcome.WENT || first == Schedule.Outcome.GRUDGING) &&
                Schedule.sneaks(c.seed, b.id, today(), age, a.place, path)
            ) {
                Schedule.Outcome.SNEAKED
            } else {
                first
            }
        val saved =
            jdbc
                .sql(
                    "insert into schedule_run (block_id, day, sent_by, first, outcome, line) values (?, ?, ?, ?, ?, ?) on conflict do nothing",
                ).param(b.id)
                .param(today())
                .param(jwt.userId)
                .param(first.name)
                .param(outcome.name)
                .param(Schedule.line(first, a, age))
                .update()
        if (saved == 0) conflict(b.id)
        val who = roleLabel(jwt.userId) ?: "가족"
        val name = called(c.name)
        val text =
            when (first) {
                Schedule.Outcome.SKIPPED -> "${who}가 오늘 ${josa(a.name, "은", "는")} 쉬게 했어요."
                Schedule.Outcome.REFUSED -> "${name}가 ${josa(a.name, "을", "를")} 안 하겠대요. 어떻게 할까요?"
                else -> "${who}가 ${name}에게 ${josa(a.name, "을", "를")} 시켰어요."
            }
        push.toFamily(c.familyId, "일과표", text, mapOf("type" to "schedule", "childId" to c.id), exceptUser = jwt.userId)
        return nowView(c, b, jwt.userId)
    }

    /** 거부했을 때 대응. 대응은 W·S로 지표에 쌓인다 */
    @PostMapping("/children/{id}/schedule/{blockId}/reply")
    @Transactional
    fun reply(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @PathVariable blockId: Long,
        @RequestBody req: ReplyRequest,
    ): NowView {
        val c = child(id, jwt.userId)
        val b = blockOf(c, blockId)
        val a = Schedule.activity(b.activity.id)!!
        val age = ageOf(c)
        val r = req.reply
        val updated =
            jdbc
                .sql(
                    "update schedule_run set reply = ?, replied_by = ?, outcome = ?, line = ? where block_id = ? and day = ? and first = 'REFUSED' and reply is null",
                ).param(r.name)
                .param(jwt.userId)
                .param(r.result.name)
                .param(Schedule.reply(r, a, age, c.seed, today()))
                .param(b.id)
                .param(today())
                .update()
        if (updated == 0) conflict(b.id)
        repo.latestState(c.id)?.let { (date, stats) ->
            val care = repo.state(c.id, date)?.second ?: false
            repo.saveState(c.id, date, Effects.apply(stats, Response(r.warmth, r.structure), c.temperament.current, age), care)
        }
        return nowView(c, b, jwt.userId)
    }

    private data class Due(
        val blockId: Long,
        val activity: String,
        val start: Int,
        val childId: Long,
        val familyId: Long,
        val name: String,
    )

    /** 시작 10분 전 알림: "10분 뒤 영어 학원 갈 시간이에요. 하린이를 보낼까요?" */
    @Scheduled(cron = "0 */5 6-21 * * *", zone = "Asia/Seoul")
    fun notice() {
        val t = now().toLocalTime().toSecondOfDay() / 60
        val bit = dayBit(today())
        jdbc
            .sql(
                """
                select b.id, b.activity, b.start_min, c.id as child_id, c.family_id, c.name, c.born_on from schedule_block b join child c on c.id = b.child_id
                where c.status = 'growing' and b.deleted_at is null and b.weekdays & ? <> 0 and b.start_min between ? and ?
                  and not exists (select 1 from schedule_notice n where n.block_id = b.id and n.day = ?)
                """,
            ).param(bit)
            .param(t)
            .param(t + Schedule.NOTICE_MINUTES)
            .param(today())
            .query { rs, _ ->
                Due(rs.getLong("id"), rs.getString("activity"), rs.getInt("start_min"), rs.getLong("child_id"), rs.getLong("family_id"), rs.getString("name")) to
                    rs.getObject("born_on", LocalDate::class.java)
            }.list()
            .filter { (d, born) ->
                val age = AgeClock.ageAt(ChronoUnit.DAYS.between(born, today()).toInt().coerceAtLeast(0)).years
                Schedule.allowed(age).any { it.id == d.activity }
            }.map { it.first }
            .forEach { (blockId, activity, start, childId, familyId, name) ->
                val saved =
                    jdbc
                        .sql("insert into schedule_notice (block_id, day) values (?, ?) on conflict do nothing")
                        .param(blockId)
                        .param(today())
                        .update()
                val a = Schedule.activity(activity) ?: return@forEach
                // 알림 피로를 막는다: 가족마다 하루 일과 알림은 정해진 수까지 (홈 카드는 그대로 뜬다)
                val sentToday =
                    jdbc
                        .sql(
                            "select count(*) from schedule_notice n join schedule_block b on b.id = n.block_id join child c on c.id = b.child_id where c.family_id = ? and n.day = ?",
                        ).param(familyId)
                        .param(today())
                        .query(Int::class.java)
                        .single()
                if (saved == 1 && sentToday <= Schedule.DAILY_PUSHES) {
                    val left = start - t
                    push.toFamily(
                        familyId,
                        "일과표",
                        "${if (left > 0) "${left}분 뒤" else "지금"} ${a.cue}이에요. ${called(name)}에게 알려 줄까요?",
                        mapOf("type" to "schedule", "childId" to childId),
                    )
                }
            }
    }

    // 이름 뒤 '이' (하린 → 하린이)
    private fun called(name: String): String {
        val last = name.lastOrNull() ?: return name
        return if (last in '가'..'힣' && (last - '가') % 28 != 0) name + "이" else name
    }

    // 받침에 따라 조사 (태권도는, 영어 학원은)
    private fun josa(
        word: String,
        withFinal: String,
        without: String,
    ): String {
        val last = word.lastOrNull() ?: return word
        return word + if (last in '가'..'힣' && (last - '가') % 28 != 0) withFinal else without
    }
}
