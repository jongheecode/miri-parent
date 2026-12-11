package com.miriparent.engine

import java.time.LocalDate
import java.util.SplittableRandom

/**
 * 부모가 짜는 일과표 (PRD-v2 4장). 시간이 되면 부모가 보내고, 아이는 순순히 가거나 투덜대거나 거부한다.
 * 거부하면 부모 대응(W·S)이 다른 응답처럼 지표에 쌓인다. 결과는 전부 이 규칙 데이터로 정한다
 */
object Schedule {
    enum class Place { ACADEMY, PARK, HOME }

    data class Activity(
        val id: String,
        val name: String,
        val place: Place,
        val minAge: Int,
        val doing: String, // 홈 상태: "영어 학원에서 수업 듣는 중이에요"
        val maxAge: Int = 18, // 성인이 되면 부모가 일과를 짜지 않는다
        val likes: (Temperament) -> Boolean, // 아이가 좋아하는 활동이면 덜 거부한다
    ) {
        /** 알림 문장: "영어 학원 갈 시간", "책 읽을 시간" */
        val cue: String
            get() =
                when (id) {
                    "reading" -> "책 읽을 시간"
                    "homework" -> "숙제할 시간"
                    "playground" -> "놀이터 갈 시간"
                    else -> "$name 갈 시간"
                }

        /** 가는 중 문장: "영어 학원 가는 중이에요", "놀이터 가는 중이에요" */
        val going: String get() = "${name.removeSuffix(" 가기")} 가는 중이에요"

        /** 보냈을 때 순순히 하는 말의 앞부분 */
        val off: String get() = if (place == Place.HOME) "지금 할게" else "$name 갔다 올게"
    }

    val activities =
        listOf(
            Activity("english", "영어 학원", Place.ACADEMY, 5, "영어 학원에서 수업 듣는 중이에요") { it.persistence >= 60 },
            Activity("math", "수학 학원", Place.ACADEMY, 7, "수학 학원에서 문제 푸는 중이에요") { it.persistence >= 65 },
            Activity("piano", "피아노 학원", Place.ACADEMY, 5, "피아노 학원에서 연습하는 중이에요") { it.sensitivity >= 60 },
            Activity("art", "미술 학원", Place.ACADEMY, 4, "미술 학원에서 그림 그리는 중이에요") { it.curiosity >= 60 },
            Activity("taekwondo", "태권도", Place.ACADEMY, 5, "태권도장에서 발차기 연습 중이에요") { it.activity >= 60 },
            Activity("playground", "놀이터 가기", Place.PARK, 1, "놀이터에서 뛰어노는 중이에요", maxAge = 12) { it.activity >= 40 },
            Activity("reading", "책 읽기", Place.HOME, 3, "방에서 책 읽는 중이에요") { it.curiosity >= 55 },
            Activity("homework", "숙제하기", Place.HOME, 7, "방에서 숙제하는 중이에요") { it.persistence >= 70 },
        )

    fun activity(id: String) = activities.firstOrNull { it.id == id }

    fun allowed(age: Int) = activities.filter { age in it.minAge..it.maxAge }

    const val EARLIEST = 6 * 60 // 6:00부터
    const val LATEST = 21 * 60 + 30 // 21:30까지 시작
    const val NOTICE_MINUTES = 10 // 10분 전 알림
    const val DAILY_PUSHES = 3 // 가족마다 하루 일과 알림 상한 (PRD-v2 8 '알림 피로', 기본값)
    val LENGTHS = setOf(30, 60, 90, 120, 180)

    enum class Outcome { WENT, GRUDGING, REFUSED, LATE, STAYED, SKIPPED, SNEAKED }

    val went = setOf(Outcome.WENT, Outcome.GRUDGING, Outcome.LATE)

    const val GOING_MINUTES = 10 // 집을 나서서 도착하기까지
    const val REVEAL_AFTER = 30 // 몰래 빠진 게 학원 연락으로 드러나는 때 (시작 뒤 분)
    const val SNEAK_CHANCE = 0.35

    /**
     * 청소년이 간다고 해 놓고 몰래 PC방으로 새는지 (PRD-v2 4-2). 학원 일정, 13살 이상, 반항·관심 끌기·방치형 경로일 때만.
     * 같은 날 같은 일정이면 결과가 같다
     */
    fun sneaks(
        seed: Long,
        blockId: Long,
        day: LocalDate,
        age: Int,
        place: Place,
        path: Personality.Path?,
    ): Boolean =
        age >= 13 &&
            place == Place.ACADEMY &&
            path in setOf(Personality.Path.REBEL, Personality.Path.ATTENTION, Personality.Path.NEGLECTED) &&
            SplittableRandom(seed * 17 + blockId * 7919 + day.toEpochDay()).nextDouble() < SNEAK_CHANCE

