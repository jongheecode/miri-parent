package com.miriparent.engine

import java.util.SplittableRandom
import java.util.random.RandomGenerator

enum class EventType { DAILY, MILESTONE, CRISIS }

/** 이벤트가 열리는 조건. 비어 있는 항목은 따지지 않는다 */
data class Condition(
    val minAge: Int = 0,
    val maxAge: Int = 18,
    val minStats: Map<Stat, Double> = emptyMap(),
    val maxStats: Map<Stat, Double> = emptyMap(),
    val minTemperament: Map<Axis, Int> = emptyMap(),
    val maxTemperament: Map<Axis, Int> = emptyMap(),
    val places: Set<String> = emptySet(), // 이 중 하나가 열려 있어야 한다
)

data class ChoiceDef(
    val id: String,
    val label: String,
    val warmth: Int,
    val structure: Int,
    val tags: Set<String> = emptySet(),
    val extra: Map<Stat, Double> = emptyMap(),
    val opens: Set<String> = emptySet(), // 이 답을 고르면 열리는 장소 (부모 선택 장소: 학원 등)
) {
    fun toResponse() = Response(warmth, structure, tags, extra)
}

data class EventDef(
    val id: String,
    val type: EventType,
    val condition: Condition,
    val childLine: String,
    val choices: List<ChoiceDef>,
)

data class EventContext(
    val ageYears: Int,
    val stats: ChildStats,
    val temperament: Temperament,
    val openPlaces: Set<String>,
)

/** 지난번에 이 이벤트를 받은 뒤로 며칠 지났는지 */
data class Delivered(
    val eventId: String,
    val daysAgo: Int,
)

object EventRules {
    fun matches(
        c: Condition,
        ctx: EventContext,
    ): Boolean =
        ctx.ageYears in c.minAge..c.maxAge &&
            c.minStats.all { (k, v) -> ctx.stats[k] >= v } &&
            c.maxStats.all { (k, v) -> ctx.stats[k] <= v } &&
            c.minTemperament.all { (k, v) -> ctx.temperament.get(k) >= v } &&
            c.maxTemperament.all { (k, v) -> ctx.temperament.get(k) <= v } &&
            (c.places.isEmpty() || c.places.any { it in ctx.openPlaces })

    /**
     * 오늘 아침에 보낼 이벤트 하나. 우선순위: 아직 안 받은 이정표 → 조건이 맞는 위기(여럿이면 무작위, 위기끼리는 3일 간격) → 일상.
     * 일상은 최근 7일 안에 받은 것을 피해서 무작위로 고르고, 다 받았으면 아무거나 고른다.
     */
    fun pick(
        events: List<EventDef>,
        ctx: EventContext,
        history: List<Delivered>,
        rnd: RandomGenerator,
    ): EventDef? {
        val open = events.filter { matches(it.condition, ctx) }
        val lastDays = history.groupBy { it.eventId }.mapValues { (_, v) -> v.minOf { it.daysAgo } }

        open.firstOrNull { it.type == EventType.MILESTONE && it.id !in lastDays }?.let { return it }
        val crisisIds = events.filter { it.type == EventType.CRISIS }.map { it.id }.toSet()
        val lastCrisis = lastDays.filterKeys { it in crisisIds }.values.minOrNull() ?: Int.MAX_VALUE
        if (lastCrisis >= Rules.CRISIS_MIN_GAP_DAYS) {
            val crises = open.filter { it.type == EventType.CRISIS && (lastDays[it.id] ?: Int.MAX_VALUE) >= Rules.CRISIS_COOLDOWN_DAYS }
            if (crises.isNotEmpty()) return crises[rnd.nextInt(crises.size)]
        }

        val daily = open.filter { it.type == EventType.DAILY }
        if (daily.isEmpty()) return null
        val fresh = daily.filter { (lastDays[it.id] ?: Int.MAX_VALUE) >= Rules.EVENT_REPEAT_COOLDOWN_DAYS }
        val pool = fresh.ifEmpty { daily }
        return pool[rnd.nextInt(pool.size)]
    }
}
