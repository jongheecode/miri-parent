package com.miriparent.child

import com.miriparent.auth.userId
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Catalog
import com.miriparent.engine.Policies
import com.miriparent.engine.Simulator
import com.miriparent.engine.Temperament
import com.miriparent.engine.inherit
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import kotlin.math.roundToInt

data class SimulateRequest(
    val parent1: Temperament,
    val parent2: Temperament? = null,
    val seed: Long = 1,
    val policy: String = "RANDOM",
    val days: Int = AgeClock.firstDayOfAge(6),
)

/** 개발자용 배속 모드. 0~6세(196일)를 DB 없이 한 번에 돌려 1주 단위로 보여 준다 (miri.dev-tools=true일 때만) */
@RestController
@ConditionalOnProperty("miri.dev-tools", havingValue = "true")
class DevController(
    private val jdbc: org.springframework.jdbc.core.simple.JdbcClient,
    private val children: ChildService,
    private val jobs: Jobs,
    private val friends: com.miriparent.api.FriendService,
    private val repo: ChildRepository,
    private val clock: java.time.Clock,
) {
    /** 새벽 작업을 기다리지 않고 친구 가족들의 공동 사건을 바로 배정한다. 개발 전용 */
    @PostMapping("/dev/shared/schedule")
    fun scheduleShared(): Map<String, Int> = mapOf("opened" to friends.schedule())

    /**
     * 하루 루프를 기다리지 않고 돌려 보기: 이 아이의 모든 날짜를 하루 앞당긴 뒤(= 하루가 지난 것과 같다)
     * 새벽 갱신과 아침 이벤트를 바로 돌린다. 개발 전용.
     */
    @PostMapping("/dev/children/{id}/next-day")
    @org.springframework.transaction.annotation.Transactional
    fun nextDay(
        @AuthenticationPrincipal jwt: Jwt,
        @org.springframework.web.bind.annotation.PathVariable id: Long,
    ): Map<String, Any?> {
        mine(jwt, id)
        return advance(id)
    }

    /**
     * 시험용 '한 살 올리기': 다음 생일 전날로 태어난 날을 당긴 뒤 하루를 넘긴다 (생일 날의 갱신·장소 해금·이벤트가 그대로 돈다).
     * 건너뛴 날의 상태 기록은 없다. 17살이면 18살이 되어 엔딩으로 간다
     */
    @PostMapping("/dev/children/{id}/grow")
    @org.springframework.transaction.annotation.Transactional
    fun grow(
        @AuthenticationPrincipal jwt: Jwt,
        @org.springframework.web.bind.annotation.PathVariable id: Long,
    ): Map<String, Any?> {
        val child = mine(jwt, id)
        val days =
            java.time.temporal.ChronoUnit.DAYS
                .between(child.bornOn, java.time.LocalDate.now(clock))
                .toInt()
                .coerceAtLeast(0)
        val age = AgeClock.ageAt(days)
        if (age.ended) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 ${com.miriparent.engine.AgeClock.MAX_AGE}살이다")
        val skip = AgeClock.firstDayOfAge(age.years + 1) - days - 1
        jdbc
            // 건너뛴 시간은 '답하지 않은 날'로 치지 않는다 (시험 중에 할머니 댁으로 가지 않게)
            .sql("update child set born_on = born_on - ?, last_response_on = ? where id = ?")
            .param(skip)
            .param(java.time.LocalDate.now(clock))
            .param(id)
            .update()
        return advance(id)
    }

    /** 링크로 들어온 다른 사람이 남의 아이를 움직이지 못하게 */
    private fun mine(
        jwt: Jwt,
        id: Long,
    ): ChildRow = repo.find(id)?.takeIf { repo.isMember(it.familyId, jwt.userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)

    private fun advance(id: Long): Map<String, Any?> {
        listOf(
            "update child set born_on = born_on - 1, last_response_on = last_response_on - 1 where id = ?",
            // (child_id, date)가 unique라 한 번에 -1 하면 중간에 겹친다: 멀리 보냈다가 돌아온다
            "update child_state set date = date + 100000 where child_id = ?",
            "update child_state set date = date - 100001 where child_id = ?",
            "update child_event set date = date + 100000 where child_id = ?",
            "update child_event set date = date - 100001 where child_id = ?",
            "update child_place set opened_on = opened_on - 1 where child_id = ?",
        ).forEach { jdbc.sql(it).param(id).update() }
        children.dailyTick(id)
        jobs.morningWithPush(id)
        return mapOf("ok" to true)
    }

    @PostMapping("/dev/simulate")
    fun simulate(
        @RequestBody req: SimulateRequest,
    ): Map<String, Any> {
        val policy =
            when (req.policy) {
                "WARMEST" -> Policies.WARMEST
                "STRICTEST" -> Policies.STRICTEST
                "NEVER" -> Policies.NEVER
                else -> Policies.RANDOM
            }
        val born = inherit(req.parent1, req.parent2, req.seed)
        val days = Simulator(Catalog.events, Catalog.places).run(born.temperament, req.seed, req.days.coerceIn(1, 490), policy)
        return mapOf(
            "born" to born.temperament,
            "source" to born.source,
            "weeks" to
                days.filter { it.day % 7 == 6 || it == days.last() }.map { d ->
                    mapOf(
                        "day" to d.day,
                        "age" to d.age.years,
                        "stage" to d.age.stage,
                        "stats" to d.stats.values.mapValues { it.value.roundToInt() },
                        "temperament" to d.temperament,
                        "grandparentCare" to d.grandparentCare,
                    )
                },
            "events" to days.mapNotNull { it.eventId }.groupingBy { it }.eachCount(),
        )
    }
}
