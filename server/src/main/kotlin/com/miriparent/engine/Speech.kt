package com.miriparent.engine

/**
 * 나이별 말투 기준 (PRD-v2 1-1, 언어 발달 단계). 규칙 대사와 LLM 대사 모두 이 표를 따른다.
 * 어절 수는 괄호 안 지문("(고개를 돌린다)")을 빼고 센다
 */
object Speech {
    data class Band(
        val from: Int,
        val level: String, // LLM에 넣는 말 수준
        val maxEojeol: Int?, // 한 번에 하는 말의 어절 상한 (null이면 자유)
        val examples: List<String>,
        val avoid: String?, // 쓰지 않는 것
    )

    val bands =
        listOf(
            Band(0, "울음과 옹알이만 한다. 단어를 말하지 않는다", 4, listOf("으앙…", "아바바…", "(방긋)"), "단어"),
            Band(1, "첫 단어. 한두 단어만 말한다", 2, listOf("엄마!", "맘마!", "싫어"), "문장"),
            Band(2, "두세 단어를 붙여 말한다", 3, listOf("엄마 가?", "이거 내 꺼!", "안 자!"), "이유 설명, 접속사"),
            Band(3, "짧은 문장, 질문이 많다", 5, listOf("왜 비 와?", "나도 할래, 내가!", "이거 뭐야?"), "긴 설명"),
            Band(4, "이유를 말하기 시작한다. 한두 문장", 12, listOf("민준이가 밀었어. 그래서 울었어."), "추상어"),
            Band(6, "대화가 된다. 고자질과 떼", 25, listOf("선생님이 숙제 내줬는데 너무 어려워."), "어른스러운 어휘"),
            Band(10, "논리로 협상한다", null, listOf("다른 애들은 다 한단 말이야. 30분만."), null),
            Band(13, "짧게 끊는다. 반말, 한숨", null, listOf("…응.", "아 몰라.", "알아서 할게."), null),
            Band(16, "자기 주장, 미래 고민", null, listOf("나도 생각이 있어. 그냥 믿어 주면 안 돼?"), null),
            Band(19, "대학생. 거리 두기와 의지", null, listOf("이번 학기 휴학해 볼까 해.", "용돈은 알바로 해결할게."), null),
            Band(23, "어른 대 어른", null, listOf("엄마, 나 이번에 이직하려고.", "주말에 밥 먹으러 갈게."), null),
        )

    fun band(age: Int): Band = bands.last { age >= it.from }

    private val direction = Regex("\\([^)]*\\)")
    private val babble = Regex("^[으앙아바다마빠웅웁이잉우에헤까르꺄냠음흐엥읏웩부뿌푸무으…!?~\\-.]+$")

    fun eojeol(line: String): List<String> =
        line
            .replace(direction, " ")
            .split(Regex("\\s+"))
            .filter { w -> w.any { it in '가'..'힣' || it.isLetterOrDigit() } }

    /** 이 나이가 할 수 있는 말인지. 0살은 소리만 */
    fun fits(
        line: String,
        age: Int,
    ): Boolean {
        val words = eojeol(line)
        val b = band(age)
        if (age == 0 && words.any { !babble.matches(it) }) return false
        return b.maxEojeol == null || words.size <= b.maxEojeol
    }

    /** LLM 대사 프롬프트에 넣는 나이 규칙 */
    fun prompt(age: Int): String {
        val b = band(age)
        return buildString {
            append("말 수준(${age}살): ${b.level}.")
            b.maxEojeol?.let { append(" 한 번에 ${it}어절까지만.") }
            b.avoid?.let { append(" 쓰지 않는 것: $it.") }
            append(" 예: ${b.examples.joinToString(" / ")}")
        }
    }
}
