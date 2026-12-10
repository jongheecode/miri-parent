package com.miriparent.engine

import java.io.File
import kotlin.math.roundToInt

/**
 * 28주(0~5세, 196일) 밸런스 점검 (build-plan Phase 7). 부모 유형 × 기질 × 시드로 배속 모드를 돌려
 * 최종 지표, 100·0에 붙어 있던 날 수, 위기 이벤트 횟수, 받은 이벤트 종류를 표로 만든다.
 * BalanceTest가 목표를 확인하고, 표는 build/balance-report.md로 남긴다.
 */
object BalanceReport {
    val days = AgeClock.firstDayOfAge(6) // MVP 28주 (0~5세)
    val fullDays = AgeClock.firstDayOfAge(AgeClock.MAX_AGE) // 0~29세 전체 (청년까지)

    /** 실제 부모처럼 섞어 답한다: 대체로 따뜻하지만 가끔 엄하거나 놓친다 */
    val MIXED =
        Policy { e, day, rnd ->
            when (rnd.nextInt(10)) {
                0 -> null
                1, 2 -> Policies.STRICTEST.answer(e, day, rnd)
                3, 4 -> Policies.RANDOM.answer(e, day, rnd)
                else -> Policies.WARMEST.answer(e, day, rnd)
            }
        }

    /** 학원을 허락하는 답이 있으면 그걸 고른다 (학원 이벤트가 열리는지 보려고) */
    val OPENER =
        Policy { e, day, rnd -> e.choices.firstOrNull { it.opens.isNotEmpty() } ?: Policies.WARMEST.answer(e, day, rnd) }

    val policies =
        linkedMapOf(
            "따뜻함" to Policies.WARMEST,
            "섞음" to MIXED,
            "무작위" to Policies.RANDOM,
            "엄함" to Policies.STRICTEST,
            "허용" to Policies.LOOSEST,
            "학원 허락" to OPENER,
        )

    val temperaments =
        linkedMapOf(
            "보통" to Temperament.NEUTRAL,
            "예민" to Temperament(50, 80, 50, 50, 50),
            "활발·호기심" to Temperament(80, 40, 80, 50, 50),
            "끈기 낮음" to Temperament(50, 50, 50, 25, 60),
        )

    data class Row(
        val policy: String,
        val temperament: String,
        val final: Map<Stat, Double>,
        val pinnedDays: Map<Stat, Int>, // 0이나 100에 붙어 있던 날
        val crises: Int,
        val distinctEvents: Int,
        val seen: Set<String>,
    )

    fun run(
        seeds: List<Long> = (1L..8L).toList(),
        span: Int = days,
    ): List<Row> {
        val sim = Simulator(Catalog.events, Catalog.places)
        val crisisIds =
            Catalog.events
                .filter { it.type == EventType.CRISIS }
                .map { it.id }
                .toSet()
        return policies.flatMap { (pName, policy) ->
            temperaments.map { (tName, t) ->
                val runs = seeds.map { sim.run(t, it, span, policy) }
                Row(
                    pName,
                    tName,
                    Stat.entries.associateWith { s -> runs.map { it.last().stats[s] }.average() },
                    Stat.entries.associateWith { s ->
                        runs.map { r -> r.count { it.stats[s] <= 0.0 || it.stats[s] >= 100.0 } }.average().roundToInt()
                    },
                    runs.map { r -> r.count { it.eventId in crisisIds } }.average().roundToInt(),
                    runs.map { r -> r.mapNotNull { it.eventId }.toSet().size }.average().roundToInt(),
                    runs.flatMap { r -> r.mapNotNull { it.eventId } }.toSet(),
                )
            }
        }
    }

    private val names =
        mapOf(
            Stat.ATTACHMENT to "애착",
            Stat.REGULATION to "조절",
            Stat.SELF_ESTEEM to "자존감",
            Stat.SOCIAL to "사회성",
            Stat.LEARNING to "학습",
            Stat.HEALTH to "건강",
            Stat.STRESS to "스트레스",
            Stat.TRUST to "신뢰",
        )

    fun markdown(
        rows: List<Row>,
        title: String = "28주 밸런스 점검 (0~5세, ${days}일, 시드 8개 평균)",
    ): String =
        buildString {
            appendLine("# $title")
            appendLine()
            appendLine("최종 지표 (괄호: 0 또는 100에 붙어 있던 날 수). 위기: 위기 이벤트를 받은 날 수. 종류: 받은 이벤트 종류 수")
            appendLine()
            appendLine("| 부모 | 기질 | " + Stat.entries.joinToString(" | ") { names.getValue(it) } + " | 위기 | 종류 |")
            appendLine("| --- | --- | " + Stat.entries.joinToString(" | ") { "---:" } + " | ---: | ---: |")
            rows.forEach { r ->
                append("| ${r.policy} | ${r.temperament} | ")
                append(
                    Stat.entries.joinToString(" | ") { s ->
                        val p = r.pinnedDays.getValue(s)
                        "${r.final.getValue(s).roundToInt()}" + if (p > 0) " ($p)" else ""
                    },
                )
                appendLine(" | ${r.crises} | ${r.distinctEvents} |")
            }
            val seen = rows.flatMap { it.seen }.toSet()
            val never = Catalog.events.map { it.id }.filter { it !in seen }
            appendLine()
            appendLine("한 번도 나오지 않은 이벤트: " + never.ifEmpty { listOf("없음") }.joinToString(", "))
        }

    fun write(
        rows: List<Row>,
        full: List<Row>? = null,
    ) {
        File("build").mkdirs()
        val text =
            markdown(rows) +
                (full?.let { System.lineSeparator() + markdown(it, "전체 0~17세 (${fullDays}일, 시드 8개 평균)") } ?: "")
        File("build/balance-report.md").writeText(text)
    }
}
