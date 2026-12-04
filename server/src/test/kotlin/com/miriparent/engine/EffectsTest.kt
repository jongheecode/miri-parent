package com.miriparent.engine

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class EffectsTest {
    private val plain = Temperament.NEUTRAL
    private val school = 7

    @Test
    fun `따뜻하면 애착·자존감이 오르고 스트레스가 내린다`() {
        val d = Effects.deltas(Response(2, 0), plain, school)
        assertEquals(3.0, d[Stat.ATTACHMENT])
        assertEquals(2.0, d[Stat.SELF_ESTEEM])
        assertTrue(d.getValue(Stat.STRESS) < 0)
    }

    @Test
    fun `구조는 +1일 때 정서 조절·학습 흥미가 가장 많이 오르고, +2는 스트레스를 쌓는다`() {
        val one = Effects.deltas(Response(0, 1), plain, school)
        val two = Effects.deltas(Response(0, 2), plain, school)
        assertTrue(one.getValue(Stat.REGULATION) > two.getValue(Stat.REGULATION))
        assertEquals(0.0, one[Stat.STRESS])
        assertEquals(Rules.S_OVER_STRESS, two[Stat.STRESS])
    }

    @Test
    fun `영아기에는 따뜻함의 영향이 1·5배`() {
        val infant = Effects.deltas(Response(2, 0), plain, 0)
        assertEquals(4.5, infant[Stat.ATTACHMENT])
    }

    @Test
    fun `청소년기에는 지나친 통제에 대한 반발이 1·5배`() {
        val teen = Effects.deltas(Response(0, 2), plain, 13)
        assertEquals(Rules.S_OVER_STRESS * 1.5, teen[Stat.STRESS])
    }

    @Test
    fun `예민한 아이에게 강한 통제는 스트레스 1·5배`() {
        val sensitive = plain.copy(sensitivity = 80)
        val r = Response(-1, 2)
        val base = Effects.deltas(r, plain, school).getValue(Stat.STRESS)
        assertEquals(base * 1.5, Effects.deltas(r, sensitive, school)[Stat.STRESS])
    }

    @Test
    fun `예민한 아이의 감정을 먼저 받아 주면 정서 조절 1·3배`() {
        val sensitive = plain.copy(sensitivity = 80)
        val r = Response(2, 1)
        assertEquals(
            Effects.deltas(r, plain, school).getValue(Stat.REGULATION) * 1.3,
            Effects.deltas(r, sensitive, school).getValue(Stat.REGULATION),
            1e-9,
        )
    }

    @Test
    fun `활발한 아이의 외출을 막으면 사회성 하락 1·3배`() {
        val r = Response(0, 1, setOf(Rules.TAG_RESTRICT_OUTING))
        assertEquals(-1.0, Effects.deltas(r, plain, school)[Stat.SOCIAL])
        assertEquals(-1.3, Effects.deltas(r, plain.copy(activity = 80), school)[Stat.SOCIAL])
    }

    @Test
    fun `호기심 많은 아이의 질문을 무시하면 학습 흥미 하락 1·5배`() {
        val r = Response(0, 0, setOf(Rules.TAG_DISMISS_QUESTION))
        assertEquals(-1.5, Effects.deltas(r, plain.copy(curiosity = 80), school)[Stat.LEARNING])
    }

    @Test
    fun `끈기 낮은 아이에게 작은 목표와 칭찬은 학습 흥미 1·3배`() {
        val r = Response(1, 1, setOf(Rules.TAG_SMALL_GOAL_PRAISE))
        val base = Effects.deltas(r, plain, school).getValue(Stat.LEARNING)
        assertEquals(base * 1.3, Effects.deltas(r, plain.copy(persistence = 20), school).getValue(Stat.LEARNING), 1e-9)
    }

    @Test
    fun `지표는 0~100을 벗어나지 않는다`() {
        var s = ChildStats.START
        repeat(200) { s = Effects.apply(s, Response(-2, 2), plain, school) }
        Stat.entries.forEach { assertTrue(s[it] in 0.0..100.0) }
        assertTrue(s[Stat.STRESS] > 99.0 && s[Stat.ATTACHMENT] < 1.0)
    }

    @Test
    fun `끝에 가까울수록 같은 답의 효과가 줄어든다`() {
        val warm = Response(2, 0)
        val mid = ChildStats.START
        val high = ChildStats(mid.values + (Stat.ATTACHMENT to 90.0))
        val low = ChildStats(mid.values + (Stat.ATTACHMENT to 20.0))
        assertEquals(53.0, Effects.apply(mid, warm, plain, school)[Stat.ATTACHMENT]) // 50 → 그대로 +3
        assertEquals(90.0 + 3.0 * 10 / 50, Effects.apply(high, warm, plain, school)[Stat.ATTACHMENT], 1e-9) // 남은 10만큼만
        assertEquals(23.0, Effects.apply(low, warm, plain, school)[Stat.ATTACHMENT]) // 50 아래에서 오를 땐 그대로
        assertEquals(20.0 - 3.0 * 20 / 50, Effects.apply(low, Response(-2, 0), plain, school)[Stat.ATTACHMENT], 1e-9)
    }

    @Test
    fun `warmth·structure는 -2~2만 받는다`() {
        kotlin.test.assertFailsWith<IllegalArgumentException> { Response(3, 0) }
    }
}
