package com.miriparent.engine

import java.util.SplittableRandom
import java.util.random.RandomGenerator
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class EventRulesTest {
    private fun ev(
        id: String,
        type: EventType,
        c: Condition = Condition(),
    ) = EventDef(id, type, c, "", listOf(ChoiceDef("a", "", 0, 0)))

    private val calm = EventContext(3, ChildStats.START, Temperament.NEUTRAL, setOf("home"))
    private val stressed = calm.copy(stats = ChildStats.START.plus(mapOf(Stat.STRESS to 60.0)))
    private val events =
        listOf(
            ev("d1", EventType.DAILY),
            ev("d2", EventType.DAILY),
            ev("m", EventType.MILESTONE, Condition(minAge = 3, maxAge = 3)),
            ev("c", EventType.CRISIS, Condition(minStats = mapOf(Stat.STRESS to 60.0))),
        )

    @Test
    fun `조건 - 나이·지표·기질·장소를 모두 따진다`() {
        val c =
            Condition(
                minAge = 2,
                maxAge = 4,
                minTemperament = mapOf(Axis.CURIOSITY to 60),
                places = setOf("park"),
            )
        assertTrue(!EventRules.matches(c, calm))
        assertTrue(!EventRules.matches(c, calm.copy(openPlaces = setOf("park"))))
        val curious = calm.copy(openPlaces = setOf("park"), temperament = Temperament.NEUTRAL.copy(curiosity = 70))
        assertTrue(EventRules.matches(c, curious))
        assertTrue(!EventRules.matches(c, curious.copy(ageYears = 5)))
    }

    @Test
    fun `이정표가 먼저고 한 번만 온다`() {
        assertEquals("m", EventRules.pick(events, calm, emptyList(), SplittableRandom(1))?.id)
        val after = EventRules.pick(events, calm, listOf(Delivered("m", 1)), SplittableRandom(1))?.id
        assertTrue(after == "d1" || after == "d2")
    }

    @Test
    fun `숨은 지표가 넘으면 위기 이벤트가 열리고, 7일 동안은 다시 오지 않는다`() {
        val seen = listOf(Delivered("m", 10))
        assertEquals("c", EventRules.pick(events, stressed, seen, SplittableRandom(1))?.id)
        val again = EventRules.pick(events, stressed, seen + Delivered("c", 2), SplittableRandom(1))?.id
        assertTrue(again != "c")
    }

    @Test
    fun `일상 이벤트는 최근 7일 안에 받은 것을 피한다`() {
        val seen = listOf(Delivered("m", 10), Delivered("d1", 3))
        repeat(20) { assertEquals("d2", EventRules.pick(events, calm, seen, SplittableRandom(it.toLong()))?.id) }
    }

    @Test
    fun `맞는 이벤트가 없으면 보내지 않는다`() {
        assertNull(EventRules.pick(listOf(ev("x", EventType.DAILY, Condition(minAge = 10))), calm, emptyList(), SplittableRandom(1)))
    }

    @Test
    fun `시즌 이벤트는 그날 가장 먼저, 한 해에 한 번`() {
        val day = java.time.LocalDate.of(2027, 5, 5)
        val ctx = calm.copy(today = day)
        val rnd = java.util.SplittableRandom(1)
        assertEquals("season_childrens_day", EventRules.pick(Catalog.events, ctx, emptyList(), rnd)?.id)
        val again = EventRules.pick(Catalog.events, ctx, listOf(Delivered("season_childrens_day", 2)), rnd)
        kotlin.test.assertNotEquals("season_childrens_day", again?.id)
        val nextDay = EventRules.pick(Catalog.events, calm.copy(today = day.plusDays(1)), emptyList(), rnd)
        kotlin.test.assertNotEquals("season_childrens_day", nextDay?.id)
        // 날짜가 없으면(배속 모드) 시즌 이벤트가 없다
        kotlin.test.assertNotEquals("season_childrens_day", EventRules.pick(Catalog.events, calm, emptyList(), rnd)?.id)
    }

    @Test
    fun `시즌 날짜 범위는 해를 넘길 수 있다`() {
        val s = Season("12-31", "01-01")
        assertTrue(s.contains(java.time.LocalDate.of(2026, 12, 31)))
        assertTrue(s.contains(java.time.LocalDate.of(2027, 1, 1)))
        kotlin.test.assertFalse(s.contains(java.time.LocalDate.of(2027, 1, 2)))
    }
}
