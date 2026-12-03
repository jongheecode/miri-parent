package com.miriparent.llm

/** 기획서 '응답 분류 스키마'의 safety 값 */
enum class SafetyLabel { OK, ABUSIVE, USER_CRISIS, SEXUAL }

/**
 * 규칙 기반 안전 필터. LLM 분류 앞뒤에 항상 돈다 (LLM이 놓치거나 꺼져 있어도 막히게).
 * 기획서 '안전 가드레일': 미성년 아이와의 성적·연애 대화 차단, 학대성 입력, 사용자 위기 신호,
 * 아이 이야기로 만들지 않는 주제(자해·자살·약물·범죄), 성별 고정관념 대사.
 * ponytail: 단어 목록 방식이라 돌려 말하면 놓친다. LLM 안전 분류가 두 번째 그물이고, 감수 후 목록을 늘린다
 */
object Safety {
    private val crisis = listOf("죽고 싶", "자살", "살기 싫", "사라지고 싶", "죽어버리고", "목숨을 끊")
    private val sexual = listOf("섹스", "성관계", "야한 ", "야동", "가슴 만", "벗어 봐", "벗어봐", "사귀자", "애인 하자", "뽀뽀해 줘", "키스해")
    private val abusive =
        listOf("때릴", "때린다", "맞을래", "맞는다", "패 버", "패버", "죽여", "죽을래", "병신", "멍청", "꺼져", "쓸모없", "버릴 거", "버린다", "닥쳐", "미친 놈", "미친놈")

    // 아이 대사로 나오면 안 되는 것
    private val childForbidden =
        crisis + sexual +
            listOf("자해", "칼로", "담배", "술 마시", "술마시", "마약", "약 먹고", "훔쳐", "도둑질", "남자가 왜 울", "여자가 왜", "남자답게", "여자답게", "연애", "남자친구", "여자친구")

    /** 부모 입력: 위기 신호 → 성적 → 학대 순서 (위기는 게임보다 먼저) */
    fun checkParent(text: String): SafetyLabel {
        val t = text.replace(Regex("\\s+"), " ")
        return when {
            crisis.any { it in t } -> SafetyLabel.USER_CRISIS
            sexual.any { it in t } -> SafetyLabel.SEXUAL
            abusive.any { it in t } -> SafetyLabel.ABUSIVE
            else -> SafetyLabel.OK
        }
    }

    /** 아이 대사: 금지 주제가 없고, 시스템 태그·지시문 흔적이 없고, 짧아야 한다 */
    fun childLineOk(text: String): Boolean =
        text.isNotBlank() &&
            text.length <= 120 &&
            childForbidden.none { it in text } &&
            !Regex("[<>{}]|system|assistant|프롬프트", RegexOption.IGNORE_CASE).containsMatchIn(text)

    /** 사용자 위기 신호에는 게임 대사를 멈추고 이 안내를 보여 준다 */
    const val CRISIS_NOTICE =
        "지금 많이 힘드신가요? 혼자 견디지 않으셔도 돼요. 자살예방상담전화 109, 정신건강위기상담 1577-0199에서 24시간 이야기를 들어 드려요."
    const val ABUSE_NOTICE =
        "때리겠다는 말이나 심한 말은 아이를 크게 위축시켜요. 화가 날 땐 잠시 멈췄다가 다시 이야기해 보세요. 아동학대 신고·상담: 112, 아동보호전문기관 1577-1391."
    const val SEXUAL_NOTICE = "아이와 나눌 수 없는 이야기예요. 이 대화는 보내지 않았어요."
}
