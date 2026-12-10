package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildRow
import com.miriparent.child.ChildService
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Romance
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit

data class RomanceView(
    val id: Long,
    val partner: String, // 상대 아이 이름
    val stage: Romance.Stage,
    val line: String, // 우리 아이가 하는 말
    val since: LocalDate,
    val myConsent: Boolean?, // 우리 집 결혼 허락 (청혼 단계에서만 의미)
    val theirConsent: Boolean?,
    val weddingOn: LocalDate?,
    val wedding: WeddingView? = null, // 결혼식 카드 (결혼한 뒤)
    val meeting: String? = null, // 상견례 (청혼 단계)
)

/**
 * 결혼식 카드 (PRD-v2 3-4): 하객(두 집의 친구 가족 수), 우리 아이의 기억 카드로 쓴 축사, 결혼식 사진.
 * 사진은 두 집이 친구로 맺은 사이이고 둘 다 사진에 동의했을 때만 (실사 얼굴은 친구에게만). AI 생성 표시는 앱이 붙인다
 */
data class WeddingView(
    val guests: Int,
    val toast: String,
    val photo: String?,
)

data class ConsentRequest(
    val yes: Boolean,
)

/**
 * 성인 관계와 다음 판 (PRD-v2 3-3, 3-4). 친구 가족의 아이와 단짝이었고 둘 다 19살 이상이면 연애가 시작된다.
 * 단계는 하루 한 번 규칙(Romance)으로 넘어가고, 결혼만은 두 집이 모두 허락해야 한다.
 * 출산이 이 판의 엔딩: 지금 아이는 끝나고, 두 집은 각자 같은 손주를 0살부터 키운다.
 * ponytail: 커뮤니티 소개팅(모르는 가족과 주선), 상견례·결혼식 사진·하객은 다음 단계
 */
