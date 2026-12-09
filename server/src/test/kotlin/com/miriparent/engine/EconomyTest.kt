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
        assertTrue("갖고 싶었는데" in Economy.respond(Economy.Reply.SUGGEST, milk, jelly, t(80)).line)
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
        assertEquals("이번 주 가게에서 3번 사 줬고, 조를 때 대부분 사 줬어요.", Economy.weekLine(listOf(b, b, b, n), 3))
        assertEquals("이번 주 가게에서 0번 사 줬고, 조를 때 대부분 안 된다고 했어요.", Economy.weekLine(listOf(n, n), 0))
        assertTrue("다르게" in Economy.weekLine(listOf(b, n), 1)!!)
        assertTrue("권하거나" in Economy.weekLine(listOf(Economy.Reply.SUGGEST, Economy.Reply.CHOOSE, b), 3)!!)
    }

    @Test
    fun `서점은 학습 흥미, 장난감은 기분 - 둘 다 작고 상한이 있다`() {
        val b = Economy.Shop.BOOKS
        assertEquals(mapOf(Stat.LEARNING to 1.0), Economy.effect(b, true, 1, 1, false))
        assertEquals(emptyMap(), Economy.effect(b, true, 1, Economy.BOOKS_WEEK + 1, false))
        assertEquals(mapOf(Stat.STRESS to -1.0), Economy.effect(Economy.Shop.TOYS, true, 1, 1, false))
        assertTrue(Economy.itemsOf(b).all { it.shop == b })
        assertEquals(b, Economy.wants(5, LocalDate.of(2026, 12, 9), b).shop)
    }

    @Test
    fun `조를 때마다 사 주면 보상으로 달래기가 되어 더 크게 조르고, 거절하면 스트레스가 조금 오른다`() {
        assertTrue(Economy.soothed(Economy.SOOTHE_FROM))
        assertTrue("안 갈 거야" in Economy.begLine(milk, soothed = true))
        assertTrue("울어요" in Economy.respond(Economy.Reply.NO, milk, null, t(30), soothed = true).line)
        assertEquals(mapOf(Stat.STRESS to 1.0), Economy.effect(Economy.Shop.STORE, false, 0, 0, soothed = true))
        assertEquals(emptyMap(), Economy.effect(Economy.Shop.STORE, false, 0, 0, soothed = false))
        assertTrue("더 크게 조르기" in Economy.weekLine(List(3) { Economy.Reply.BUY }, 3, soothed = true)!!)
    }
}
