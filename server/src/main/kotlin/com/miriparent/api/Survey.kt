package com.miriparent.api

import kotlin.math.roundToInt

/**
 * 성격 설문: Mini-IPIP 20문항 (Donnellan et al., 2006. IPIP 문항이라 공개 도메인).
 * 문항 문장은 앱(apps/mobile/src/survey.ts)에 같은 순서로 있다. 서버는 채점 열쇠만 가진다.
 * 답은 1~5, 역문항은 6−답. 축마다 4문항 합(4~20)을 0~100으로 바꾼다. 문항별 답은 저장하지 않는다.
 */
object Survey {
    enum class Factor { EXTRAVERSION, AGREEABLENESS, CONSCIENTIOUSNESS, NEUROTICISM, OPENNESS }

    private data class Key(
        val factor: Factor,
        val reversed: Boolean,
    )

    private val E = Factor.EXTRAVERSION
    private val A = Factor.AGREEABLENESS
    private val C = Factor.CONSCIENTIOUSNESS
    private val N = Factor.NEUROTICISM
    private val O = Factor.OPENNESS

    private val keys =
        listOf(
            Key(E, false),
            Key(A, false),
            Key(C, false),
            Key(N, false),
            Key(O, false),
            Key(E, true),
            Key(A, true),
            Key(C, true),
            Key(N, true),
            Key(O, true),
            Key(E, false),
            Key(A, false),
            Key(C, false),
            Key(N, false),
            Key(O, true),
            Key(E, true),
            Key(A, true),
            Key(C, true),
            Key(N, true),
            Key(O, true),
        )

    val size = keys.size

    fun score(answers: List<Int>): Map<Factor, Int> {
        require(answers.size == keys.size) { "문항은 ${keys.size}개" }
        require(answers.all { it in 1..5 }) { "답은 1~5" }
        return Factor.entries.associateWith { f ->
            val sum = keys.indices.filter { keys[it].factor == f }.sumOf { i -> if (keys[i].reversed) 6 - answers[i] else answers[i] }
            ((sum - 4) * 100.0 / 16).roundToInt()
        }
    }
}
