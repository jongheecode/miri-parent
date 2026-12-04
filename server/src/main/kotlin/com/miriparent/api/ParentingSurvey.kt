package com.miriparent.api

import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

/**
 * 양육관 설문 12문항 (기획서 '입력': 상황 반응형, 따뜻함·구조 시작 좌표, 리포트 비교 기준. 아이 생성에는 안 쓴다).
 * 문항마다 네 답이 바움린드 네 유형(권위 있는·권위주의·허용·방임)에 대응한다. 순서는 문항마다 섞어 두었다.
 * 앱은 문장만 받고(GET /survey/parenting) 점수는 서버만 안다. 평균 W·S만 저장하고 문항별 답은 버린다.
 * ponytail: 문장은 전문가 감수 전 초안. 감수 후 이 표만 고친다
 */
object ParentingSurvey {
    data class Option(
        val label: String,
        val warmth: Int,
        val structure: Int,
    )

    data class Item(
        val situation: String,
        val options: List<Option>,
    )

    val items =
        listOf(
            Item(
                "아이가 거짓말을 했을 때",
                listOf(
                    Option("왜 그랬는지 먼저 듣고, 거짓말은 안 된다고 차분히 말한다", 2, 1),
                    Option("거짓말은 나쁜 거라고 크게 혼낸다", -1, 2),
                    Option("사정이 있었겠지 하고 넘어간다", 1, -1),
                    Option("크게 신경 쓰지 않는다", -1, -2),
                ),
            ),
            Item(
                "마트에서 장난감을 사 달라고 떼를 쓸 때",
                listOf(
                    Option("조용히 기다리게 한 뒤 안 되는 이유를 짧게 말한다", 1, 2),
                    Option("갖고 싶은 마음을 알아주고 다음에 사자고 약속한다", 2, 1),
                    Option("시끄러우니 그냥 사 준다", 0, -2),
                    Option("계속 울면 두고 간다고 말한다", -2, 2),
                ),
            ),
            Item(
                "잘 시간인데 더 놀고 싶다고 할 때",
                listOf(
                    Option("졸릴 때까지 놀게 둔다", 1, -2),
                    Option("10분 더 놀고 같이 정리하자고 한다", 2, 1),
                    Option("불을 끄고 바로 재운다", -1, 2),
                    Option("알아서 자겠지 하고 내 할 일을 한다", -1, -1),
                ),
            ),
            Item(
                "친구를 때렸다는 연락을 받았을 때",
                listOf(
                    Option("무슨 일이었는지 듣고, 때리면 안 되는 이유와 사과하는 법을 같이 정한다", 2, 1),
                    Option("집에 오자마자 따끔하게 혼낸다", -2, 2),
                    Option("아이들끼리 그럴 수 있다고 본다", 0, -2),
                    Option("우리 아이가 속상했을 거라며 먼저 달래 준다", 2, -1),
                ),
            ),
            Item(
                "숙제를 안 하고 놀고 있을 때",
                listOf(
                    Option("다 할 때까지 옆에서 지켜본다", -1, 2),
                    Option("언제 할지 아이가 정하게 하고 약속을 지키게 한다", 1, 1),
                    Option("오늘은 놀고 싶은가 보다 하고 둔다", 1, -2),
                    Option("숙제는 아이 몫이라 신경 쓰지 않는다", -1, -2),
                ),
            ),
            Item(
                "밥을 안 먹겠다고 버틸 때",
                listOf(
                    Option("한 입만 먹어 보자고 하고 먹으면 칭찬한다", 2, 1),
                    Option("다 먹을 때까지 자리에서 못 일어나게 한다", -1, 2),
                    Option("좋아하는 다른 걸 해 준다", 1, -2),
                    Option("안 먹으면 치운다", -1, 0),
                ),
            ),
            Item(
                "울면서 '엄마 아빠 미워!'라고 소리칠 때",
                listOf(
                    Option("말버릇이 나쁘다고 바로 고친다", -1, 2),
                    Option("많이 화났구나 하고 곁에 있다가, 진정되면 소리 대신 말로 하자고 알려 준다", 2, 1),
                    Option("못 들은 척한다", -1, -1),
                    Option("미안하다며 원하는 걸 들어준다", 1, -2),
                ),
            ),
            Item(
                "다른 아이와 자꾸 비교하며 속상해할 때",
                listOf(
                    Option("너도 열심히 하면 된다고 더 노력하라고 한다", -1, 2),
                    Option("속상한 마음을 듣고, 네가 잘하는 것을 같이 찾아본다", 2, 1),
                    Option("남이 뭘 하든 신경 쓰지 말라고 한다", 0, -1),
                    Option("원하는 걸 해 주며 기분을 풀어 준다", 1, -2),
                ),
            ),
            Item(
                "위험해 보이는 놀이기구를 타고 싶다고 할 때",
                listOf(
                    Option("다칠 수 있으니 절대 못 타게 한다", -1, 2),
                    Option("하고 싶은 대로 하게 둔다", 0, -2),
                    Option("안전 규칙을 정하고 옆에서 지켜보며 타게 한다", 2, 1),
                    Option("같이 타면서 계속 손을 잡아 준다", 2, -1),
                ),
            ),
            Item(
                "영상을 더 보겠다고 조를 때",
                listOf(
                    Option("오늘 볼 시간을 미리 정하고 끝나면 끈다", 1, 2),
                    Option("조르면 조금 더 보게 해 준다", 1, -1),
                    Option("그만 보라고 하고 바로 끈다", -1, 2),
                    Option("볼 만큼 보게 둔다", -1, -2),
                ),
            ),
            Item(
                "실수로 물건을 깨뜨리고 숨겼을 때",
                listOf(
                    Option("숨긴 것을 크게 혼내고 벌을 준다", -2, 2),
                    Option("다친 데는 없는지 먼저 묻고, 다음엔 말해 달라고 한다", 2, 1),
                    Option("괜찮다며 아무 말 없이 치운다", 1, -2),
                    Option("나중에 알게 되면 그때 이야기한다", 0, -1),
                ),
            ),
            Item(
                "혼자 해 보겠다며 오래 걸릴 때",
                listOf(
                    Option("시간이 걸려도 기다려 주고 해내면 칭찬한다", 2, 1),
                    Option("답답해서 대신 해 준다", 0, 2),
                    Option("하든 말든 그냥 둔다", -1, -2),
                    Option("빨리 하라고 재촉한다", -1, 1),
                ),
            ),
        )

    /** 문항별 고른 답(0~3) → 평균 따뜻함·구조 (−2~2) */
    fun score(picks: List<Int>): Pair<Double, Double> {
        if (picks.size != items.size || picks.any { it !in 0..3 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "양육관 설문은 ${items.size}문항, 답은 0~3")
        }
        val chosen = picks.mapIndexed { i, p -> items[i].options[p] }
        return chosen.map { it.warmth }.average() to chosen.map { it.structure }.average()
    }
}
