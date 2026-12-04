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

    @Test
    fun `밤마다 스트레스 외 지표가 시작값 쪽으로 조금 돌아온다`() {
        val high = ChildStats(ChildStats.START.values + (Stat.ATTACHMENT to 90.0) + (Stat.SOCIAL to 10.0))
        val next = DailyTick.tick(high, born, born, 1, 0).stats
        assertEquals(90.0 - Rules.DAILY_RETURN * 40, next[Stat.ATTACHMENT], 1e-9)
        assertEquals(10.0 + Rules.DAILY_RETURN * 40, next[Stat.SOCIAL], 1e-9)
    }
}
