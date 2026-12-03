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
    fun `MVP 0~6세는 28주, 18세까지는 70주`() {
        assertEquals(28 * 7, AgeClock.firstDayOfAge(6))
        assertEquals(70 * 7, AgeClock.firstDayOfAge(18))
        assertTrue(AgeClock.ageAt(70 * 7).ended)
    }
}