    /** 아이가 지금 어디쯤인지: 아직 집, 가는 중, 도착, 몰래 PC방(드러난 뒤) */
    enum class Phase { HOME, GOING, THERE, PC }

    fun phase(
        outcome: Outcome,
        place: Place,
        start: Int,
        now: Int,
    ): Phase {
        if (outcome !in went && outcome != Outcome.SNEAKED) return Phase.HOME
        val leave = start + if (outcome == Outcome.LATE) 30 else 0
        return when {
            now < leave -> Phase.HOME
            outcome == Outcome.SNEAKED && now >= start + REVEAL_AFTER -> Phase.PC
            place != Place.HOME && now < leave + GOING_MINUTES -> Phase.GOING
            else -> Phase.THERE
        }
    }

    /**
     * 거부 확률 (PRD-v2 4-2): 0.15 + 스트레스 + 오늘 일정 수 × 0.05 − 신뢰 − 좋아하는 활동이면 0.2. 0.02~0.9로 자른다.
     */
    fun refusal(
        stats: ChildStats,
        blocksToday: Int,
        liked: Boolean,
        rebel: Boolean = false, // 반항 경로면 + 0.2 (PRD-v2 4-2)
    ): Double =
        (
            0.15 +
                (if (rebel) 0.2 else 0.0) +
                (stats[Stat.STRESS] - 50) / 200 +
                (blocksToday - 1).coerceAtLeast(0) * 0.05 -
                (stats[Stat.TRUST] - 50) / 170 -
                if (liked) 0.2 else 0.0
        ).coerceIn(0.02, 0.9)

    /** 보냈을 때 아이 반응. 같은 날 같은 블록은 같은 결과 (다시 눌러도 바뀌지 않게) */
    fun send(
        seed: Long,
        blockId: Long,
        day: LocalDate,
        refusal: Double,
    ): Outcome {
        val roll = SplittableRandom(seed * 31 + blockId * 1_000_003 + day.toEpochDay()).nextDouble()
        return when {
            roll < refusal -> Outcome.REFUSED
            roll < refusal + 0.25 -> Outcome.GRUDGING
            else -> Outcome.WENT
        }
    }

    private fun band(age: Int) =
        when {
            age < 7 -> 0
            age < 13 -> 1
            else -> 2
        }

    fun line(
        outcome: Outcome,
        a: Activity,
        age: Int,
    ): String =
        if (age < 4) {
            when (outcome) {
                Outcome.WENT -> if (a.place == Place.HOME) "응! 할래!" else "응! 갈래!"
                Outcome.GRUDGING -> "힝… 알았어."
                Outcome.REFUSED -> if (age <= 1) "싫어!" else "싫어! 안 해!"
                Outcome.SKIPPED -> "와! 놀자!"
                Outcome.LATE, Outcome.STAYED, Outcome.SNEAKED -> ""
            }
        } else {
            lineOlder(outcome, a, age)
        }

    private fun lineOlder(
        outcome: Outcome,
        a: Activity,
        age: Int,
    ): String =
        when (outcome) {
            Outcome.WENT -> listOf("응! ${a.off}!", "응, ${a.off}.", "알았어. ${a.off}.")[band(age)]
            Outcome.GRUDGING -> listOf("힝... 알았어, ${a.off}.", "아 진짜... 알았어, ${a.off}.", "...알았어. 하면 되잖아.")[band(age)]
            Outcome.REFUSED -> listOf("싫어! 안 할래! 놀 거야!", "오늘 진짜 하기 싫어. 안 하면 안 돼?", "오늘은 안 해. 그냥 좀 내버려 둬.")[band(age)]
            Outcome.SKIPPED -> listOf("오늘은 쉬는 날이다!", "진짜? 오늘 안 해도 돼? 앗싸!", "오, 웬일이야. 고마워.")[band(age)]
            Outcome.LATE, Outcome.STAYED, Outcome.SNEAKED -> ""
        }

