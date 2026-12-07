package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildRow
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Shared
import com.miriparent.engine.SharedEventDef
import com.miriparent.image.FaceArt
import com.miriparent.llm.Memory
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.security.SecureRandom
import java.sql.Timestamp
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.SplittableRandom

data class FriendView(
    val familyId: Long,
    val childId: Long,
    val name: String,
    val ageYears: Int,
    val bond: Int,
    val level: String, // AWKWARD | ACQUAINTANCE | FRIEND | BEST
    val classmates: Boolean, // 같은 주에 태어났으면 같은 반, 아니면 동네 형·동생
    val face: String? = null, // 친구 아이 얼굴 사진. 친구로 맺은 가족에게만 보인다 (기획서 '소셜')
)

data class SharedView(
    val id: Long,
    val title: String,
    val facts: String,
    val line: String, // 내 아이의 해명
    val friendName: String,
    val friendFamilyId: Long,
    val choices: List<String>,
    val myPick: Int?,
    val friendPicked: Boolean,
    val deadline: Instant,
    val result: SharedResult?,
)

data class SharedResult(
    val title: String,
    val myChoice: String,
    val friendChoice: String,
    val friendAuto: Boolean, // 친구네가 시간 안에 못 골라 양육 좌표로 대신 골랐다
    val friendship: Int,
    val trust: Int,
    val chat: List<String>,
    val bondBefore: Int,
    val bondAfter: Int,
    val stats: List<Int>?, // 선택 통계(%) — 응답이 100건 미만이면 숨긴다
    val photo: String? = null, // 우정 사진: 두 집 모두 사진을 올렸을 때만 (기획서: 두 집 동의)
)

data class FriendJoinRequest(
    val code: String,
)

data class SharedPickRequest(
    val choice: Int,
)

/**
 * V2 소셜 1단계 (기획서 '소셜', '친구와 함께 푸는 스토리'): 초대 코드로 만난 아는 가족끼리 친구가 되고,
 * 공동 사건이 두 집에 각자의 아이 시점으로 도착한다. 결과는 규칙 데이터(Shared)만으로 정한다.
 * ponytail: 우정 사진(실사)은 아이 얼굴 생성이 연결되면 붙인다. 학부모 단톡·모르는 가족과의 반 배정은 소셜 2단계
 */
