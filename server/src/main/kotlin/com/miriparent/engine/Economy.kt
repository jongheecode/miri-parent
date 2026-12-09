package com.miriparent.engine

import java.time.LocalDate

/**
 * 앱 캐시(콩)와 가게의 규칙 데이터 (PRD-v2 8-1). 미션은 커플이 함께 하는 일 위주: 아이를 키우는 일과 별개로 두 사람이 가까워지게.
 * 산 간식의 효과는 작고 상한이 있다. 사 주는 방식(조를 때 대응)은 양육 기록으로 남는다
 */
object Economy {
    data class MissionDef(
        val id: String,
        val title: String,
        val reward: Int,
    )

    val missions =
        listOf(
            MissionDef("question", "오늘의 질문에 둘 다 답하기", 30),
            MissionDef("selfie", "같이 찍은 사진 올리기", 20),
            MissionDef("note", "서로에게 고마운 점 한마디", 10),
        )

    fun mission(id: String) = missions.firstOrNull { it.id == id }

    /** 커플 앱의 '오늘의 질문'. 날마다 바뀌고, 가족마다 순서가 다르다 */
    val questions =
        listOf(
            "우리가 처음 만난 날, 서로의 첫인상은 어땠어?",
            "요즘 나한테 제일 고마웠던 순간은?",
            "둘이 꼭 다시 가 보고 싶은 곳은 어디야?",
            "내가 제일 귀여워 보일 때는 언제야?",
            "어릴 때 꿈은 뭐였어? 지금은?",
            "같이 먹었던 것 중에 제일 맛있었던 건?",
            "우리 아이가 나를 닮았으면 하는 점 하나, 너를 닮았으면 하는 점 하나는?",
            "요즘 마음속에 가장 큰 걱정은 뭐야?",
            "다투고 나서 어떻게 화해하는 게 제일 좋아?",
            "10년 뒤 우리는 어떤 하루를 보내고 있을까?",
            "내가 해 주는 것 중에 제일 좋아하는 건?",
            "둘이서 새로 배워 보고 싶은 게 있다면?",
            "우리 부모님에게 배우고 싶은 점과 닮고 싶지 않은 점은?",
            "가장 기억에 남는 우리 둘의 여행은?",
            "힘든 날 나에게 듣고 싶은 말은?",
            "같이 살면서 지키고 싶은 우리만의 약속 하나는?",
            "요즘 혼자만의 시간이 충분해?",
            "나에게 처음 반했던 순간은?",
            "주말 하루가 통째로 비면 뭘 하고 싶어?",
            "어릴 때 제일 행복했던 기억은?",
            "우리가 아이에게 꼭 물려주고 싶은 습관은?",
            "요즘 나한테 서운했던 거 있어? 작은 것도 괜찮아",
            "서로의 어떤 점이 제일 든든해?",
            "기념일에 받고 싶은 선물이 아니라 하고 싶은 일은?",
            "올해가 가기 전에 둘이 꼭 해 보고 싶은 것 하나는?",
            "나를 한 단어로 말하면?",
            "우리 집 가사 분담, 지금 괜찮아?",
            "최근에 나 때문에 웃었던 적 있어?",
            "아이가 사춘기가 되면 어떤 부모가 되고 싶어?",
            "오늘 하루 중 제일 좋았던 순간은?",
        )

    fun question(
        familyId: Long,
        day: LocalDate,
    ): String = questions[Math.floorMod(day.toEpochDay() + familyId * 7, questions.size.toLong()).toInt()]

    // 동네 편의점

    data class Item(
        val id: String,
        val name: String,
        val price: Int,
    )

    val snacks =
        listOf(
            Item("jelly", "곰돌이 젤리", 10),
            Item("milk", "바나나맛 우유", 15),
            Item("kimbap", "삼각김밥", 20),
            Item("chips", "감자칩", 20),
            Item("icecream", "아이스크림", 25),
        )

    const val SHOP_MIN_AGE = 3 // 3살부터 부모와 함께 (PRD-v2 8-1)
    const val DAILY_LIMIT = 2 // 하루에 사 줄 수 있는 간식
    const val CHOOSE_BUDGET = 15 // '직접 골라 봐'로 정해 주는 콩
    const val HEAVY_WEEK = 3 // 최근 7일에 이만큼 넘게 사면 건강이 조금 떨어진다

    fun snack(id: String) = snacks.firstOrNull { it.id == id }

    /** 오늘 아이가 조르는 간식. 같은 날에는 같은 걸 조른다 */
    fun wants(
        seed: Long,
        day: LocalDate,
    ): Item = snacks[Math.floorMod(seed + day.toEpochDay() * 31, snacks.size.toLong()).toInt()]