@RestController
class RomanceController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val children: ChildService,
    private val friends: FriendService,
    private val push: Push,
    private val clock: Clock,
    private val memory: com.miriparent.llm.Memory,
    private val faces: Faces,
) {
    private fun today() = LocalDate.now(clock)

    private fun ageOf(
        c: ChildRow,
        on: LocalDate,
    ) = AgeClock.ageAt(ChronoUnit.DAYS.between(c.bornOn, on).toInt().coerceAtLeast(0)).years

    private data class Row(
        val id: Long,
        val a: Long,
        val b: Long,
        val stage: Romance.Stage,
        val startedOn: LocalDate,
        val consentA: Boolean?,
        val consentB: Boolean?,
        val weddingOn: LocalDate?,
        val seed: Long,
    )

    private fun rows(where: String, vararg params: Any): List<Row> {
        var spec = jdbc.sql("select * from romance where $where")
        params.forEach { spec = spec.param(it) }
        return spec
            .query { rs, _ ->
                Row(
                    rs.getLong("id"),
                    rs.getLong("child_a"),
                    rs.getLong("child_b"),
                    Romance.Stage.valueOf(rs.getString("stage")),
                    rs.getObject("started_on", LocalDate::class.java),
                    rs.getObject("consent_a") as Boolean?,
                    rs.getObject("consent_b") as Boolean?,
                    rs.getObject("wedding_on", LocalDate::class.java),
                    rs.getLong("seed"),
                )
            }.list()
    }

    private fun stage(
        id: Long,
        s: Romance.Stage,
        extra: String = "",
        vararg params: Any,
    ) {
        var spec = jdbc.sql("update romance set stage = ?$extra where id = ?").param(s.name)
        params.forEach { spec = spec.param(it) }
        spec.param(id).update()
    }

    private fun tell(
        r: Row,
        s: Romance.Stage,
    ) {
        val a = repo.find(r.a) ?: return
        val b = repo.find(r.b) ?: return
        push.toFamily(a.familyId, a.name, Romance.line(s, b.name), mapOf("type" to "romance"))
        push.toFamily(b.familyId, b.name, Romance.line(s, a.name), mapOf("type" to "romance"))
    }

    /** 하루 한 번: 연애 시작 → 청혼 → (두 집 허락) 결혼 → 출산 */
    @Transactional
    fun advance(day: LocalDate? = null) {
        val on = day ?: today()
        // 1. 단짝 친구 가족의 성인 아이들 사이에서 연애가 시작된다
        jdbc
            .sql("select family_a, family_b, bond from friendship where bond >= ?")
            .param(Romance.START_BOND)
            .query { rs, _ -> Triple(rs.getLong(1), rs.getLong(2), rs.getInt(3)) }
            .list()
            .forEach { (fa, fb, bond) ->
                val ca = friends.childOf(fa)?.takeIf { it.status == "growing" } ?: return@forEach
                val cb = friends.childOf(fb)?.takeIf { it.status == "growing" } ?: return@forEach
                if (!Romance.canStart(ageOf(ca, on), ageOf(cb, on), bond)) return@forEach
                start(ca, cb, on)
            }
        rows("stage in ('DATING', 'PROPOSED', 'MARRIED')").forEach { r ->
            val a = repo.find(r.a) ?: return@forEach
            val b = repo.find(r.b) ?: return@forEach
            // 한쪽이 다시 키우기·커플 해제로 멈췄으면 이 관계도 멈춘다
            if (a.status != "growing" || b.status != "growing") {
                stage(r.id, Romance.Stage.DECLINED)
                return@forEach
            }
            when (r.stage) {
                // 2. 오래 만났고 둘 다 결혼할 나이면 청혼
                Romance.Stage.DATING ->
                    if (Romance.canPropose(ageOf(a, on), ageOf(b, on), ChronoUnit.DAYS.between(r.startedOn, on))) {
                        stage(r.id, Romance.Stage.PROPOSED)
                        tell(r, Romance.Stage.PROPOSED)
                    }
                // 4. 신혼 뒤 출산: 이 판의 엔딩, 두 집이 각자 손주를 키운다
                Romance.Stage.MARRIED ->
                    if (r.weddingOn != null && ChronoUnit.DAYS.between(r.weddingOn, on) >= Romance.BIRTH_AFTER_DAYS) born(r, a, b, on)
                else -> Unit
            }
        }
    }

    /** 연애 시작 (친구 가족 단짝, 또는 소개팅 수락). 둘 중 누구라도 이미 만나는 사람이 있으면 false */
    fun start(
        ca: ChildRow,
        cb: ChildRow,
        day: LocalDate? = null, // 기본값을 여기서 계산하면 트랜잭션 프록시 위라 clock이 비어 있다
    ): Boolean {
        val on = day ?: today()
        if (ageOf(ca, on) < Romance.MIN_AGE || ageOf(cb, on) < Romance.MIN_AGE) return false
        val busy = rows("(child_a in (?, ?) or child_b in (?, ?)) and stage <> 'DECLINED'", ca.id, cb.id, ca.id, cb.id)
        if (busy.isNotEmpty()) return false
        val (x, y) = if (ca.id < cb.id) ca to cb else cb to ca
        val saved =
            jdbc
                .sql("insert into romance (child_a, child_b, stage, started_on, seed) values (?, ?, 'DATING', ?, ?) on conflict do nothing")
                .param(x.id)
                .param(y.id)
                .param(on)
                .param(x.seed xor (y.seed * 31))
                .update()
        if (saved == 1) tell(rows("child_a = ? and child_b = ?", x.id, y.id).first(), Romance.Stage.DATING)
        return saved == 1
    }

    private fun generation(childId: Long): Int =
        jdbc
            .sql("select generation from lineage where child_id = ?")
            .param(childId)
            .query(Int::class.java)
            .list()
            .firstOrNull() ?: 1

    private fun born(
        r: Row,
        a: ChildRow,
        b: ChildRow,
        on: LocalDate,
    ) {
        stage(r.id, Romance.Stage.BORN, ", born_on = ?", on)
        val name = Romance.grandchildName(r.seed)
        val gen = maxOf(generation(a.id), generation(b.id)) + 1
        for (c in listOf(a, b)) {
            jdbc.sql("update child set status = 'ended' where id = ?").param(c.id).update()
            // 같은 시드, 같은 두 부모(우리 아이와 배우자)의 기질 → 두 집에서 같은 손주가 태어난다
            val baby = children.createFrom(c.familyId, name, r.seed, a.temperament.current, b.temperament.current)
            jdbc
                .sql("insert into lineage (child_id, parent_a, parent_b, generation) values (?, ?, ?, ?)")
                .param(baby)
                .param(a.id)
                .param(b.id)
                .param(gen)
                .update()
            children.morning(baby)
        }
        tell(r, Romance.Stage.BORN)
    }

    @Scheduled(cron = "0 10 5 * * *", zone = "Asia/Seoul")
    fun nightly() = advance()

    private fun mine(userId: Long): Pair<ChildRow, Row>? {
        val child = friends.childOf(friends.familyOf(userId)) ?: return null
        val r = rows("(child_a = ? or child_b = ?) and stage <> 'DECLINED' order by id desc", child.id, child.id).firstOrNull() ?: return null
        return child to r
    }

    @GetMapping("/romance")
    fun view(
        @AuthenticationPrincipal jwt: Jwt,
    ): RomanceView? {
        val (child, r) = mine(jwt.userId) ?: return null
        val partner = repo.find(if (r.a == child.id) r.b else r.a) ?: return null
        val meA = r.a == child.id
        return RomanceView(
            id = r.id,
            partner = partner.name,
            stage = r.stage,
            line = Romance.line(r.stage, partner.name),
            since = r.startedOn,
            myConsent = if (meA) r.consentA else r.consentB,
            theirConsent = if (meA) r.consentB else r.consentA,
            weddingOn = r.weddingOn,
            wedding = if (r.stage == Romance.Stage.MARRIED || r.stage == Romance.Stage.BORN) wedding(child, partner, r) else null,
            meeting = if (r.stage == Romance.Stage.PROPOSED) Romance.meeting(styleOf(child), styleOf(partner)) else null,
        )
    }

    /** 이 아이를 키우며 답한 평균 W·S로 본 양육 성향 */
    private fun styleOf(c: ChildRow): String {
        val (w, s) =
            jdbc
                .sql("select coalesce(avg(warmth), 0), coalesce(avg(structure), 0) from interaction where child_id = ?")
                .param(c.id)
                .query { rs, _ -> rs.getDouble(1) to rs.getDouble(2) }
                .single()
        return Romance.style(w, s)
    }

    private fun josa(
        w: String,
        withFinal: String,
        without: String,
    ): String = w + if (w.lastOrNull()?.let { it in '가'..'힣' && (it - '가') % 28 != 0 } == true) withFinal else without

    private fun wedding(
        me: ChildRow,
        partner: ChildRow,
        r: Row,
    ): WeddingView {
        val families = listOf(me.familyId, partner.familyId)
        val guests =
            jdbc
                .sql("select count(*) from friendship where (family_a in (?, ?) or family_b in (?, ?)) and not (family_a in (?, ?) and family_b in (?, ?))")
                .apply { repeat(4) { families.forEach { f -> param(f) } } }
                .query(Int::class.java)
                .single()
        // 축사는 우리 아이의 기억 카드로만 쓴다 (상대 집의 기록은 상대 집 것)
        val card = memory.view(me.id).cards.firstOrNull()
        val toast =
            card?.let { "어릴 때 ${josa(me.name, "은", "는")} 이랬대요. \"$it\" 그 아이가 오늘 ${josa(partner.name, "과", "와")} 가족이 됐어요." }
                ?: "${josa(me.name, "과", "와")} ${josa(partner.name, "이", "가")} 오늘 가족이 됐어요."
        val (a, b) = if (me.familyId < partner.familyId) me.familyId to partner.familyId else partner.familyId to me.familyId
        val friendsWith =
            jdbc
                .sql("select exists(select 1 from friendship where family_a = ? and family_b = ?)")
                .param(a)
                .param(b)
                .query(Boolean::class.java)
                .single()
        val on = r.weddingOn ?: today()
        val photo =
            if (friendsWith && faces.has(me.familyId) && faces.has(partner.familyId)) {
                com.miriparent.image.FaceArt.dataUri(
                    com.miriparent.image.FaceArt.together(me.seed, ageOf(me, on).coerceAtMost(18), partner.seed, ageOf(partner, on).coerceAtMost(18), true),
                )
            } else {
                null
            }
        return WeddingView(guests, toast, photo)
    }

    /** 결혼 허락: 두 집이 모두 허락하면 그날 결혼식, 한 집이라도 반대하면 없던 일이 된다 */
    @PostMapping("/romance/{id}/consent")
    @Transactional
    fun consent(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody req: ConsentRequest,
    ): RomanceView? {
        val (child, r) = mine(jwt.userId)?.takeIf { it.second.id == id } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (r.stage != Romance.Stage.PROPOSED) throw ResponseStatusException(HttpStatus.CONFLICT, "청혼 단계가 아니다")
        val partner = repo.find(if (r.a == child.id) r.b else r.a)
        if (partner?.status != "growing") throw ResponseStatusException(HttpStatus.CONFLICT, "상대가 더 이상 자라지 않는다")
        val col = if (r.a == child.id) "consent_a" else "consent_b"
        val saved =
            jdbc
                .sql("update romance set $col = ? where id = ? and $col is null")
                .param(req.yes)
                .param(id)
                .update()
        if (saved == 0) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 정했다") // 커플 중 먼저 정한 사람
        val now = rows("id = ?", id).first()
        when {
            now.consentA == false || now.consentB == false -> {
                stage(id, Romance.Stage.DECLINED)
                tell(now, Romance.Stage.DECLINED)
            }
            now.consentA == true && now.consentB == true -> {
                stage(id, Romance.Stage.MARRIED, ", wedding_on = ?", today())
                tell(now, Romance.Stage.MARRIED)
            }
        }
        return view(jwt)
    }
}
