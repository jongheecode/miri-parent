package com.miriparent.engine

import kotlin.math.abs
import kotlin.math.max

/**
 * 커플 동시 응답 (기획서 '커플 모드'). 두 답의 효과를 반씩 합치고,
 * W·S 차이가 크면 '일관성'이 떨어진 것으로 보고 아이에게 혼란(스트레스↑, 신뢰·조절↓)을 더한다.
 */
object Couple {
    /** 두 답의 차이: W 차이와 S 차이 중 큰 쪽 */
    fun gap(
        a: Response,
        b: Response,
    ): Int = max(abs(a.warmth - b.warmth), abs(a.structure - b.structure))

    fun mismatch(
        a: Response,
        b: Response,
    ): Boolean = gap(a, b) >= Rules.COUPLE_MISMATCH_GAP

    fun deltas(
        a: Response,
        b: Response,
        t: Temperament,
        ageYears: Int,
    ): Map<Stat, Double> {
        val da = Effects.deltas(a, t, ageYears)
        val db = Effects.deltas(b, t, ageYears)
        val d = (da.keys + db.keys).associateWith { ((da[it] ?: 0.0) + (db[it] ?: 0.0)) / 2 }.toMutableMap()
        if (mismatch(a, b)) {
            d.merge(Stat.STRESS, Rules.COUPLE_MISMATCH_STRESS, Double::plus)
            d.merge(Stat.TRUST, Rules.COUPLE_MISMATCH_TRUST, Double::plus)
            d.merge(Stat.REGULATION, Rules.COUPLE_MISMATCH_REGULATION, Double::plus)
        }
        return d
    }

    fun apply(
        stats: ChildStats,
        a: Response,
        b: Response,
        t: Temperament,
        ageYears: Int,
    ): ChildStats = stats.plusSoft(deltas(a, b, t, ageYears))
}
