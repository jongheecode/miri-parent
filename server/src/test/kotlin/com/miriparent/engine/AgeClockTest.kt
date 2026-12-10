package com.miriparent.engine

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class AgeClockTest {
    @Test
    fun `영아기는 1살에 6주, 유아기는 4주`() {
        assertEquals(Age(0, 0, Stage.INFANT, false), AgeClock.ageAt(0))
        assertEquals(1, AgeClock.ageAt(42).years)
        assertEquals(Stage.TODDLER, AgeClock.ageAt(84).stage)
        assertEquals(2, AgeClock.ageAt(84 + 27).years)
        assertEquals(3, AgeClock.ageAt(84 + 28).years)
    }

    @Test
    fun `MVP 0~6세는 28주, 18세까지는 70주, 그 뒤로 대학생 1살 3주·청년 2주, 30살에 끝`() {
        assertEquals(28 * 7, AgeClock.firstDayOfAge(6))
        assertEquals(70 * 7, AgeClock.firstDayOfAge(18))
        val at18 = AgeClock.ageAt(70 * 7)
        assertEquals(18, at18.years)
        assertTrue(!at18.ended) // 18살은 1부 완결, 계속 자란다
        assertEquals(Stage.COLLEGE, AgeClock.stageOf(19))
        assertEquals(Stage.ADULT, AgeClock.stageOf(29))
        assertEquals((70 + 4 + 4 * 3 + 7 * 2) * 7, AgeClock.firstDayOfAge(30))
        assertTrue(AgeClock.ageAt(AgeClock.firstDayOfAge(30)).ended)
        assertTrue(!AgeClock.ageAt(AgeClock.firstDayOfAge(30) - 1).ended)
    }
}
