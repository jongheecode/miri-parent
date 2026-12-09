package com.miriparent.engine

import com.miriparent.llm.Dialogue
import tools.jackson.databind.json.JsonMapper
import tools.jackson.module.kotlin.kotlinModule
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** PRD-v2 1-1: 나이별 어절 상한. 규칙 대사, 미리 만든 대사, 가게·일과표 대사가 모두 지킨다 */
class SpeechTest {
    @Test
    fun `어절은 지문을 빼고 세고, 0살은 소리만 낸다`() {
        assertTrue(Speech.fits("으앙… 으앙… (운다)", 0))
        assertFalse(Speech.fits("엄마", 0))
        assertTrue(Speech.fits("엄마!", 1))
        assertFalse(Speech.fits("엄마 가지 마!", 1))
        assertTrue(Speech.fits("엄마 가지 마!", 2))
        assertFalse(Speech.fits("이 옷 싫어! 노란 옷 입을래!", 2))
        assertTrue(Speech.fits("아주 길게 아무 말이나 해도 되는 나이가 되었다 이제 정말로 정말로", 14))
        assertTrue("3어절" in Speech.prompt(2))
    }

    @Test
    fun `이벤트의 아이 대사는 가장 어린 나이에 맞는다`() {
        val events = JsonMapper.builder().addModule(kotlinModule()).build().readTree(javaClass.getResourceAsStream("/rules/events.json"))
        events.forEach { e ->
            val age = e["condition"]["minAge"]?.asInt() ?: 0
            val line = e["childLine"].asString()
            assertTrue(Speech.fits(line, age), "${e["id"].asString()} ($age 살): $line")
        }
    }

    @Test
    fun `미리 만든 대사, 가게와 일과표 대사도 나이에 맞는다`() {
        val day = LocalDate.of(2026, 12, 10)
        val calm = Temperament(50, 50, 50, 50, 50)
        val stubborn = Temperament(50, 50, 50, 80, 50)
        for (age in 0..18) {
            val lines = mutableListOf<String>()
            repeat(8) { lines += Dialogue.pool(age, it) }
            Economy.clothes.forEach { c -> listOf(true, false).forEach { lines += Economy.clothLine(c, it, age) } }
            if (age >= 1) {
                for (item in Economy.items.filter { age in it.shop.minAge..it.shop.maxAge }) {
                    for (soothed in listOf(false, true)) {
                        lines += Economy.begLine(item, soothed, age)
                        for (t in listOf(calm, stubborn)) {
                            Economy.Reply.entries.forEach { r ->
                                lines += Economy.respond(r, item, Economy.itemsOf(item.shop).first(), t, soothed, age).line
                            }
                        }
                    }
                }
                for (a in Schedule.allowed(age)) {
                    Schedule.Outcome.entries.forEach { lines += Schedule.line(it, a, age) }
                    Schedule.Reply.entries.forEach { lines += Schedule.reply(it, a, age, 1, day) }
                }
            }
            lines.filter { it.isNotBlank() }.forEach { assertTrue(Speech.fits(it, age), "$age 살: $it") }
        }
    }
}
