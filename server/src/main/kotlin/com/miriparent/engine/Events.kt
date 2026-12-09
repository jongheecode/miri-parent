package com.miriparent.engine

import java.util.SplittableRandom
import java.util.random.RandomGenerator

enum class EventType { DAILY, MILESTONE, CRISIS, SEASON }

/** 시즌 이벤트의 날짜 범위 (월-일, 해를 넘겨도 된다: 12-31~01-01) */
data class Season(
    val from: String,
    val to: String,
) {
    fun contains(date: java.time.LocalDate): Boolean {
        val md = "%02d-%02d".format(date.monthValue, date.dayOfMonth)
        return if (from <= to) md in from..to else md >= from || md <= to
    }
}

/** 이벤트가 열리는 조건. 비어 있는 항목은 따지지 않는다 */
data class Condition(
    val minAge: Int = 0,
    val maxAge: Int = 18,
    val minStats: Map<Stat, Double> = emptyMap(),
    val maxStats: Map<Stat, Double> = emptyMap(),
    val minTemperament: Map<Axis, Int> = emptyMap(),
    val maxTemperament: Map<Axis, Int> = emptyMap(),
    val places: Set<String> = emptySet(), // 이 중 하나가 열려 있어야 한다
    val paths: Set<Personality.Path> = emptySet(), // 성격 경로가 이 중 하나일 때만 (PRD-v2 2-2 위기와 방황)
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
    val season: Season? = null, // SEASON 이벤트만: 이 날짜에 모든 아이가 같은 이벤트를 겪는다 (기획서 V2 시즌 이벤트)
)

data class EventContext(
    val ageYears: Int,
    val stats: ChildStats,
    val temperament: Temperament,
    val openPlaces: Set<String>,
    val today: java.time.LocalDate? = null, // 시즌 이벤트용 실제 날짜 (배속 모드는 날짜가 없어 시즌 이벤트가 없다)
    val path: Personality.Path? = null, // 지금 성격 경로 (어리거나 아직 없으면 null)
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
            (c.places.isEmpty() || c.places.any { it in ctx.openPlaces }) &&
            (c.paths.isEmpty() || ctx.path in c.paths)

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

        // 시즌 이벤트: 그날이면 가장 먼저, 한 해에 한 번
        ctx.today?.let { today ->
            open
                .firstOrNull {
                    it.type == EventType.SEASON && it.season?.contains(today) == true &&
                        (lastDays[it.id] ?: Int.MAX_VALUE) >= Rules.SEASON_REPEAT_DAYS
                }?.let { return it }
        }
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
