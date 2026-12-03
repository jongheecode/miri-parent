package com.miriparent.engine

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class DailyTickTest {
    private val born = Temperament.NEUTRAL

    @Test
    fun `하루가 지나면 스트레스가 조금 풀린다`() {
        val next = DailyTick.tick(ChildStats.START, born, born, 1, 0)
        assertEquals(8.0, next.stats[Stat.STRESS])
        assertFalse(next.grandparentCare)
    }

    @Test
    fun `3일 넘게 답이 없으면 조부모 돌봄으로 지표 변화가 멈춘다`() {
        assertFalse(DailyTick.tick(ChildStats.START, born, born, 5, 3).grandparentCare)
        val away = DailyTick.tick(ChildStats.START, born, born, 5, 4)
        assertTrue(away.grandparentCare)
        assertEquals(ChildStats.START, away.stats)
    }

    @Test
    fun `높은 상태가 이어지면 기질이 따라 움직이지만 타고난 값에서 ±10을 넘지 않는다`() {
        val high = ChildStats(ChildStats.START.values + (Stat.SOCIAL to 90.0))
        var t = born
        for (day in 1..7 * 30) t = DailyTick.tick(high, t, born, day, 0).temperament
        assertEquals(60, t.activity)
    }
}
