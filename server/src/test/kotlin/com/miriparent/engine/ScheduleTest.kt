package com.miriparent.engine

import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ScheduleTest {
    private fun stats(
        stress: Double,
        trust: Double,
    ) = ChildStats(Stat.entries.associateWith { 50.0 } + mapOf(Stat.STRESS to stress, Stat.TRUST to trust))

    @Test
    fun `스트레스가 높고 일정이 많으면 더 거부하고, 신뢰가 높고 좋아하는 활동이면 덜 거부한다`() {
        val base = Schedule.refusal(stats(50.0, 50.0), 1, false)
        assertEquals(0.15, base, 1e-9)
        assertTrue(Schedule.refusal(stats(80.0, 50.0), 3, false) > base)
        assertTrue(Schedule.refusal(stats(50.0, 90.0), 1, true) < base)
        assertEquals(0.9, Schedule.refusal(stats(100.0, 0.0), 10, false))
        assertEquals(0.02, Schedule.refusal(stats(0.0, 100.0), 1, true))
    }

    @Test
    fun `같은 날 같은 일정은 결과가 같고, 거부 확률이 높을수록 거부가 잦다`() {
        val d = LocalDate.of(2026, 12, 10)
        assertEquals(Schedule.send(5, 1, d, 0.5), Schedule.send(5, 1, d, 0.5))
        val days = (0L until 400L).map { d.plusDays(it) }
        val high = days.count { Schedule.send(5, 1, it, 0.8) == Schedule.Outcome.REFUSED }
        val low = days.count { Schedule.send(5, 1, it, 0.1) == Schedule.Outcome.REFUSED }
        assertTrue(high > 250 && low < 80, "high=$high low=$low")
    }

    @Test
    fun `나이에 맞는 활동만 넣을 수 있다`() {
        assertTrue(Schedule.allowed(2).all { it.minAge <= 2 })
        assertTrue(Schedule.allowed(2).none { it.place == Schedule.Place.ACADEMY })
        assertTrue(Schedule.allowed(7).any { it.id == "math" })
    }

    @Test
    fun `대응마다 결과와 말이 있고, 결산 한 줄은 거부와 대응을 말한다`() {
        val a = Schedule.activity("english")!!
        Schedule.Reply.entries.forEach { assertTrue(Schedule.reply(it, a, 8, 1, LocalDate.of(2026, 12, 10)).isNotBlank()) }
        assertTrue("사실" in Schedule.reply(Schedule.Reply.ASK, a, 8, 1, LocalDate.of(2026, 12, 10)))
        assertNull(Schedule.weekLine(0, 0, 0, emptyList()))
        assertEquals(
            "이번 주 일과 4번, 가기 싫다고 한 날 2번, 쉬게 해 준 날 1번. 거부할 때는 주로 '왜 가기 싫은지 먼저 물어보기'를 골랐어요.",
            Schedule.weekLine(4, 2, 1, listOf(Schedule.Reply.ASK, Schedule.Reply.ASK, Schedule.Reply.FIRM)),
        )
    }
}
