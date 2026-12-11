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

    @Test
    fun `보내면 집에서 나서 가는 중이었다가 도착하고, 늦게 가면 30분 뒤에 나선다`() {
        val a = Schedule.Place.ACADEMY
        assertEquals(Schedule.Phase.HOME, Schedule.phase(Schedule.Outcome.WENT, a, 1020, 1010))
        assertEquals(Schedule.Phase.GOING, Schedule.phase(Schedule.Outcome.WENT, a, 1020, 1025))
        assertEquals(Schedule.Phase.THERE, Schedule.phase(Schedule.Outcome.WENT, a, 1020, 1035))
        assertEquals(Schedule.Phase.HOME, Schedule.phase(Schedule.Outcome.LATE, a, 1020, 1035))
        assertEquals(Schedule.Phase.GOING, Schedule.phase(Schedule.Outcome.LATE, a, 1020, 1055))
        assertEquals(Schedule.Phase.THERE, Schedule.phase(Schedule.Outcome.WENT, Schedule.Place.HOME, 1020, 1021)) // 집에서 하는 일은 가는 길이 없다
        assertEquals(Schedule.Phase.HOME, Schedule.phase(Schedule.Outcome.STAYED, a, 1020, 1035))
    }

    @Test
    fun `몰래 PC방은 학원·13살 이상·반항 같은 경로에서만, 30분 뒤에 드러난다`() {
        val d = LocalDate.of(2026, 12, 10)
        val rebel = Personality.Path.REBEL
        val days = (0L until 300L).map { d.plusDays(it) }
        val n = days.count { Schedule.sneaks(5, 1, it, 14, Schedule.Place.ACADEMY, rebel) }
        assertTrue(n in 70..140, "n=$n")
        assertTrue(days.none { Schedule.sneaks(5, 1, it, 12, Schedule.Place.ACADEMY, rebel) })
        assertTrue(days.none { Schedule.sneaks(5, 1, it, 14, Schedule.Place.PARK, rebel) })
        assertTrue(days.none { Schedule.sneaks(5, 1, it, 14, Schedule.Place.ACADEMY, Personality.Path.STEADY) })
        assertEquals(Schedule.Phase.GOING, Schedule.phase(Schedule.Outcome.SNEAKED, Schedule.Place.ACADEMY, 1020, 1025))
        assertEquals(Schedule.Phase.PC, Schedule.phase(Schedule.Outcome.SNEAKED, Schedule.Place.ACADEMY, 1020, 1050))
        assertTrue("다른 데 간 날 1번" in Schedule.weekLine(2, 0, 0, emptyList(), sneaked = 1)!!)
    }

    @Test
    fun `자유 시간은 일정만큼 줄고, 지난주와 비교한다`() {
        assertEquals(98, Schedule.freeHours(emptyList()))
        assertEquals(93, Schedule.freeHours(listOf(21 to 90))) // 월수금 1시간 반
        assertEquals("자유 시간 일주일 93시간", Schedule.freeLine(93, null))
        assertEquals("자유 시간 일주일 93시간, 지난주보다 5시간 줄었어요", Schedule.freeLine(93, 98))
        assertEquals("자유 시간 일주일 98시간, 지난주보다 5시간 늘었어요", Schedule.freeLine(98, 93))
    }
}
