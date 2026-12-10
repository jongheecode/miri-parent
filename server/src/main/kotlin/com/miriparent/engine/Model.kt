package com.miriparent.engine

/** 기질 5축 (0~100). 부모 Big Five: 외향성→활발함, 신경성→예민함, 개방성→호기심, 성실성→끈기, 친화성→다정함 */
data class Temperament(
    val activity: Int,
    val sensitivity: Int,
    val curiosity: Int,
    val persistence: Int,
    val kindness: Int,
) {
    fun get(axis: Axis): Int =
        when (axis) {
            Axis.ACTIVITY -> activity
            Axis.SENSITIVITY -> sensitivity
            Axis.CURIOSITY -> curiosity
            Axis.PERSISTENCE -> persistence
            Axis.KINDNESS -> kindness
        }

    fun with(
        axis: Axis,
        value: Int,
    ): Temperament =
        when (axis) {
            Axis.ACTIVITY -> copy(activity = value)
            Axis.SENSITIVITY -> copy(sensitivity = value)
            Axis.CURIOSITY -> copy(curiosity = value)
            Axis.PERSISTENCE -> copy(persistence = value)
            Axis.KINDNESS -> copy(kindness = value)
        }

    companion object {
        val NEUTRAL = Temperament(50, 50, 50, 50, 50)

        fun of(values: Map<Axis, Int>) = Axis.entries.fold(NEUTRAL) { t, a -> t.with(a, values.getValue(a)) }
    }
}

enum class Axis { ACTIVITY, SENSITIVITY, CURIOSITY, PERSISTENCE, KINDNESS }

/** 상태 지표 6개 + 숨은 지표 2개(stress, trust). 모두 0~100 */
enum class Stat { ATTACHMENT, REGULATION, SELF_ESTEEM, SOCIAL, LEARNING, HEALTH, STRESS, TRUST }

data class ChildStats(
    val values: Map<Stat, Double>,
) {
    operator fun get(stat: Stat): Double = values.getValue(stat)

    fun plus(deltas: Map<Stat, Double>): ChildStats =
        ChildStats(values.mapValues { (k, v) -> (v + (deltas[k] ?: 0.0)).coerceIn(0.0, 100.0) })

    /** 응답 효과를 더한다. 끝에 가까울수록 덜 움직인다 (50에서 위로 갈수록 오름폭이, 아래로 갈수록 내림폭이 줄어든다) */
    fun plusSoft(deltas: Map<Stat, Double>): ChildStats =
        ChildStats(
            values.mapValues { (k, v) ->
                val d = deltas[k] ?: 0.0
                val room = if (d > 0) 100.0 - v else v
                val span = if (d > 0) 100.0 - Rules.SOFT_LIMIT_FROM else Rules.SOFT_LIMIT_FROM
                (v + d * minOf(1.0, room / span)).coerceIn(0.0, 100.0)
            },
        )

    companion object {
        val START =
            ChildStats(
                mapOf(
                    Stat.ATTACHMENT to 50.0,
                    Stat.REGULATION to 50.0,
                    Stat.SELF_ESTEEM to 50.0,
                    Stat.SOCIAL to 50.0,
                    Stat.LEARNING to 50.0,
                    Stat.HEALTH to 60.0,
                    Stat.STRESS to 10.0,
                    Stat.TRUST to 50.0,
                ),
            )
    }
}

/** 발달 구간과 1살당 실제 주 수 (기획서 '시간 구조') */
enum class Stage(
    val fromAge: Int,
    val toAge: Int,
    val weeksPerYear: Int,
) {
    INFANT(0, 2, 6),
    TODDLER(2, 6, 4),
    SCHOOL(6, 12, 3),
    TEEN(12, 19, 4),
    COLLEGE(19, 23, 3), // 대학생 (PRD-v2 3-2): 1살에 3주
    ADULT(23, 30, 2), // 청년: 1살에 2주
}

/** 부모 응답 하나. warmth·structure는 −2~+2, tags는 기질 적합도 규칙에 쓰인다 */
data class Response(
    val warmth: Int,
    val structure: Int,
    val tags: Set<String> = emptySet(),
    val extra: Map<Stat, Double> = emptyMap(),
) {
    init {
        require(warmth in -2..2 && structure in -2..2) { "warmth·structure는 -2~2" }
    }
}
