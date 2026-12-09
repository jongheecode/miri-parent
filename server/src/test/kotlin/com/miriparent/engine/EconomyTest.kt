package com.miriparent.engine

import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class EconomyTest {
    private fun t(persistence: Int) = Temperament(50, 50, 50, persistence, 50)

    private val milk = Economy.snack("milk")!!
    private val icecream = Economy.snack("icecream")!!
    private val jelly = Economy.snack("jelly")!!

    @Test
    fun `같은 날에는 같은 간식을 조르고 같은 질문이 나온다`() {
        val d = LocalDate.of(2026, 12, 9)
        assertEquals(Economy.wants(5, d), Economy.wants(5, d))
        assertEquals(Economy.question(1, d), Economy.question(1, d))
        assertTrue(Economy.questions.indices.map { Economy.question(1, d.plusDays(it.toLong())) }.toSet().size > 20)
    }

    @Test
    fun `대응에 따라 산 것과 반응이 달라진다`() {
        assertEquals(milk, Economy.respond(Economy.Reply.BUY, milk, null, t(50)).bought)
        assertNull(Economy.respond(Economy.Reply.NO, milk, null, t(50)).bought)
        assertTrue("약속" in Economy.respond(Economy.Reply.NO, milk, null, t(80)).line) // 끈기 높은 아이는 더 조른다
        assertEquals(jelly, Economy.respond(Economy.Reply.SUGGEST, milk, jelly, t(50)).bought)
        assertTrue("먹고 싶었는데" in Economy.respond(Economy.Reply.SUGGEST, milk, jelly, t(80)).line)
        // 직접 고르게 하면 정해 준 콩 안에서 고른다
        val chosen = Economy.respond(Economy.Reply.CHOOSE, icecream, null, t(50)).bought!!
        assertTrue(chosen.price <= Economy.CHOOSE_BUDGET)
        assertEquals(milk, Economy.respond(Economy.Reply.CHOOSE, milk, null, t(50)).bought)
    }

    @Test
    fun `간식 효과는 작고, 자주 사면 건강이 떨어진다`() {
        assertEquals(mapOf(Stat.STRESS to -1.0), Economy.snackEffect(1, 1))
        assertEquals(emptyMap(), Economy.snackEffect(2, 2))
        assertEquals(mapOf(Stat.HEALTH to -1.0), Economy.snackEffect(2, Economy.HEAVY_WEEK + 1))
    }

    @Test
    fun `주간 결산 한 줄은 조를 때 대응의 경향을 말한다`() {
        assertNull(Economy.weekLine(emptyList(), 0))
        val b = Economy.Reply.BUY
        val n = Economy.Reply.NO
        assertEquals("이번 주 간식 3번, 조를 때 대부분 사 줬어요.", Economy.weekLine(listOf(b, b, b, n), 3))
        assertEquals("이번 주 간식 0번, 조를 때 대부분 안 된다고 했어요.", Economy.weekLine(listOf(n, n), 0))
        assertTrue("다르게" in Economy.weekLine(listOf(b, n), 1)!!)
        assertTrue("권하거나" in Economy.weekLine(listOf(Economy.Reply.SUGGEST, Economy.Reply.CHOOSE, b), 3)!!)
    }
}
