package com.miriparent.engine

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class InheritanceTest {
    private val mom = Temperament(80, 30, 85, 45, 55)
    private val dad = Temperament(40, 70, 55, 50, 85)

    @Test
    fun `같은 시드면 같은 아이가 태어난다`() {
        assertEquals(inherit(mom, dad, 42), inherit(mom, dad, 42))
    }

    @Test
    fun `기질은 0~100 안에 있다`() {
        val extreme = Temperament(100, 100, 100, 100, 100)
        repeat(500) { seed ->
            Axis.entries.forEach { assertTrue(inherit(extreme, extreme, seed.toLong()).temperament.get(it) in 0..100) }
        }
    }

    @Test
    fun `평균은 부모 평균의 절반 + 50의 절반 근처다`() {
        val n = 4000
        val mean = (0 until n).map { inherit(mom, dad, it.toLong()).temperament.activity }.average()
        // 기대값 0.5·60 + 0.5·50 = 55, 닮음 이벤트는 부모(80 또는 40) 쪽으로 당기니 평균은 거의 그대로
        assertTrue(mean in 53.0..57.5, "평균 $mean")
    }

    @Test
    fun `닮음 이벤트는 축마다 약 30%로 일어난다`() {
        val n = 4000
        val resembled = (0 until n).sumOf { s -> inherit(mom, dad, s.toLong()).source.values.count { it != Source.OWN } }
        val rate = resembled.toDouble() / (n * Axis.entries.size)
        assertTrue(rate in 0.27..0.33, "비율 $rate")
    }

    @Test
    fun `솔로 모드는 상대 자리에 전 축 50을 넣는다`() {
        assertEquals(inherit(mom, null, 7), inherit(mom, Temperament.NEUTRAL, 7))
    }
}