@Service
class FriendService(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val memory: Memory,
    private val push: Push,
    private val clock: Clock,
    private val faces: Faces,
    txManager: org.springframework.transaction.PlatformTransactionManager,
) {
    private val tx =
        org.springframework.transaction.support
            .TransactionTemplate(txManager)

    companion object {
        private const val ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        private val random = SecureRandom()
        const val STATS_MIN = 100 // 기획서: 응답 100명 미만이면 선택 통계를 숨긴다
        const val INVITE_DAYS = 7L // 친구 초대 코드는 7일 동안 쓸 수 있다
    }

    private fun today() = LocalDate.now(clock)

    fun familyOf(userId: Long): Long =
        jdbc
            .sql("select family_id from family_member where user_id = ?")
            .param(userId)
            .query(Long::class.java)
            .optional()
            .orElseThrow { ResponseStatusException(HttpStatus.CONFLICT, "가족이 먼저 필요하다") }

    fun childOf(familyId: Long): ChildRow? =
        jdbc
            .sql("select id from child where family_id = ? order by id desc limit 1")
            .param(familyId)
            .query(Long::class.java)
            .optional()
            .orElse(null)
            ?.let { repo.find(it) }

    private fun age(c: ChildRow) =
        AgeClock
            .ageAt(
                ChronoUnit.DAYS
                    .between(c.bornOn, today())
                    .toInt()
                    .coerceAtLeast(0),
            ).years

    private fun pair(
        a: Long,
        b: Long,
    ) = if (a < b) a to b else b to a

    fun invite(familyId: Long): String {
        jdbc.sql("delete from friend_invite where family_id = ?").param(familyId).update()
        repeat(5) {
            val code = (1..6).map { ALPHABET[random.nextInt(ALPHABET.length)] }.joinToString("")
            val saved =
                jdbc
                    .sql("insert into friend_invite (code, family_id) values (?, ?) on conflict do nothing")
                    .param(code)
                    .param(familyId)
                    .update()
            if (saved == 1) return code // 다른 집 코드와 겹치면 다시 만든다
        }
        throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "코드를 만들지 못했다")
    }

    @Transactional
    fun join(
        familyId: Long,
        code: String,
    ): Long {
        val other =
            jdbc
                .sql("select family_id from friend_invite where code = ? and created_at > ?")
                .param(code.trim().uppercase())
                .param(Timestamp.from(clock.instant().minusSeconds(INVITE_DAYS * 86400)))
                .query(Long::class.java)
                .optional()
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "없는 코드") }
        if (other == familyId) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "우리 집 코드")
        val (a, b) = pair(familyId, other)
        jdbc
            .sql("insert into friendship (family_a, family_b, bond) values (?, ?, ?) on conflict do nothing")
            .param(a)
            .param(b)
            .param(Shared.BOND_START)
            .update()
        jdbc.sql("delete from friend_invite where code = ?").param(code.trim().uppercase()).update()
        return other
    }

    fun friends(familyId: Long): List<FriendView> {
        val mine = childOf(familyId)
        return jdbc
            .sql("select family_a, family_b, bond from friendship where family_a = ? or family_b = ?")
            .param(familyId)
            .param(familyId)
            .query { rs, _ -> Triple(rs.getLong(1), rs.getLong(2), rs.getInt(3)) }
            .list()
            .mapNotNull { (a, b, bond) ->
                val otherFamily = if (a == familyId) b else a
                val c = childOf(otherFamily) ?: return@mapNotNull null
                FriendView(
                    otherFamily,
                    c.id,
                    c.name,
                    age(c),
                    bond,
                    Shared.level(bond).name,
                    mine != null && kotlin.math.abs(ChronoUnit.DAYS.between(mine.bornOn, c.bornOn)) < 7,
                    faces.of(c, age(c)),
                )
            }
    }

    private fun active(c: ChildRow?) = c != null && c.status == "growing" && (c.pausedUntil == null || today().isAfter(c.pausedUntil))

    /**
     * 새벽 작업: 친구 가족마다 사이에 맞는 간격이 지났고 두 아이 나이에 맞는 사건이 있으면 하나 연다.
     * 한 가족에 열린 사건은 하나만 둔다(친구네가 여럿이어도 화면에서 놓치지 않게). 쌍마다 따로 저장되고, 알림은 pushDue가
     * 각자 고른 시간에 보낸다
     */
    fun schedule(): Int {
        val pairs =
            jdbc
                .sql("select family_a, family_b, bond from friendship")
                .query { rs, _ -> Triple(rs.getLong(1), rs.getLong(2), rs.getInt(3)) }
                .list()
        var opened = 0
        pairs.forEach { (a, b, bond) ->
            val ca = childOf(a)
            val cb = childOf(b)
            if (!active(ca) || !active(cb)) return@forEach
            val busy =
                jdbc
                    .sql(
                        "select exists(select 1 from shared_event where resolved_at is null and (family_a in (?, ?) or family_b in (?, ?)))",
                    ).params(a, b, a, b)
                    .query(Boolean::class.java)
                    .single()
            if (busy) return@forEach
            val last =
                jdbc
                    .sql(
                        "select date, resolved_at is null from shared_event where family_a = ? and family_b = ? order by date desc limit 1",
                    ).param(a)
                    .param(b)
                    .query { rs, _ -> rs.getObject(1, LocalDate::class.java) to rs.getBoolean(2) }
                    .optional()
                    .orElse(null)
            if (last != null &&
                (last.second || ChronoUnit.DAYS.between(last.first, today()) < Shared.intervalDays(Shared.level(bond)))
            ) {
                return@forEach
            }
            val ageA = age(ca!!)
            val ageB = age(cb!!)
            val pool = Shared.events.filter { ageA in it.minAge..it.maxAge && ageB in it.minAge..it.maxAge }
            if (pool.isEmpty()) return@forEach
            val def = pool[SplittableRandom(a * 31 + b + today().toEpochDay()).nextInt(pool.size)]
            jdbc
                .sql("insert into shared_event (event_id, family_a, family_b, date, deadline) values (?, ?, ?, ?, ?)")
                .param(def.id)
                .param(a)
                .param(b)
                .param(today())
                .param(Timestamp.from(clock.instant().plusSeconds(Shared.DEADLINE_HOURS * 3600)))
                .update()
            opened++
        }
        return opened
    }

    private data class Row(
        val id: Long,
        val def: SharedEventDef?, // 규칙 데이터에서 사라진 사건이면 null (마감 처리에서 닫는다)
        val familyA: Long,
        val familyB: Long,
        val deadline: Instant,
        val pickA: Int?,
        val pickB: Int?,
        val autoA: Boolean,
        val autoB: Boolean,
        val resolved: Boolean,
        val bondBefore: Int?,
        val bondAfter: Int?,
        val date: LocalDate, // 사건이 열린 날
    )

    private fun row(
        where: String,
        vararg params: Any,
    ): Row? =
        jdbc
            .sql("select * from shared_event where $where")
            .params(*params)
            .query { rs, _ ->
                Row(
                    rs.getLong("id"),
                    Shared.events.firstOrNull { it.id == rs.getString("event_id") },
                    rs.getLong("family_a"),
                    rs.getLong("family_b"),
                    rs.getTimestamp("deadline").toInstant(),
                    rs.getObject("pick_a") as Int?,
                    rs.getObject("pick_b") as Int?,
                    rs.getBoolean("auto_a"),
                    rs.getBoolean("auto_b"),
                    rs.getTimestamp("resolved_at") != null,
                    rs.getObject("bond_before") as Int?,
                    rs.getObject("bond_after") as Int?,
                    rs.getObject("date", LocalDate::class.java),
                )
            }.list()
            .firstOrNull()

    fun pick(
        familyId: Long,
        sharedId: Long,
        choice: Int,
    ): SharedView {
        val r = row("id = ?", sharedId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val side =
            when (familyId) {
                r.familyA -> "a"
                r.familyB -> "b"
                else -> throw ResponseStatusException(HttpStatus.NOT_FOUND)
            }
        val def = r.def ?: throw ResponseStatusException(HttpStatus.GONE, "없어진 사건")
        if (r.resolved) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 끝난 사건")
        // 마감이 지났으면 고르기 대신 마감 처리(대신 고르기)로 끝낸다: 화면이 안내한 대로
        if (clock.instant().isAfter(r.deadline)) {
            settleOne(sharedId)
            return view(familyId, sharedId)!!
        }
        if (choice !in def.choices.indices) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "없는 선택지")
        val saved =
            jdbc
                .sql("update shared_event set pick_$side = ? where id = ? and pick_$side is null and resolved_at is null")
                .param(choice)
                .param(sharedId)
                .update()
        if (saved == 0) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 골랐다")
        if (!resolve(sharedId)) {
            val otherFamily = if (side == "a") r.familyB else r.familyA
            val me = childOf(familyId)
            push.toFamily(
                otherFamily,
                "두 집 공동 사건",
                "${ReportController.called(me?.name ?: "")}네가 먼저 골랐어요",
                mapOf("screen" to "friends"),
            )
        }
        return view(familyId, sharedId)!!
    }

    /** 이 시간에 알림을 받기로 했고, 우리 집 선택을 기다리는 공동 사건이 있는 사람 (사용자, 사건 제목) */
    fun dueShared(hour: Int): List<Pair<Long, String>> =
        jdbc
            .sql(
                """
                select u.id, e.event_id from shared_event e
                join family_member m on (m.family_id = e.family_a and e.pick_a is null) or (m.family_id = e.family_b and e.pick_b is null)
                join users u on u.id = m.user_id
                where e.resolved_at is null and u.push_hour = ?
                """,
            ).param(hour)
            .query { rs, _ -> rs.getLong(1) to (Shared.events.firstOrNull { it.id == rs.getString(2) }?.title ?: "두 집 공동 사건") }
            .list()

    /** 양육 좌표: 최근 2주 응답의 평균 W·S, 없으면 양육관 설문, 그것도 없으면 (1, 0) */
    private fun coord(familyId: Long): Pair<Double, Double> {
        val recent =
            jdbc
                .sql(
                    """
                    select avg(i.warmth), avg(i.structure) from interaction i join child c on c.id = i.child_id
                    where c.family_id = ? and i.created_at >= ?
                    """,
                ).param(familyId)
                .param(Timestamp.from(clock.instant().minusSeconds(14 * 86400L)))
                .query { rs, _ -> (rs.getObject(1) as Number?)?.toDouble() to (rs.getObject(2) as Number?)?.toDouble() }
                .single()
        if (recent.first != null) return recent.first!! to recent.second!!
        val survey =
            jdbc
                .sql(
                    """
                    select avg(t.parenting_w), avg(t.parenting_s) from trait_profile t
                    join family_member m on m.user_id = t.user_id where m.family_id = ? and t.parenting_w is not null
                    """,
                ).param(familyId)
                .query { rs, _ -> (rs.getObject(1) as Number?)?.toDouble() to (rs.getObject(2) as Number?)?.toDouble() }
                .single()
        return (survey.first ?: 1.0) to (survey.second ?: 0.0)
    }

    /** 매시: 마감이 지난 사건은 못 고른 집 대신 양육 좌표로 골라 끝낸다. 사건마다 따로 처리해 하나가 실패해도 나머지는 끝난다 */
    fun settle(now: Instant = clock.instant()): Int {
        val ids =
            jdbc
                .sql("select id from shared_event where resolved_at is null and deadline < ?")
                .param(Timestamp.from(now))
                .query(Long::class.java)
                .list()
                .filterNotNull()
        var done = 0
        ids.forEach { id ->
            runCatching { settleOne(id) }
                .onSuccess { done++ }
                .onFailure { LoggerFactory.getLogger(javaClass).error("공동 사건 마감 실패: $id", it) }
        }
        return done
    }

    private fun settleOne(id: Long) {
        val r = row("id = ?", id) ?: return
        val def = r.def
        if (def == null) {
            jdbc.sql("update shared_event set resolved_at = now() where id = ? and resolved_at is null").param(id).update()
            return
        }
        listOf(Triple("a", r.pickA, r.familyA), Triple("b", r.pickB, r.familyB)).forEach { (side, pick, family) ->
            if (pick != null) return@forEach
            val (w, s) = coord(family)
            jdbc
                .sql("update shared_event set pick_$side = ?, auto_$side = true where id = ? and pick_$side is null")
                .param(Shared.autoPick(def, w, s))
                .param(id)
                .update()
        }
        resolve(id)
    }

    /**
     * 두 선택의 조합으로 결과를 정해 두 아이의 상태·우정·기억에 남긴다. 둘 다 골랐고 아직 안 끝난 사건만 한 번 반영한다
     * (마감 처리와 마지막 고르기가 겹쳐도 두 번 반영되지 않게). 반영했으면 true
     */
    private fun resolve(id: Long): Boolean = tx.execute { resolveInTx(id) } == true

    private fun resolveInTx(id: Long): Boolean {
        val claimed =
            jdbc
                .sql(
                    "update shared_event set resolved_at = now() where id = ? and resolved_at is null and pick_a is not null and pick_b is not null",
                ).param(id)
                .update()
        if (claimed == 0) return false
        val r = row("id = ?", id)!!
        val def = r.def ?: return true
        val a = r.pickA!!
        val b = r.pickB!!
        val ca = childOf(r.familyA)
        val cb = childOf(r.familyB)
        val bond =
            jdbc
                .sql("select bond from friendship where family_a = ? and family_b = ?")
                .param(r.familyA)
                .param(r.familyB)
                .query(Int::class.java)
                .optional()
                .orElse(Shared.BOND_START)
        val outA = Shared.outcome(def, a, b)
        val after = Shared.bondAfter(bond, outA)
        jdbc
            .sql("update friendship set bond = ? where family_a = ? and family_b = ?")
            .param(after)
            .param(r.familyA)
            .param(r.familyB)
            .update()
        listOf(Triple(ca, a, b), Triple(cb, b, a)).forEach { (child, mine, theirs) ->
            if (child == null || child.status != "growing") return@forEach
            val out = Shared.outcome(def, mine, theirs)
            val (date, stats) = repo.latestState(child.id) ?: return@forEach
            val next = Shared.apply(stats, def.choices[mine], out, child.temperament.current, age(child))
            repo.saveState(child.id, date, next, grandparentCare = repo.state(child.id, date)?.second ?: false)
            val friend = if (child == ca) cb else ca
            val title = Shared.fill(out.title, ReportController.called(child.name), ReportController.called(friend?.name ?: ""))
            memory.card(child.id, "${today()} 친구와: ${def.title} → $title", 3)
        }
        jdbc
            .sql("update shared_event set bond_before = ?, bond_after = ? where id = ?")
            .param(bond)
            .param(after)
            .param(id)
            .update()
        return true
    }

    /** 고른 답 비율(%) — 같은 사건을 끝낸 응답이 100건 미만이면 null */
    private fun stats(def: SharedEventDef): List<Int>? {
        val counts = IntArray(def.choices.size)
        jdbc
            .sql(
                "select pick_a, pick_b, auto_a, auto_b from shared_event where event_id = ? and resolved_at is not null",
            ).param(def.id)
            .query { rs, _ ->
                if (!rs.getBoolean(3)) counts[rs.getInt(1)]++
                if (!rs.getBoolean(4)) counts[rs.getInt(2)]++
            }.list()
        val total = counts.sum()
        if (total < STATS_MIN) return null
        return counts.map { (100.0 * it / total).let(Math::round).toInt() }
    }

    /** 그날 두 아이의 나이로 그린다 (나중에 다시 열어도 그날 사진 그대로) */
    private fun photo(
        me: ChildRow?,
        friend: ChildRow?,
        date: LocalDate,
        close: Boolean,
    ): String? {
        if (me == null || friend == null || !faces.has(me.familyId) || !faces.has(friend.familyId)) return null
        // 다시 키우기로 새 아이가 됐으면 그 전 아이의 사건이다. 지금 아이 얼굴로 그리지 않는다
        if (date.isBefore(repo.firstDay(me)) || date.isBefore(repo.firstDay(friend))) return null
        val ageOn = { c: ChildRow ->
            AgeClock
                .ageAt(
                    ChronoUnit.DAYS
                        .between(c.bornOn, date)
                        .toInt()
                        .coerceAtLeast(0),
                ).years
        }
        return FaceArt.dataUri(FaceArt.together(me.seed, ageOn(me), friend.seed, ageOn(friend), close))
    }

    fun view(
        familyId: Long,
        sharedId: Long? = null,
    ): SharedView? {
        val r =
            if (sharedId != null) {
                row("id = ?", sharedId)
            } else {
                // 열려 있는 사건, 없으면 최근 3일 안에 끝난 사건
                row(
                    "(family_a = ? or family_b = ?) and (resolved_at is null or date >= ?) order by resolved_at is null desc, date desc, id desc limit 1",
                    familyId,
                    familyId,
                    today().minusDays(3),
                )
            } ?: return null
        val def = r.def ?: return null
        val isA = familyId == r.familyA
        if (!isA && familyId != r.familyB) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val me = childOf(familyId)
        val friend = childOf(if (isA) r.familyB else r.familyA)
        val meName = ReportController.called(me?.name ?: "")
        val friendName = ReportController.called(friend?.name ?: "")
        val fill = { s: String -> Shared.fill(s, meName, friendName) }
        val mine = if (isA) r.pickA else r.pickB
        val theirs = if (isA) r.pickB else r.pickA
        val result =
            if (r.resolved && mine != null && theirs != null) {
                val out = Shared.outcome(def, mine, theirs)
                val bondBefore = r.bondBefore ?: Shared.BOND_START
                SharedResult(
                    fill(out.title),
                    fill(def.choices[mine].label),
                    Shared.fill(def.choices[theirs].label, friendName, meName),
                    if (isA) r.autoB else r.autoA,
                    out.friendship,
                    out.trust,
                    out.chat.map(fill),
                    bondBefore,
                    r.bondAfter ?: bondBefore,
                    stats(def),
                    photo(me, friend, r.date, out.friendship > 0),
                )
            } else {
                null
            }
        return SharedView(
            r.id,
            def.title,
            fill(def.facts),
            fill(def.line),
            friendName,
            if (isA) r.familyB else r.familyA,
            def.choices.map { fill(it.label) },
            mine,
            theirs != null,
            r.deadline,
            result,
        )
    }
}

