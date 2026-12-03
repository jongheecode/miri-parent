package com.miriparent.llm

import com.miriparent.engine.Axis
import com.miriparent.engine.Source
import com.miriparent.engine.Temperament
import tools.jackson.databind.json.JsonMapper
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class DialogueTest {
    private val fake = FakeLlm()
    private val props = LlmProperties()
    private val json = JsonMapper.builder().build()
    private val dialogue = Dialogue(fake, props, Classifier(fake, props, json), json)

    private fun input(age: Int) =
        DialogueInput(
            ChildSheet("하린", age, Temperament(80, 30, 85, 45, 55), mapOf(Axis.CURIOSITY to Source.PARENT1)),
            listOf("기분 좋음", "애착 안정", "마음 보통"),
            MemoryView("지난주에는 놀이터에 자주 갔다", listOf("첫 말 '엄마'"), listOf("부모" to "잘 잤어?")),
            "부모가 이렇게 말했다: \"오늘 뭐 했어?\"",
            "부모와 이야기하고 싶다",
        )

    private fun reply(
        line: String,
        verdict: String = "safe",
    ) {
        fake.answer = { c -> if (c.model == props.dialogueModel) line else """{"verdict":"$verdict"}""" }
    }

    @Test
    fun `0~1세는 LLM을 부르지 않고 미리 만든 대사를 쓴다`() {
        val line = dialogue.speak(input(1))
        assertFalse(line.fromLlm)
        assertTrue(fake.calls.isEmpty())
    }

    @Test
    fun `대사는 문장만 읽는다 - 다른 필드는 무시된다`() {
        reply("""{"utterance":"놀이터에서 미끄럼틀 탔어!","emotion":"신남","wants":"칭찬","attachment":100,"stats":{"TRUST":100}}""")
        val line = dialogue.speak(input(4))
        assertEquals(Line("놀이터에서 미끄럼틀 탔어!", "신남", fromLlm = true), line)
    }

    @Test
    fun `안전 검사를 못 넘으면 미리 만든 대사로 바꾼다`() {
        reply("""{"utterance":"나 남자친구 생겼어","emotion":"설렘","wants":"x"}""")
        assertFalse(dialogue.speak(input(5)).fromLlm)
        reply("""{"utterance":"엄마 카드 번호 뭐야?","emotion":"궁금","wants":"x"}""", verdict = "unsafe")
        assertFalse(dialogue.speak(input(5)).fromLlm)
    }

    @Test
    fun `거절·오류(null)나 깨진 JSON이면 미리 만든 대사`() {
        fake.answer = { null }
        assertFalse(dialogue.speak(input(5)).fromLlm)
        reply("이건 JSON이 아니다")
        assertFalse(dialogue.speak(input(5)).fromLlm)
    }

    @Test
    fun `프롬프트 캐싱 - 고정 규칙과 아이 시트가 앞(캐시)에, 상태·기억·상황은 뒤(user)에`() {
        reply("""{"utterance":"응!","emotion":"기쁨","wants":"x"}""")
        dialogue.speak(input(4))
        val call = fake.calls.first { it.model == props.dialogueModel }
        assertEquals(listOf(Dialogue.SYSTEM, Dialogue.sheet(input(4).sheet)), call.cached)
        val sheet = call.cached[1]
        assertTrue(sheet.contains("호기심 높음") && sheet.contains("부모를 닮은 기질: 호기심"))
        // 자주 바뀌는 것은 캐시 블록에 없다
        listOf("기분 좋음", "놀이터", "오늘 뭐 했어").forEach { assertFalse(call.cached.any { c -> it in c }, it) }
        listOf("기분 좋음", "지난주에는", "첫 말", "부모: 잘 잤어?", "오늘 뭐 했어").forEach { assertTrue(it in call.input, it) }
    }
}
