package com.miriparent.engine

import com.miriparent.llm.Safety
import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class SharedTest {
    @Test
    fun `공동 사건 규칙 데이터 - 조합표 모양과 우정 대칭`() {
        val placeIds = Catalog.places.map { it.id }.toSet()
        assertTrue(Shared.events.isNotEmpty())
        Shared.events.forEach { e ->
            val n = e.choices.size
            assertTrue(n in 2..4, e.id)
            assertTrue(e.place in placeIds, e.id)
            assertEquals(n, e.outcomes.size, e.id)
            e.outcomes.forEach { assertEquals(n, it.size, e.id) }
            for (i in 0 until n) {
                for (j in 0 until n) {
                    // 우정은 두 집이 같이 쓰는 값이라 [i][j]와 [j][i]가 같아야 한다
                    assertEquals(e.outcomes[i][j].friendship, e.outcomes[j][i].friendship, "${e.id} $i,$j")
                    assertTrue(e.outcomes[i][j].friendship in -2..2 && e.outcomes[i][j].trust in -2..2)
                }
            }
            assertTrue(Safety.childLineOk(Shared.fill(e.line, "하린이", "도윤이")), e.id)
            // 사실은 두 집에 같은 문장이라 두 아이가 모두 나오고, 한쪽 집 이야기로 치우치지 않는다
            assertTrue("{me}" in e.facts && "{friend}" in e.facts, e.id)
            assertTrue(listOf("{me}네", "{friend}네", "{me}가 쓴", "{friend}가 쓴").none { it in e.facts }, e.id)
            // 한 칸에 정답이 몰리지 않게: 우정은 오르는데 신뢰가 떨어지는 칸이 있다 (기획서)
            assertTrue(e.outcomes.flatten().any { it.friendship > 0 && it.trust <= 0 }, e.id)
        }
    }

    @Test
    fun `우정 단계와 점수`() {
        assertEquals(FriendLevel.AWKWARD, Shared.level(30))
        assertEquals(FriendLevel.ACQUAINTANCE, Shared.level(40))
        assertEquals(FriendLevel.FRIEND, Shared.level(Shared.BOND_START))
        assertEquals(FriendLevel.BEST, Shared.level(80))
        val e = Shared.events.first()
        assertEquals(66, Shared.bondAfter(50, Shared.outcome(e, 0, 0))) // +2 → +16
        assertEquals(100, Shared.bondAfter(95, Shared.outcome(e, 0, 0)))
    }

    @Test
    fun `대신 고르기는 양육 좌표에 가장 가까운 답`() {
        val e = Shared.events.first { it.id == "sandbox_shovel" }
        assertEquals(0, Shared.autoPick(e, 1.8, 1.0)) // 따뜻하고 분명 → 이야기부터
        assertEquals(2, Shared.autoPick(e, -1.0, 2.0)) // 엄함 → 둘 다 혼내기
    }

    @Test
    fun `결과는 고른 답의 기본 효과와 사건의 신뢰 변화를 더한다`() {
        val e = Shared.events.first()
        val out = Shared.outcome(e, 0, 0)
        val after = Shared.apply(ChildStats.START, e.choices[0], out, Temperament.NEUTRAL, 3)
        val base = Effects.apply(ChildStats.START, Response(2, 1), Temperament.NEUTRAL, 3)
        assertEquals(base[Stat.TRUST] + out.trust * Shared.TRUST_PER_POINT, after[Stat.TRUST], 1e-9)
    }
}
