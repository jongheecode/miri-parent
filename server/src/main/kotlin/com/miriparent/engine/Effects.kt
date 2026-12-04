package com.miriparent.engine

/**
 * 부모 응답 하나가 지표를 바꾸는 양.
 * Δ지표 = 기본 효과(W, S) × 기질 적합도 × 나이 가중치  (+ 이벤트 선택지의 고유 효과)
 */
object Effects {
    private val tagEffects =
        mapOf(
            Rules.TAG_RESTRICT_OUTING to mapOf(Stat.SOCIAL to -1.0),
            Rules.TAG_DISMISS_QUESTION to mapOf(Stat.LEARNING to -1.0),
            Rules.TAG_SMALL_GOAL_PRAISE to mapOf(Stat.LEARNING to 1.0),
        )

    fun base(r: Response): Map<Stat, Double> {
        val w = r.warmth.toDouble()
        val s = r.structure
        val fit = Rules.structureFit(s)
        val over = s == 2
        val d = mutableMapOf<Stat, Double>()
        d[Stat.ATTACHMENT] = Rules.W_ATTACHMENT * w
        d[Stat.SELF_ESTEEM] = Rules.W_SELF_ESTEEM * w
        d[Stat.TRUST] = Rules.W_TRUST * w + if (over && r.warmth <= 0) Rules.S_OVER_TRUST else 0.0
        d[Stat.STRESS] =
            (if (w > 0) -Rules.W_STRESS_RELIEF * w else -w * Rules.W_STRESS_HURT) +
            if (over) Rules.S_OVER_STRESS else 0.0
        d[Stat.REGULATION] = Rules.S_REGULATION * fit
        d[Stat.LEARNING] = Rules.S_LEARNING * fit
        for (tag in r.tags) tagEffects[tag]?.forEach { (k, v) -> d.merge(k, v, Double::plus) }
        r.extra.forEach { (k, v) -> d.merge(k, v, Double::plus) }
        return d
    }

    /** 지표별 배율: 기질 적합도 × 나이 가중치 */
    fun multipliers(
        r: Response,
        t: Temperament,
        ageYears: Int,
    ): Map<Stat, Double> {
        val m = mutableMapOf<Stat, Double>()

        fun times(
            stat: Stat,
            k: Double,
        ) = m.merge(stat, k, Double::times)
        val stage = AgeClock.stageOf(ageYears)

        // 나이 가중치
        if (stage == Stage.INFANT) {
            listOf(Stat.ATTACHMENT, Stat.SELF_ESTEEM, Stat.TRUST).forEach { times(it, Rules.INFANT_WARMTH_WEIGHT) }
        }
        if (stage == Stage.TEEN && r.structure == 2) times(Stat.STRESS, Rules.TEEN_OVER_STRUCTURE_WEIGHT)

        // 기질 적합도
        if (t.sensitivity >= Rules.HIGH && r.structure == 2 && r.warmth <= 0) {
            times(Stat.STRESS, Rules.FIT_SENSITIVE_CONTROL_STRESS)
        }
        if (t.sensitivity >= Rules.HIGH && r.warmth == 2) times(Stat.REGULATION, Rules.FIT_SENSITIVE_WARMTH_REGULATION)
        if (t.activity >= Rules.HIGH && Rules.TAG_RESTRICT_OUTING in r.tags) {
            times(Stat.SOCIAL, Rules.FIT_ACTIVE_RESTRICT_SOCIAL)
        }
        if (t.curiosity >= Rules.HIGH && Rules.TAG_DISMISS_QUESTION in r.tags) {
            times(Stat.LEARNING, Rules.FIT_CURIOUS_DISMISS_LEARNING)
        }
        if (t.persistence <= Rules.LOW && Rules.TAG_SMALL_GOAL_PRAISE in r.tags) {
            times(Stat.LEARNING, Rules.FIT_LOW_PERSISTENCE_SMALL_GOAL_LEARNING)
        }
        return m
    }

    fun deltas(
        r: Response,
        t: Temperament,
        ageYears: Int,
    ): Map<Stat, Double> {
        val m = multipliers(r, t, ageYears)
        return base(r).mapValues { (k, v) -> v * (m[k] ?: 1.0) }
    }

    fun apply(
        stats: ChildStats,
        r: Response,
        t: Temperament,
        ageYears: Int,
    ): ChildStats = stats.plusSoft(deltas(r, t, ageYears))
}
