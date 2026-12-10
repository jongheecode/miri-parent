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
            MissionDef("answer", "아이가 먼저 건넨 말에 답하기", 10), // 커플 미션 위주에 아이 미션 하나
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

    // 같이 장 보기: 동네 편의점, 서점, 장난감 가게 (PRD-v2 8-1)

    /** 가게마다 열리는 나이, '직접 골라 봐' 예산, 하루에 사 줄 수 있는 횟수 */
    enum class Shop(
        val title: String,
        val minAge: Int,
        val maxAge: Int,
        val budget: Int,
        val dailyLimit: Int,
        val noun: String, // 결산 문장: "이번 주 간식 3번"
    ) {
        STORE("동네 편의점", 3, 99, 15, 2, "간식"),
        BOOKS("서점", 4, 99, 20, 1, "책"),
        TOYS("장난감 가게", 1, 12, 30, 1, "장난감"),
    }

    data class Item(
        val id: String,
        val name: String,
        val price: Int,
        val shop: Shop = Shop.STORE,
    )

    val items =
        listOf(
            Item("jelly", "곰돌이 젤리", 10),
            Item("milk", "바나나맛 우유", 15),
            Item("kimbap", "삼각김밥", 20),
            Item("chips", "감자칩", 20),
            Item("icecream", "아이스크림", 25),
            Item("picturebook", "공룡 그림책", 20, Shop.BOOKS),
            Item("stickers", "스티커 색칠북", 15, Shop.BOOKS),
            Item("story", "옛날이야기 동화책", 25, Shop.BOOKS),
            Item("science", "어린이 과학 잡지", 20, Shop.BOOKS),
            Item("ball", "말랑 공", 20, Shop.TOYS),
            Item("blocks", "블록 세트", 40, Shop.TOYS),
            Item("doll", "토끼 인형", 30, Shop.TOYS),
            Item("car", "소방차 장난감", 35, Shop.TOYS),
        )

    val snacks get() = itemsOf(Shop.STORE)

    fun itemsOf(shop: Shop) = items.filter { it.shop == shop }

    const val SHOP_MIN_AGE = 3 // 편의점은 3살부터 부모와 함께
    const val DAILY_LIMIT = 2 // 편의점 하루 간식
    const val CHOOSE_BUDGET = 15 // 편의점 '직접 골라 봐' 콩
    const val HEAVY_WEEK = 3 // 최근 7일에 이만큼 넘게 간식을 사면 건강이 조금 떨어진다
    const val BOOKS_WEEK = 2 // 책의 학습 흥미 효과는 한 주에 두 권까지
    const val SOOTHE_FROM = 3 // 최근 7일에 조를 때 바로 사 준 횟수가 이만큼이면 '보상으로 달래기'

    fun snack(id: String) = items.firstOrNull { it.id == id }

    /** 오늘 아이가 조르는 물건. 같은 날 같은 가게에서는 같은 걸 조른다 */
    fun wants(
        seed: Long,
        day: LocalDate,
        shop: Shop = Shop.STORE,
    ): Item {
        val list = itemsOf(shop)
        return list[Math.floorMod(seed + day.toEpochDay() * 31 + shop.ordinal * 7, list.size.toLong()).toInt()]
    }

    /** 조를 때마다 바로 사 줬으면 '보상으로 달래기'가 되고 더 크게 조른다 */
    fun soothed(buysOnBegThisWeek: Int) = buysOnBegThisWeek >= SOOTHE_FROM

    fun begLine(
        item: Item,
        soothed: Boolean = false,
        age: Int = 7,
    ) = when {
        age <= 1 -> if (soothed) "줘어! (바닥에 드러눕는다)" else "이거 줘!"
        age == 2 -> if (soothed) "사 줘어! (바닥에 드러눕는다)" else "이거 사 줘!"
        age == 3 && soothed -> "안 사 주면 안 가!"
        soothed -> "${item.name} 안 사 주면 집에 안 갈 거야!"
        else -> "이거 사 줘! ${item.name}!"
    }

    /** 네 살 전 아이의 짧은 반응 (PRD-v2 1-1: 1살 한두 단어, 2살 두세 단어, 3살 짧은 문장) */
    private fun toddler(
        reply: Reply,
        stubborn: Boolean,
        soothed: Boolean,
        age: Int,
    ): String =
        when (reply) {
            Reply.BUY -> if (age <= 1) "좋아!" else "와! 고마워!"
            Reply.SUGGEST -> if (soothed || stubborn) "힝… 그것도 좋아." else "이것도 좋아!"
            Reply.NO ->
                when {
                    soothed -> "싫어 싫어! (바닥에 주저앉아 울어요)"
                    stubborn -> "치… 다음엔 꼭!"
                    else -> "힝… 알았어."
                }
            Reply.CHOOSE -> "내가 골랐어!"
        }.let { if (age <= 1 && it.split(' ').size > 2) "힝…" else it }

    /** 조를 때 부모 대응 */
    enum class Reply { BUY, SUGGEST, NO, CHOOSE }

    data class Outcome(
        val bought: Item?,
        val line: String,
    )

    private fun thanks(item: Item) = if (item.shop == Shop.STORE) "와! 고마워! 아껴 먹을게." else "와! 고마워! 소중히 할게."

    /**
     * 부모 대응에 대한 아이 반응. 끈기가 높은 아이는 거절이나 다른 권유에 더 아쉬워한다.
     * '보상으로 달래기'가 된 아이는 거절에 크게 떼쓴다. [other]는 SUGGEST일 때 부모가 권한 물건
     */
    fun respond(
        reply: Reply,
        wanted: Item,
        other: Item?,
        temperament: Temperament,
        soothed: Boolean = false,
        age: Int = 7,
    ): Outcome {
        val stubborn = temperament.persistence >= 60
        val budget = wanted.shop.budget
        if (age < 4) {
            val pick =
                when (reply) {
                    Reply.BUY -> wanted
                    Reply.SUGGEST -> other ?: wanted
                    Reply.NO -> null
                    Reply.CHOOSE -> if (wanted.price <= budget) wanted else itemsOf(wanted.shop).filter { it.price <= budget }.maxBy { it.price }
                }
            return Outcome(pick, toddler(reply, stubborn, soothed, age))
        }
        return when (reply) {
            Reply.BUY -> Outcome(wanted, if (soothed) "히히, 역시 조르면 사 주지!" else thanks(wanted))
            Reply.SUGGEST -> {
                val pick = other ?: wanted
                when {
                    pick == wanted -> Outcome(wanted, thanks(wanted))
                    soothed || stubborn -> Outcome(pick, "${wanted.name} 갖고 싶었는데... 그래도 ${pick.name}도 좋아.")
                    else -> Outcome(pick, "${pick.name}? 좋아! 이것도 좋겠다.")
                }
            }
            Reply.NO ->
                Outcome(
                    null,
                    when {
                        soothed -> "싫어 싫어! 지난번엔 사 줬잖아! (바닥에 주저앉아 울어요)"
                        stubborn -> "치... 다음엔 꼭 사 줘. 약속이야."
                        else -> "알았어... 다음에 사 줘."
                    },
                )
            Reply.CHOOSE -> {
                val pick = if (wanted.price <= budget) wanted else itemsOf(wanted.shop).filter { it.price <= budget }.maxBy { it.price }
                Outcome(pick, "콩 ${budget}개 안에서... 나는 ${pick.name}! 내가 골랐어!")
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

    /**
     * 가게별 작은 효과 (상한 있음). [boughtToday], [boughtThisWeek]는 이번 것을 포함한 그 가게 구매 수.
     * 사지 않았으면 [bought]는 false: 달래기가 된 아이를 거절하면 스트레스가 조금 오른다
     */
    fun effect(
        shop: Shop,
        bought: Boolean,
        boughtToday: Int,
        boughtThisWeek: Int,
        soothed: Boolean,
    ): Map<Stat, Double> {
        if (!bought) return if (soothed) mapOf(Stat.STRESS to 1.0) else emptyMap()
        return when (shop) {
            Shop.STORE -> snackEffect(boughtToday, boughtThisWeek)
            Shop.BOOKS -> if (boughtThisWeek <= BOOKS_WEEK) mapOf(Stat.LEARNING to 1.0) else emptyMap()
            Shop.TOYS -> if (boughtToday == 1) mapOf(Stat.STRESS to -1.0) else emptyMap()
        }
    }

    /** 주간 결산 한 줄: 이번 주 산 횟수와 조를 때 대응의 경향. 장 보러 간 적이 없으면 null */
    fun weekLine(
        replies: List<Reply>,
        bought: Int,
        soothed: Boolean = false,
    ): String? {
        if (replies.isEmpty()) return null
        val top = replies.groupingBy { if (it == Reply.CHOOSE) Reply.SUGGEST else it }.eachCount().maxBy { it.value }
        val how =
            when {
                top.value * 2 <= replies.size -> "조를 때마다 다르게 대응했어요"
                top.key == Reply.BUY -> "조를 때 대부분 사 줬어요"
                top.key == Reply.NO -> "조를 때 대부분 안 된다고 했어요"
                else -> "조를 때 다른 걸 권하거나 직접 고르게 했어요"
            }
        val tail = if (soothed) " 조르면 바로 사 주는 일이 잦아서, 더 크게 조르기 시작했어요." else ""
        return "이번 주 가게에서 ${bought}번 사 줬고, $how.$tail"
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
            age == 0 -> "까르르!"
            age <= 1 -> if (favorite) "좋아!" else "옷!"
            age <= 3 -> if (favorite) "와! 이거 좋아!" else "고마워!"
            age >= TEEN_AGE && favorite -> "오, 이거 괜찮네. 고마워."
            age >= TEEN_AGE -> "음... 내 취향은 아닌데. 다음엔 내가 고를래."
            favorite -> "와! ${cloth.name}! 나 이거 제일 좋아!"
            else -> "고마워! 예쁘다."
        }
}
