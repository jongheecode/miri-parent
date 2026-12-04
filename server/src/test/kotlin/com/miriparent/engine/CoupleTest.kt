package com.miriparent.engine

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class CoupleTest {
    private val t = Temperament.NEUTRAL
    private val warm = Response(2, 1, setOf("감정_수용"))

    @Test
    fun `같은 답을 둘이 하면 혼자 한 답과 효과가 같다`() {
        assertEquals(Effects.apply(ChildStats.START, warm, t, 4), Couple.apply(ChildStats.START, warm, warm, t, 4))
    }

    @Test
    fun `차이가 작으면 두 효과의 평균이다`() {
        val other = Response(1, 1)
        assertFalse(Couple.mismatch(warm, other))
        val d = Couple.deltas(warm, other, t, 4)
        val a = Effects.deltas(warm, t, 4)
        val b = Effects.deltas(other, t, 4)
        assertEquals((a.getValue(Stat.ATTACHMENT) + b.getValue(Stat.ATTACHMENT)) / 2, d.getValue(Stat.ATTACHMENT), 1e-9)
    }

    @Test
    fun `W나 S가 2 이상 벌어지면 의견이 갈린 것이고 아이가 혼란스러워한다`() {
        val strict = Response(-1, 2, setOf("위협"))
        assertTrue(Couple.mismatch(warm, strict))
        assertEquals(3, Couple.gap(warm, strict))
        assertTrue(Couple.mismatch(Response(0, -1), Response(0, 1))) // S만 달라도
        val split = Couple.deltas(warm, strict, t, 4)
        val avg =
            Effects.deltas(warm, t, 4).let { a ->
                val b = Effects.deltas(strict, t, 4)
                (a.keys + b.keys).associateWith { ((a[it] ?: 0.0) + (b[it] ?: 0.0)) / 2 }
            }
        assertEquals(avg.getValue(Stat.STRESS) + Rules.COUPLE_MISMATCH_STRESS, split.getValue(Stat.STRESS), 1e-9)
        assertEquals(avg.getValue(Stat.TRUST) + Rules.COUPLE_MISMATCH_TRUST, split.getValue(Stat.TRUST), 1e-9)
    }
}
