package com.miriparent.engine

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class CatalogAndSimulatorTest {
    private val sim = Simulator(Catalog.events, Catalog.places)
    private val born = inherit(Temperament(70, 60, 75, 45, 55), Temperament(45, 65, 50, 55, 75), 2026).temperament
    private val mvpDays = AgeClock.firstDayOfAge(6)

    @Test
    fun `규칙 데이터 - 이벤트 장소는 장소 목록에 있고, 0~6세 이벤트가 있다`() {
        val placeIds = Catalog.places.map { it.id }.toSet()
        Catalog.events.forEach { e ->
            assertTrue(e.condition.places.all { it in placeIds }, e.id)
            assertTrue(e.choices.isNotEmpty(), e.id)
        }
        assertTrue(Catalog.events.any { it.condition.minAge <= 1 })
        assertEquals(
            Catalog.events.size,
            Catalog.events
                .map { it.id }
                .toSet()
                .size,
        )
    }

    @Test
    fun `배속 모드 - 0~6세 196일을 한 번에 돌린다`() {
        val days = sim.run(born, 1, mvpDays, Policies.RANDOM)
        assertEquals(mvpDays, days.size)
        assertEquals(5, days.last().age.years)
        assertEquals(Stage.TODDLER, days.last().age.stage)
        // 매일 이벤트가 온다, 이정표는 한 번씩
        assertTrue(days.all { it.eventId != null })
        assertEquals(1, days.count { it.eventId == "first_word" })
        assertEquals(1, days.count { it.eventId == "kindergarten_first_day" })
        // 5살이 되면 학원이 '열릴 수 있는 상태'가 되고, 태권도 조르기에 허락하면 열린다
        assertTrue(days.last().places["academy"] in setOf(PlaceStatus.AVAILABLE, PlaceStatus.OPEN))
        assertEquals(PlaceStatus.AVAILABLE, sim.run(born, 1, mvpDays, Policies.STRICTEST).last().places["academy"]) // "아직은 안 돼"
        assertEquals(PlaceStatus.OPEN, sim.run(born, 1, mvpDays, BalanceReport.OPENER).last().places["academy"])
        days.forEach { d ->
            Stat.entries.forEach { assertTrue(d.stats[it] in 0.0..100.0) }
            Axis.entries.forEach { assertTrue(kotlin.math.abs(d.temperament.get(it) - born.get(it)) <= 10) }
        }
    }

    @Test
    fun `배속 모드는 같은 시드면 같은 결과`() {
        assertEquals(sim.run(born, 9, mvpDays, Policies.RANDOM), sim.run(born, 9, mvpDays, Policies.RANDOM))
    }

    @Test
    fun `따뜻한 부모와 엄한 부모의 아이는 다르게 자란다`() {
        val warm = sim.run(born, 3, mvpDays, Policies.WARMEST).last().stats
        val strict = sim.run(born, 3, mvpDays, Policies.STRICTEST).last().stats
        assertTrue(warm[Stat.ATTACHMENT] > strict[Stat.ATTACHMENT] + 20)
        assertTrue(warm[Stat.STRESS] < strict[Stat.STRESS])
        assertTrue(warm[Stat.TRUST] > strict[Stat.TRUST])
    }

    @Test
    fun `한 번도 답하지 않으면 4일째부터 조부모 돌봄으로 멈춘다`() {
        val days = sim.run(born, 1, 30, Policies.NEVER)
        assertTrue(days.drop(3).all { it.grandparentCare })
        assertEquals(days[3].stats, days.last().stats)
    }
}
