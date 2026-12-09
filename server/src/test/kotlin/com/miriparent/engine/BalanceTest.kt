package com.miriparent.engine

import org.junit.jupiter.api.Test
import kotlin.test.assertTrue

/**
 * 28주 밸런스 목표 (Phase 7). 수치를 바꾸면 여기서 먼저 깨진다. 표는 build/balance-report.md
 * - 어떤 양육이든 지표가 0·100에 붙어 버리지 않는다 (스트레스 0은 '편안함'이라 허용)
 * - 따뜻함 > 섞음 > 무작위 > 엄함 순으로 애착이 높다
 * - 엄하면 스트레스가 쌓이고 위기가 열린다. 허용하면 애착은 높지만 정서 조절이 낮다 (바움린드 유형)
 * - 같은 엄한 양육에도 예민한 아이가 더 힘들다 (기질 적합도)
 * - 61개 이벤트가 모두 어떤 양육에서든 한 번은 나온다
 */
class BalanceTest {
    // 시뮬레이션은 무거워서 테스트 클래스마다 한 번만 돌린다 (JUnit은 메서드마다 새 인스턴스를 만든다)
    companion object {
        private val rows by lazy { BalanceReport.run() }
        private val full by lazy { BalanceReport.run(span = BalanceReport.fullDays).also { BalanceReport.write(rows, it) } }
    }

    private fun row(
        policy: String,
        temperament: String = "보통",
    ) = rows.first { it.policy == policy && it.temperament == temperament }

    @Test
    fun `지표가 끝에 붙어 버리지 않는다`() {
        rows.forEach { r ->
            Stat.entries.filter { it != Stat.STRESS }.forEach { s ->
                assertTrue(r.pinnedDays.getValue(s) <= 5, "${r.policy}/${r.temperament} $s ${r.pinnedDays[s]}일")
            }
        }
    }

    @Test
    fun `양육 방식에 따라 애착이 갈린다`() {
        val att = listOf("따뜻함", "섞음", "무작위", "엄함").map { row(it).final.getValue(Stat.ATTACHMENT) }
        assertTrue(att.zipWithNext().all { (a, b) -> a > b + 2 }, att.toString())
        assertTrue(att.first() in 65.0..90.0 && att.last() < 40, att.toString())
    }

    @Test
    fun `엄하면 스트레스와 위기, 허용하면 낮은 정서 조절`() {
        val strict = row("엄함")
        val warm = row("따뜻함")
        val loose = row("허용")
        assertTrue(strict.final.getValue(Stat.STRESS) >= 50 && strict.crises >= 10)
        assertTrue(warm.final.getValue(Stat.STRESS) <= 20 && warm.crises == 0)
        assertTrue(loose.final.getValue(Stat.REGULATION) < 45 && loose.final.getValue(Stat.ATTACHMENT) > 60)
        assertTrue(loose.crises >= 5)
    }

    @Test
    fun `예민한 아이에게 엄한 양육은 더 힘들다`() {
        assertTrue(row("엄함", "예민").final.getValue(Stat.STRESS) > row("엄함").final.getValue(Stat.STRESS) + 3)
    }

    @Test
    fun `모든 이벤트가 나온다`() {
        val seen = rows.flatMap { it.seen }.toSet()
        // 28주(0~5세) 안에 시작하는 이벤트만. 시즌 이벤트는 실제 날짜에만 나온다
        val calendarFree = Catalog.events.filter { it.type != EventType.SEASON && it.condition.minAge <= 5 }
        assertTrue(
            calendarFree.all { it.id in seen },
            calendarFree
                .map { it.id }
                .filter { it !in seen }
                .toString(),
        )
    }

    @Test
    fun `0~17세 전체로 돌려도 지표가 끝에 붙지 않고, 시즌 외 모든 이벤트가 나온다`() {
        full.forEach { r ->
            Stat.entries.filter { it != Stat.STRESS }.forEach { s ->
                assertTrue(r.pinnedDays.getValue(s) <= 10, "${r.policy}/${r.temperament} $s ${r.pinnedDays[s]}일")
            }
        }
        val seen = full.flatMap { it.seen }.toSet()
        // 성격 경로가 걸린 사건은 정해진 양육만 하는 정책으로는 안 나올 수 있어서, 경로를 맞추면 열리는지 따로 본다
        val missing = Catalog.events.filter { it.type != EventType.SEASON && it.condition.paths.isEmpty() && it.id !in seen }.map { it.id }
        assertTrue(missing.isEmpty(), missing.toString())
        Catalog.events.filter { it.condition.paths.isNotEmpty() }.forEach { e ->
            val c = e.condition
            val stats = ChildStats(Stat.entries.associateWith { s -> c.maxStats[s] ?: c.minStats[s] ?: 50.0 })
            val ctx = EventContext(c.minAge, stats, Temperament(50, 50, 50, 50, 50), setOf("home", "park", "academy", "school"), path = c.paths.first())
            assertTrue(EventRules.matches(c, ctx), e.id)
            assertTrue(!EventRules.matches(c, ctx.copy(path = null)), "${e.id}: 경로 없이는 열리지 않는다")
        }
        val f = { p: String -> full.first { it.policy == p && it.temperament == "보통" } }
        assertTrue(f("따뜻함").final.getValue(Stat.ATTACHMENT) > f("엄함").final.getValue(Stat.ATTACHMENT) + 20)
    }
}
