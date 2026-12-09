package com.miriparent.engine

import kotlin.math.abs
import kotlin.math.sqrt

/**
 * 성격 경로 (PRD-v2 2-1): 기질 × 최근 4주 양육 패턴(평균 W·S, 일관성, 폭언·체벌, 무응답)으로 정한다.
 * 숨은 지표라 점수는 보이지 않고, 말투 변수와 사건 확률, 결산의 부드러운 한 줄로만 드러난다.
 * 최근 4주만 보므로 따뜻한 응답이 몇 주 이어지면 서서히 돌아온다 (회복 경로)
 */
object Personality {
    enum class Path(
        val label: String,
        val sign: String, // 결산·프로필 한 줄 (판정이 아니라 요즘 모습)
        val polite: Boolean, // 존댓말이 섞이는지
        val rough: Int, // 거칠기 0~3 (나이 상한이 있다)
        val talk: String, // 말수
    ) {
        STEADY("단단함", "요즘 자기 생각을 또박또박 말해요.", false, 0, "보통"),
        ANXIOUS("모범생형 불안", "요즘 실수를 감추려 하고, 혼날까 봐 눈치를 봐요.", true, 0, "적음"),
        REBEL("반항", "요즘 말대꾸가 늘고, 규칙을 시험해 봐요.", false, 2, "보통"),
        WITHDRAWN("위축", "요즘 말수가 줄고, 뭐든 자기 탓을 해요.", true, 0, "아주 적음"),
        AGGRESSIVE("공격성", "요즘 짜증이 늘고, 친구와 부딪히는 일이 잦아요.", false, 3, "적음"),
        NEGLECTED("방치형 무기력", "요즘 혼자 있는 시간이 길고, 뭘 해도 시큰둥해요.", false, 1, "적음"),
        ATTENTION("관심 끌기", "요즘 일부러 사고를 쳐서 관심을 끌려고 해요.", false, 2, "많음"),
        EXPLORER("자유 탐험", "요즘 하고 싶은 건 다 해 보는데, 마무리는 약해요.", false, 1, "많음"),
    }

    data class Pattern(
        val warmth: List<Int>, // 최근 4주 응답의 W (-2~2)
        val structure: List<Int>,
        val days: Int, // 살펴본 날 수
        val silentDays: Int, // 응답이 하나도 없던 날
    )

    const val MIN_RESPONSES = 5 // 이보다 적으면 아직 경로가 없다
    const val MIN_AGE = 4 // 네 살부터 경로가 드러난다

    fun scores(
        p: Pattern,
        t: Temperament,
        age: Int,
    ): Map<Path, Double> {
        val n = p.warmth.size
        if (n == 0) return mapOf(Path.NEGLECTED to (p.silentDays.toDouble() / p.days.coerceAtLeast(1)))
        val w = p.warmth.average()
        val s = p.structure.average()
        val sd = sqrt(p.structure.sumOf { (it - s) * (it - s) } / n) // 규칙의 들쭉날쭉함
        val harsh = p.warmth.count { it <= -2 }.toDouble() / n
        val silent = p.silentDays.toDouble() / p.days.coerceAtLeast(1)
        val warm = (w + 2) / 4 // 0~1
        val firm = (s + 2) / 4
        val older = if (age >= 10) 1.3 else 1.0
        return mapOf(
            Path.STEADY to warm * (1 - abs(s - 0.75) / 2.75) * (1 - harsh),
            Path.ANXIOUS to firm * (1 - warm) * 1.2,
            Path.REBEL to ((if (s >= 1.5 && w < 1) 0.5 else 0.0) + sd / 2) * older,
            Path.WITHDRAWN to harsh * 2 * (if (t.sensitivity >= t.activity) 1.2 else 0.7),
            Path.AGGRESSIVE to harsh * 2 * (if (t.activity > t.sensitivity) 1.2 else 0.7),
            Path.NEGLECTED to silent * 1.2 + (if (s <= -1.5) 0.3 else 0.0),
            Path.ATTENTION to silent * sd,
            Path.EXPLORER to warm * (1 - firm) * 1.1,
        )
    }

    /** 지금 경로. 어리거나 응답이 적으면 null */
    fun path(
        p: Pattern,
        t: Temperament,
        age: Int,
    ): Path? {
        if (age < MIN_AGE || p.warmth.size + p.silentDays < MIN_RESPONSES) return null
        return scores(p, t, age).maxBy { it.value }.key
    }

    /** 거칠기: 경로 값에 나이 상한 (어린아이는 거친 말을 거의 안 한다) */
    fun rough(
        path: Path,
        age: Int,
    ): Int =
        path.rough.coerceAtMost(
            when {
                age < 7 -> 1
                age < 13 -> 2
                else -> 3
            },
        )

    /** LLM 대사 프롬프트에 넣는 말투 변수 */
    fun prompt(
        path: Path,
        age: Int,
    ): String {
        val r = rough(path, age)
        val roughText =
            when (r) {
                0 -> "거친 말 없음"
                1 -> "가끔 투덜거림"
                2 -> "짜증 섞인 반말, 한숨"
                else -> "거친 말 ('짜증 나', '꺼져', '몰라' 수준까지. 심한 욕은 쓰지 않는다)"
            }
        return "요즘 성격: ${path.label}. 말투: ${if (path.polite) "존댓말이 섞임, " else ""}$roughText, 말수 ${path.talk}."
    }
}