    /** 거부했을 때 부모 대응 (PRD-v2 4-2 표). warmth·structure는 다른 응답과 같은 엔진으로 지표에 쌓인다 */
    enum class Reply(
        val label: String,
        val warmth: Int,
        val structure: Int,
        val result: Outcome,
    ) {
        ASK("왜 가기 싫은지 먼저 물어보기", 2, 1, Outcome.LATE),
        NEGOTIATE("오늘만 30분 늦게 가자고 하기", 1, 1, Outcome.LATE),
        REWARD("다녀오면 좋아하는 거 해 준다고 하기", 1, -1, Outcome.WENT),
        FIRM("약속은 약속이라고 단호하게 말하기", 0, 2, Outcome.GRUDGING),
        FORCE("화내면서 억지로 보내기", -2, 2, Outcome.GRUDGING),
        REST("오늘은 쉬게 하기", 2, -1, Outcome.STAYED),
        IGNORE("알아서 하라고 두기", -1, -2, Outcome.STAYED),
    }

    private val homeReasons =
        listOf(
            "오늘 밖에서 속상한 일이 있었어",
            "너무 어려워서 하기 싫어",
            "지금 하던 놀이 끝내고 싶어",
        )

    private val reasons =
        listOf(
            "친구랑 싸워서 학원에서 마주치기 싫어",
            "숙제를 다 못 해서 혼날까 봐 무서워",
            "요즘 너무 피곤해",
            "선생님이 무서워",
        )

    fun reply(
        r: Reply,
        a: Activity,
        age: Int,
        seed: Long,
        day: LocalDate,
    ): String {
        val teen = age >= 13
        if (age < 4) {
            return when (r) {
                Reply.ASK -> "(작게) 피곤해…"
                Reply.NEGOTIATE -> "조금만 더!"
                Reply.REWARD -> "진짜? 좋아!"
                Reply.FIRM -> "흐앙… 알았어."
                Reply.FORCE -> "(울먹이며 따라간다)"
                Reply.REST -> "와! 놀자!"
                Reply.IGNORE -> "(혼자 논다)"
            }
        }
        return when (r) {
            Reply.ASK -> {
                val list = if (a.place == Place.ACADEMY) reasons else homeReasons
                "사실... ${list[Math.floorMod(seed + day.toEpochDay(), list.size.toLong()).toInt()]}. 말하니까 좀 낫다. 이따 할게."
            }
            Reply.NEGOTIATE -> if (teen) "30분 뒤에 할게. 진짜로." else "30분만 더 놀고 할게! 약속!"
            Reply.REWARD -> if (teen) "...진짜지? 알았어." else "진짜? 그럼 ${a.off}!"
            Reply.FIRM -> if (teen) "알았다고. 한다고." else "흐앙... 알았어, ${a.off}..."
            Reply.FORCE -> if (teen) "...(말없이 문을 쾅 닫고 나간다)" else "(울먹이며 신발을 신는다)"
            Reply.REST -> if (teen) "고마워. 오늘은 진짜 쉬고 싶었어." else "와! 고마워! 오늘은 집에서 놀래!"
            Reply.IGNORE -> if (teen) "(방에 들어가 휴대폰만 본다)" else "(${a.name}은 안 하고 혼자 논다)"
        }
    }

    /** 일주일 자유 시간 (7~21시, 하루 14시간에서 정한 일정을 뺀 것) */
    fun freeHours(blocks: List<Pair<Int, Int>>): Int = ((14 * 7 * 60 - blocks.sumOf { (days, minutes) -> Integer.bitCount(days) * minutes }) / 60).coerceAtLeast(0)

    /** 자유 시간 한 줄: "자유 시간 일주일 84시간, 지난주보다 3시간 줄었어요" */
    fun freeLine(
        now: Int,
        last: Int?,
    ): String =
        "자유 시간 일주일 ${now}시간" +
            when {
                last == null || last == now -> ""
                now < last -> ", 지난주보다 ${last - now}시간 줄었어요"
                else -> ", 지난주보다 ${now - last}시간 늘었어요"
            }

    /** 주간 결산 한 줄: 보낸 일정 수, 거부 수, 자주 쓴 대응. 일정이 없으면 null */
    fun weekLine(
        total: Int,
        refused: Int,
        skipped: Int,
        replies: List<Reply>,
        sneaked: Int = 0,
    ): String? {
        if (total == 0) return null
        val top = replies.groupingBy { it }.eachCount().maxByOrNull { it.value }?.key
        val parts =
            listOfNotNull(
                "이번 주 일과 ${total}번",
                if (refused > 0) "가기 싫다고 한 날 ${refused}번" else "거부한 날 없음",
                if (skipped > 0) "쉬게 해 준 날 ${skipped}번" else null,
                if (sneaked > 0) "학원에 안 가고 다른 데 간 날 ${sneaked}번" else null,
            )
        val how = top?.let { " 거부할 때는 주로 '${it.label}'를 골랐어요." } ?: ""
        return parts.joinToString(", ") + "." + how
    }
}
