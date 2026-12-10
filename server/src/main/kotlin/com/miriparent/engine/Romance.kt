package com.miriparent.engine

/**
 * 성인 관계와 다음 판 (PRD-v2 3-3, 3-4). 연애는 두 아이가 모두 19살 이상일 때만 열린다 (미성년 연애 서사는 만들지 않는다).
 * 친구 가족의 아이와 어릴 때부터 쌓인 우정이 단짝이면 연애가 시작되고, 시간이 지나 청혼 → 두 집 동의 → 결혼식 → 출산.
 * 출산이 이 판의 엔딩이고, 두 집은 각자 손주를 0살부터 키운다 (두 AI 아이의 기질을 반씩)
 */
object Romance {
    enum class Stage { DATING, PROPOSED, MARRIED, BORN, DECLINED }

    const val MIN_AGE = 19 // 성인만
    const val START_BOND = 75 // 단짝
    const val PROPOSE_AFTER_DAYS = 14 // 연애 시작 뒤 이만큼 지나고
    const val PROPOSE_MIN_AGE = 24 // 둘 다 이 나이가 되면 결혼 이야기
    const val BIRTH_AFTER_DAYS = 7 // 결혼식 뒤 신혼, 그리고 출산

    fun canStart(
        ageA: Int,
        ageB: Int,
        bond: Int,
    ) = ageA >= MIN_AGE && ageB >= MIN_AGE && bond >= START_BOND

    fun canPropose(
        ageA: Int,
        ageB: Int,
        datingDays: Long,
    ) = ageA >= PROPOSE_MIN_AGE && ageB >= PROPOSE_MIN_AGE && datingDays >= PROPOSE_AFTER_DAYS

    /** 손주 이름 (두 집이 같은 아이를 각자 키우므로 시드로 정한다) */
    private val names = listOf("서아", "하준", "지우", "도하", "이안", "윤슬", "시우", "하람")

    fun grandchildName(seed: Long) = names[Math.floorMod(seed, names.size.toLong()).toInt()]

    /** 단계마다 부모에게 보이는 아이의 말 (성인 말투) */
    fun line(
        stage: Stage,
        partner: String,
    ): String =
        when (stage) {
            Stage.DATING -> "엄마, 나 요즘 ${partner}랑 만나. 어릴 때 친구였던 그 ${partner}."
            Stage.PROPOSED -> "나 ${partner}랑 결혼하고 싶어. 두 집 다 허락해 주면 좋겠어."
            Stage.MARRIED -> "와 줘서 고마워. 키워 줘서 고마워."
            Stage.BORN -> "우리 아이가 태어났어. 엄마 아빠가 나를 키운 것처럼 키워 볼게."
            Stage.DECLINED -> "…알았어. 조금 더 생각해 볼게."
        }
}
