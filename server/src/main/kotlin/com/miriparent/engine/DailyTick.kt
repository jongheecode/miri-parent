package com.miriparent.engine

data class DayState(
    val stats: ChildStats,
    val temperament: Temperament,
    val grandparentCare: Boolean,
)

/** 하루가 지날 때 (새벽 작업). 부모 응답과 별개로 일어나는 변화만 다룬다 */
object DailyTick {
    // 상태가 오래 높으면 기질이 조금씩 따라 움직인다 (지표 → 기질 축, 방향)
    private val drift =
        listOf(
            Triple(Stat.STRESS, Axis.SENSITIVITY, +1),
            Triple(Stat.REGULATION, Axis.SENSITIVITY, -1),
            Triple(Stat.SOCIAL, Axis.ACTIVITY, +1),
            Triple(Stat.LEARNING, Axis.CURIOSITY, +1),
            Triple(Stat.SELF_ESTEEM, Axis.PERSISTENCE, +1),
            Triple(Stat.ATTACHMENT, Axis.KINDNESS, +1),
        )

    /**
     * @param daysSinceBirth 오늘이 태어난 지 며칠째인지
     * @param daysSinceLastResponse 마지막 부모 응답 뒤로 지난 날 수
     */
    fun tick(
        stats: ChildStats,
        temperament: Temperament,
        born: Temperament,
        daysSinceBirth: Int,
        daysSinceLastResponse: Int,
    ): DayState {
        // 부재 처리: 3일 넘게 답이 없으면 조부모 돌봄. 벌칙 없이 변화만 멈춘다
        if (daysSinceLastResponse > Rules.ABSENCE_DAYS_FOR_GRANDPARENT) {
            return DayState(stats, temperament, grandparentCare = true)
        }
        val back =
            Stat.entries
                .filter { it != Stat.STRESS }
                .associateWith { Rules.DAILY_RETURN * (ChildStats.START[it] - stats[it]) }
        val next = stats.plus(back + (Stat.STRESS to -Rules.DAILY_STRESS_RECOVERY))
        var t = temperament
        if (daysSinceBirth > 0 && daysSinceBirth % Rules.TEMPERAMENT_DRIFT_EVERY_DAYS == 0) {
            for ((stat, axis, dir) in drift) {
                if (next[stat] >= Rules.TEMPERAMENT_STATE_THRESHOLD) {
                    val lo = born.get(axis) - Rules.TEMPERAMENT_DRIFT_MAX
                    val hi = born.get(axis) + Rules.TEMPERAMENT_DRIFT_MAX
                    t = t.with(axis, (t.get(axis) + dir).coerceIn(maxOf(0, lo), minOf(100, hi)))
                }
            }
        }
        return DayState(next, t, grandparentCare = false)
    }
}
