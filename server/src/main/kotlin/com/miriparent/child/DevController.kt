package com.miriparent.child

import com.miriparent.engine.AgeClock
import com.miriparent.engine.Catalog
import com.miriparent.engine.Policies
import com.miriparent.engine.Simulator
import com.miriparent.engine.Temperament
import com.miriparent.engine.inherit
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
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
class DevController {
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
