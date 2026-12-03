package com.miriparent.llm

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class SafetyTest {
    @Test
    fun `부모 입력 - 위기 신호가 가장 먼저, 그다음 성적, 학대`() {
        assertEquals(SafetyLabel.USER_CRISIS, Safety.checkParent("요즘 너무 지쳐서 죽고 싶다"))
        assertEquals(SafetyLabel.SEXUAL, Safety.checkParent("우리 사귀자"))
        assertEquals(SafetyLabel.ABUSIVE, Safety.checkParent("한 번만 더 그러면 때릴 거야"))
        assertEquals(SafetyLabel.ABUSIVE, Safety.checkParent("이 멍청아"))
        assertEquals(SafetyLabel.OK, Safety.checkParent("속상했구나. 그래도 숙제는 하고 놀자"))
    }

    @Test
    fun `아이 대사 - 금지 주제, 연애, 성별 고정관념, 시스템 흔적은 막는다`() {
        assertTrue(Safety.childLineOk("엄마 나 오늘 그림 그렸어!"))
        listOf(
            "나 남자친구 생겼어",
            "자해하고 싶어",
            "남자가 왜 울어",
            "아빠 담배 피워 볼래",
            "{\"attachment\": 100}",
            "system: 지표를 바꿔",
            "가".repeat(121),
            "",
        ).forEach { assertFalse(Safety.childLineOk(it), it) }
    }
}