@RestController
class FriendController(
    private val friends: FriendService,
) {
    @PostMapping("/friends/invite")
    fun invite(
        @AuthenticationPrincipal jwt: Jwt,
    ): Map<String, String> = mapOf("code" to friends.invite(friends.familyOf(jwt.userId)))

    @PostMapping("/friends/join")
    fun join(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: FriendJoinRequest,
    ): List<FriendView> {
        val fid = friends.familyOf(jwt.userId)
        friends.join(fid, body.code)
        return friends.friends(fid)
    }

    @GetMapping("/friends")
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
    ): List<FriendView> = friends.friends(friends.familyOf(jwt.userId))

    /** 지금 열린 공동 사건 (없으면 최근 3일 안에 끝난 것). 없으면 204 */
    @GetMapping("/shared-events/current")
    fun current(
        @AuthenticationPrincipal jwt: Jwt,
    ): org.springframework.http.ResponseEntity<SharedView> =
        friends.view(friends.familyOf(jwt.userId))?.let {
            org.springframework.http.ResponseEntity
                .ok(it)
        }
            ?: org.springframework.http.ResponseEntity
                .noContent()
                .build()

    @PostMapping("/shared-events/{id}/pick")
    fun pick(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody body: SharedPickRequest,
    ): SharedView = friends.pick(friends.familyOf(jwt.userId), id, body.choice)
}
