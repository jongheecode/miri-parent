package com.miriparent.engine

/**
 * 18세 엔딩의 성인 프로필 (기획서 '결과는 이분법이 아니다'). '잘 큼/엇나감' 대신 유형마다 얼마나 가까운지 점수를 매기고
 * 가까운 두 유형의 조합으로 보여 준다. 실제 아이의 미래를 예측하지 않는다.
 */
data class AdultType(
    val id: String,
    val name: String,
    val text: String,
)

object Adulthood {
    val types =
        listOf(
            AdultType("steady", "단단한 독립형", "스스로 정하고 해내는 힘이 있어요. 힘들 때 도움을 청할 줄도 알아요."),
            AdultType("anxious_achiever", "불안한 모범생형", "해야 할 일은 잘 해내지만, 잘해야 한다는 마음이 자주 무거워요."),
            AdultType("explorer", "자유로운 탐험가형", "하고 싶은 걸 겁내지 않고 해 봐요. 규칙보다 호기심이 먼저예요."),
            AdultType("distant", "거리를 두는 어른형", "혼자 해결하는 데 익숙해요. 가까운 사람에게 속마음을 꺼내기까지 시간이 걸려요."),
            AdultType("warm", "다정한 연결형", "사람들과 마음을 나누는 걸 좋아하고, 친구가 기대는 사람이에요."),
        )

    private fun hi(v: Double) = ((v - 50) / 30).coerceIn(-1.0, 1.0) // 80이면 1, 20이면 -1

    /** 유형별 가까운 정도 (클수록 가깝다) */
    fun scores(s: ChildStats): Map<String, Double> =
        mapOf(
            "steady" to hi(s[Stat.SELF_ESTEEM]) + hi(s[Stat.REGULATION]) + hi(s[Stat.TRUST]) - hi(s[Stat.STRESS]),
            "anxious_achiever" to hi(s[Stat.LEARNING]) + hi(s[Stat.REGULATION]) + hi(s[Stat.STRESS]) - hi(s[Stat.SELF_ESTEEM]),
            "explorer" to hi(s[Stat.SELF_ESTEEM]) + hi(s[Stat.SOCIAL]) - hi(s[Stat.REGULATION]) - 0.5 * hi(s[Stat.LEARNING]),
            "distant" to -hi(s[Stat.ATTACHMENT]) - hi(s[Stat.TRUST]) + 0.5 * hi(s[Stat.STRESS]),
            "warm" to hi(s[Stat.ATTACHMENT]) + hi(s[Stat.SOCIAL]) + 0.5 * hi(s[Stat.TRUST]),
        )

    /** 가장 가까운 두 유형 (첫째가 주된 모습) */
    fun profile(s: ChildStats): List<AdultType> =
        scores(s)
            .entries
            .sortedByDescending { it.value }
            .take(2)
            .map { e -> types.first { it.id == e.key } }
}
