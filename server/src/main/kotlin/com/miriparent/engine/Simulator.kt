package com.miriparent.engine

import java.util.SplittableRandom
import java.util.random.RandomGenerator

data class SimDay(
    val day: Int,
    val age: Age,
    val stats: ChildStats,
    val temperament: Temperament,
    val eventId: String?,
    val choiceId: String?,
    val grandparentCare: Boolean,
    val places: Map<String, PlaceStatus>,
)

/** 부모 대신 답을 고르는 방식. null이면 그날은 답하지 않는다 */
fun interface Policy {
    fun answer(
        event: EventDef,
        day: Int,
        rnd: RandomGenerator,
    ): ChoiceDef?
}

object Policies {
    val RANDOM = Policy { e, _, rnd -> e.choices[rnd.nextInt(e.choices.size)] }
    val WARMEST = Policy { e, _, _ -> e.choices.maxBy { it.warmth * 10 - kotlin.math.abs(it.structure - 1) } }
    val STRICTEST = Policy { e, _, _ -> e.choices.maxBy { it.structure * 10 - it.warmth } }
    val NEVER = Policy { _, _, _ -> null }

    /** 허용형: 규칙을 가장 적게 (같으면 더 따뜻한 쪽) */
    val LOOSEST = Policy { e, _, _ -> e.choices.minBy { it.structure * 10 - it.warmth } }
}

/**
 * 배속 모드. 하루 = 아침 이벤트 1개 + 부모 응답 + 새벽 갱신을 [days]일 동안 돌린다.
 * 서버 규칙 엔진과 같은 함수만 쓰므로, 여기서 나온 결과가 실제 진행과 같다.
 */
class Simulator(
    private val events: List<EventDef>,
    private val places: List<PlaceDef>,
) {
    fun run(
        born: Temperament,
        seed: Long,
        days: Int,
        policy: Policy,
    ): List<SimDay> {
        val rnd = SplittableRandom(seed)
        var stats = ChildStats.START
        var temperament = born
        var placeStatus = emptyMap<String, PlaceStatus>()
        var lastResponseDay = 0
        val history = mutableListOf<Pair<String, Int>>()
        val answers = mutableListOf<Triple<Int, Int, Int>>() // 날, W, S (성격 경로용 최근 4주)
        val out = mutableListOf<SimDay>()

        for (day in 0 until days) {
            val age = AgeClock.ageAt(day)
            if (age.ended) break
            placeStatus = PlaceRules.update(places, age.years, placeStatus)
            val open = placeStatus.filterValues { it == PlaceStatus.OPEN }.keys
            // 서비스(Personalities)와 같은 창: 오늘 전 27일 (오늘 답은 아직 없다)
            val window = answers.filter { it.first >= day - 27 }
            val days = minOf(day, 27)
            val pattern =
                Personality.Pattern(
                    window.map { it.second },
                    window.map { it.third },
                    days,
                    days - window.map { it.first }.toSet().size,
                )
            val ctx = EventContext(age.years, stats, temperament, open, path = Personality.path(pattern, temperament, age.years))
            val event = EventRules.pick(events, ctx, history.map { Delivered(it.first, day - it.second) }, rnd)
            var choice: ChoiceDef? = null
            if (event != null) {
                history += event.id to day
                choice = policy.answer(event, day, rnd)
                if (choice != null) {
                    stats = Effects.apply(stats, choice.toResponse(), temperament, age.years)
                    answers += Triple(day, choice.warmth, choice.structure)
                    placeStatus = PlaceRules.open(placeStatus, choice.opens)
                    lastResponseDay = day
                }
            }
            val next = DailyTick.tick(stats, temperament, born, day + 1, day + 1 - lastResponseDay)
            stats = next.stats
            temperament = next.temperament
            out += SimDay(day, age, stats, temperament, event?.id, choice?.id, next.grandparentCare, placeStatus)
        }
        return out
    }
}
