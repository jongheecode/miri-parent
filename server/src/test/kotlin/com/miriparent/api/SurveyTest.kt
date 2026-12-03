package com.miriparent.api

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class SurveyTest {
    @Test
    fun `모두 보통(3)이면 다섯 축 모두 50`() {
        assertEquals(setOf(50), Survey.score(List(20) { 3 }).values.toSet())
    }

    @Test
    fun `역문항을 뒤집어 채점한다`() {
        // 외향성 문항: 1, 11번은 정문항, 6, 16번은 역문항. 정문항 5 + 역문항 1이면 만점
        val answers = MutableList(20) { 3 }
        answers[0] = 5
        answers[10] = 5
        answers[5] = 1
        answers[15] = 1
        assertEquals(100, Survey.score(answers)[Survey.Factor.EXTRAVERSION])
        // 개방성은 역문항이 3개(10, 15, 20번)
        val open = MutableList(20) { 1 }
        open[4] = 5
        assertEquals(100, Survey.score(open)[Survey.Factor.OPENNESS])
    }

    @Test
    fun `문항 수와 답 범위를 확인한다`() {
        assertFailsWith<IllegalArgumentException> { Survey.score(List(19) { 3 }) }
        assertFailsWith<IllegalArgumentException> { Survey.score(List(20) { 6 }) }
    }
}
