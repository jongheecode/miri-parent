package com.miriparent.engine

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PersonalityTest {
    private val calm = Temperament(50, 50, 50, 50, 50)
    private val sensitive = Temperament(30, 80, 50, 50, 50)
    private val active = Temperament(80, 30, 50, 50, 50)

    private fun p(
        w: List<Int>,
        s: List<Int>,
        silent: Int = 0,
    ) = Personality.Pattern(w, s, 28, silent)

    @Test
    fun `양육 패턴에 따라 경로가 갈린다`() {
        assertEquals(Personality.Path.STEADY, Personality.path(p(List(10) { 2 }, List(10) { 1 }), calm, 8))
        assertEquals(Personality.Path.ANXIOUS, Personality.path(p(List(10) { -1 }, List(10) { 2 }), calm, 8))
        assertEquals(Personality.Path.EXPLORER, Personality.path(p(List(10) { 2 }, List(10) { -2 }), calm, 8))
        assertEquals(Personality.Path.REBEL, Personality.path(p(List(10) { 0 }, List(10) { if (it % 2 == 0) 2 else -2 }), calm, 14))
        assertEquals(Personality.Path.NEGLECTED, Personality.path(p(List(2) { 0 }, List(2) { 0 }, silent = 24), calm, 10))
    }

    @Test
    fun `폭언·체벌은 기질에 따라 위축 또는 공격성으로 기운다`() {
        val harsh = p(List(10) { if (it < 6) -2 else 0 }, List(10) { 2 })
        assertEquals(Personality.Path.WITHDRAWN, Personality.path(harsh, sensitive, 9))
        assertEquals(Personality.Path.AGGRESSIVE, Personality.path(harsh, active, 9))
    }

    @Test
    fun `어리거나 응답이 적으면 경로가 없고, 거칠기에는 나이 상한이 있다`() {
        assertNull(Personality.path(p(List(10) { 2 }, List(10) { 1 }), calm, 3))
        assertNull(Personality.path(p(List(2) { 2 }, List(2) { 1 }), calm, 8))
        assertEquals(1, Personality.rough(Personality.Path.AGGRESSIVE, 5))
        assertEquals(3, Personality.rough(Personality.Path.AGGRESSIVE, 15))
        assertTrue("심한 욕은 쓰지 않는다" in Personality.prompt(Personality.Path.AGGRESSIVE, 15))
        assertTrue("심한 욕" !in Personality.prompt(Personality.Path.AGGRESSIVE, 8))
    }

    @Test
    fun `반항 경로면 일과를 더 자주 거부한다`() {
        val stats = ChildStats(Stat.entries.associateWith { 50.0 })
        assertEquals(0.2, Schedule.refusal(stats, 1, false, rebel = true) - Schedule.refusal(stats, 1, false), 1e-9)
    }
}