    fun begLine(item: Item) = "이거 사 줘! ${item.name}!"

    /** 조를 때 부모 대응 */
    enum class Reply { BUY, SUGGEST, NO, CHOOSE }

    data class Outcome(
        val bought: Item?,
        val line: String,
    )

    /**
     * 부모 대응에 대한 아이 반응. 끈기가 높은 아이는 거절이나 다른 권유에 더 아쉬워한다.
     * [other]는 SUGGEST일 때 부모가 권한 간식
     */
    fun respond(
        reply: Reply,
        wanted: Item,
        other: Item?,
        temperament: Temperament,
    ): Outcome {
        val stubborn = temperament.persistence >= 60
        return when (reply) {
            Reply.BUY -> Outcome(wanted, "와! 고마워! 아껴 먹을게.")
            Reply.SUGGEST -> {
                val pick = other ?: wanted
                when {
                    pick == wanted -> Outcome(wanted, "와! 고마워! 아껴 먹을게.")
                    stubborn -> Outcome(pick, "${wanted.name} 먹고 싶었는데... 그래도 ${pick.name}도 좋아.")
                    else -> Outcome(pick, "${pick.name}? 좋아! 이것도 맛있겠다.")
                }
            }
            Reply.NO ->
                Outcome(
                    null,
                    if (stubborn) "치... 다음엔 꼭 사 줘. 약속이야." else "알았어... 다음에 사 줘.",
                )
            Reply.CHOOSE -> {
                val pick = if (wanted.price <= CHOOSE_BUDGET) wanted else snacks.filter { it.price <= CHOOSE_BUDGET }.maxBy { it.price }
                Outcome(pick, "콩 ${CHOOSE_BUDGET}개 안에서... 나는 ${pick.name}! 내가 골랐어!")
            }
        }
    }

    /** 간식의 작은 효과: 그날 첫 간식이면 스트레스 조금↓, 한 주에 너무 자주면 건강 조금↓ */
    fun snackEffect(
        boughtToday: Int,
        boughtThisWeek: Int,
    ): Map<Stat, Double> =
        buildMap {
            if (boughtToday == 1) put(Stat.STRESS, -1.0)
            if (boughtThisWeek > HEAVY_WEEK) put(Stat.HEALTH, -1.0)
        }

    /** 주간 결산 한 줄: 이번 주 간식 횟수와 조를 때 대응의 경향. 장 보러 간 적이 없으면 null */
    fun weekLine(replies: List<Reply>, bought: Int): String? {
        if (replies.isEmpty()) return null
        val top = replies.groupingBy { if (it == Reply.CHOOSE) Reply.SUGGEST else it }.eachCount().maxBy { it.value }
        val how =
            when {
                top.value * 2 <= replies.size -> "조를 때마다 다르게 대응했어요"
                top.key == Reply.BUY -> "조를 때 대부분 사 줬어요"
                top.key == Reply.NO -> "조를 때 대부분 안 된다고 했어요"
                else -> "조를 때 다른 걸 권하거나 직접 고르게 했어요"
            }
        return "이번 주 간식 ${bought}번, $how."
    }

    // 백화점 옷 (2단계): 외형만 바뀐다. 지표 효과는 없다 (PRD-v2 8-1)

    data class Cloth(
        val id: String,
        val name: String,
        val price: Int,
        val shirt: String, // 홈 캐릭터 윗옷 색
    )

    val clothes =
        listOf(
            Cloth("yellow", "노란 티셔츠", 30, "#F2C14E"),
            Cloth("mint", "민트 맨투맨", 40, "#7CC6B4"),
            Cloth("pink", "분홍 카디건", 40, "#EE9AB0"),
            Cloth("navy", "남색 후드티", 50, "#3E4F7A"),
            Cloth("red", "빨간 니트", 50, "#C8503C"),
            Cloth("white", "하얀 셔츠", 60, "#F4F1EA"),
        )

    const val TEEN_AGE = 13 // 이때부터 "내가 고를래"

    fun cloth(id: String?) = clothes.firstOrNull { it.id == id }

    /** 아이가 좋아하는 옷. 아이마다 다르고 자라도 그대로다 */
    fun favorite(seed: Long): Cloth = clothes[Math.floorMod(seed * 13 + 5, clothes.size.toLong()).toInt()]

    fun clothLine(
        cloth: Cloth,
        favorite: Boolean,
        age: Int,
    ): String =
        when {
            age >= TEEN_AGE && favorite -> "오, 이거 괜찮네. 고마워."
            age >= TEEN_AGE -> "음... 내 취향은 아닌데. 다음엔 내가 고를래."
            favorite -> "와! ${cloth.name}! 나 이거 제일 좋아!"
            else -> "고마워! 예쁘다."
        }
}
