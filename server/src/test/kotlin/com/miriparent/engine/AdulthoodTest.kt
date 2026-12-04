package com.miriparent.engine

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class AdulthoodTest {
    private fun stats(vararg pairs: Pair<Stat, Double>) = ChildStats(ChildStats.START.values + pairs)

    @Test
    fun `지표 모양에 따라 가까운 유형이 달라진다`() {
        assertEquals(
            "steady",
            Adulthood
                .profile(
                    stats(
                        Stat.SELF_ESTEEM to 80.0,
                        Stat.REGULATION to 78.0,
                        Stat.TRUST to 75.0,
                        Stat.STRESS to 5.0,
                    ),
                )[0]
                .id,
        )
        assertEquals(
            "anxious_achiever",
            Adulthood.profile(stats(Stat.LEARNING to 85.0, Stat.REGULATION to 75.0, Stat.STRESS to 80.0, Stat.SELF_ESTEEM to 30.0))[0].id,
        )
        assertEquals("explorer", Adulthood.profile(stats(Stat.SELF_ESTEEM to 75.0, Stat.SOCIAL to 75.0, Stat.REGULATION to 25.0))[0].id)
        assertEquals("distant", Adulthood.profile(stats(Stat.ATTACHMENT to 20.0, Stat.TRUST to 20.0, Stat.STRESS to 70.0))[0].id)
    }

    @Test
    fun `항상 두 유형의 조합으로 보여 준다`() {
        val p = Adulthood.profile(ChildStats.START)
        assertEquals(2, p.size)
        assertTrue(p[0].id != p[1].id)
    }

    @Test
    fun `배속 모드 - 따뜻한 양육과 엄한 양육은 다른 어른이 된다`() {
        val sim = Simulator(Catalog.events, Catalog.places)
        val days = AgeClock.firstDayOfAge(18)
        val warm = Adulthood.profile(sim.run(Temperament.NEUTRAL, 1, days, Policies.WARMEST).last().stats)[0]
        val strict = Adulthood.profile(sim.run(Temperament.NEUTRAL, 1, days, Policies.STRICTEST).last().stats)[0]
        assertTrue(warm.id != strict.id, "${warm.id} ${strict.id}")
        assertTrue(strict.id in setOf("distant", "anxious_achiever"), strict.id)
    }
}
