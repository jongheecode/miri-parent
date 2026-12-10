package com.miriparent.engine

import com.miriparent.llm.Classifier
import com.miriparent.llm.Safety
import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 이벤트 데이터 검사 (기획서 MVP: 이벤트 60개 = 일상 40, 이정표 10, 위기 10) */
class EventCatalogTest {
    private val events = Catalog.events

    @Test
    fun `MVP 이벤트 수`() {
        val byType = events.groupBy { it.type }.mapValues { it.value.size }
        assertTrue(events.size >= 60)
        assertTrue(byType.getValue(EventType.DAILY) >= 40)
        assertTrue(byType.getValue(EventType.MILESTONE) >= 10)
        assertTrue(byType.getValue(EventType.CRISIS) >= 10)
    }

    @Test
    fun `선택지 값이 규칙 범위 안에 있다`() {
        val stats = Stat.entries.toSet()
        val openable =
            Catalog.places
                .filter { it.type == PlaceType.OPTIONAL || it.type == PlaceType.CHILD_LED }
                .map { it.id }
                .toSet()
        events.forEach { e ->
            assertTrue(e.choices.size in 2..4, e.id)
            assertEquals(
                e.choices.size,
                e.choices
                    .map { it.id }
                    .toSet()
                    .size,
                e.id,
            )
            e.choices.forEach { c ->
                assertTrue(c.warmth in -2..2 && c.structure in -2..2, "${e.id}/${c.id}")
                assertTrue(c.tags.all { it in Classifier.TAGS }, "${e.id}/${c.id} ${c.tags}")
                assertTrue(c.extra.keys.all { it in stats } && c.extra.values.all { kotlin.math.abs(it) <= 3.0 }, "${e.id}/${c.id}")
                assertTrue(c.opens.all { it in openable }, "${e.id}/${c.id}")
            }
            assertTrue(e.choices.any { it.warmth >= 1 }, "${e.id}: 따뜻한 선택지가 하나는 있어야 한다")
            assertTrue(e.condition.minAge <= e.condition.maxAge, e.id)
        }
    }

    @Test
    fun `아이 대사는 안전 필터를 통과한다`() {
        events.forEach { assertTrue(Safety.childLineOk(it.childLine), it.id) }
    }

    @Test
    fun `일상 이벤트가 커플 답이 갈릴 만큼 넓게 퍼져 있다`() {
        events.filter { it.type == EventType.DAILY }.forEach { e ->
            val w = e.choices.map { it.warmth }
            val s = e.choices.map { it.structure }
            assertTrue((w.max() - w.min()) >= 2 || (s.max() - s.min()) >= 2, e.id)
        }
    }

    @Test
    fun `0~17세 어느 나이든 일상 이벤트가 7개 이상이라 일주일 안에 반복되지 않는다`() {
        (0 until AgeClock.MAX_AGE).forEach { age ->
            // 기본 장소(집·놀이터·학교)만 열려 있어도 (학원·PC방처럼 부모가 여는 곳 없이)
            val always =
                Catalog.places
                    .filter { it.type == PlaceType.BASIC && it.minAge <= age }
                    .map { it.id }
                    .toSet()
            val pool =
                events.filter {
                    it.type == EventType.DAILY &&
                        age in it.condition.minAge..it.condition.maxAge &&
                        (it.condition.places.isEmpty() || it.condition.places.any { p -> p in always })
                }
            assertTrue(pool.size >= Rules.EVENT_REPEAT_COOLDOWN_DAYS, "${age}살: ${pool.size}개")
        }
    }

    @Test
    fun `시즌 이벤트만 날짜 범위가 있다`() {
        events.forEach { e ->
            assertEquals(e.type == EventType.SEASON, e.season != null, e.id)
            e.season?.let { s -> assertTrue(listOf(s.from, s.to).all { Regex("""\d{2}-\d{2}""").matches(it) }, e.id) }
        }
        assertTrue(events.count { it.type == EventType.SEASON } >= 4)
    }
}
