package com.miriparent.child

import com.miriparent.engine.AgeClock
import com.miriparent.engine.Catalog
import com.miriparent.engine.ChildStats
import com.miriparent.engine.Couple
import com.miriparent.engine.DailyTick
import com.miriparent.engine.Delivered
import com.miriparent.engine.Effects
import com.miriparent.engine.EventContext
import com.miriparent.engine.EventRules
import com.miriparent.engine.PlaceRules
import com.miriparent.engine.PlaceStatus
import com.miriparent.engine.Response
import com.miriparent.engine.Rules
import com.miriparent.engine.inherit
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.SplittableRandom

data class SentEvent(
    val childEventId: Long,
    val eventId: String,
)

/**
 * 규칙 엔진(engine 패키지)을 DB에 잇는다. 상태를 바꾸는 계산은 모두 엔진 함수가 하고, 여기서는 읽고 쓰기만 한다.
 * LLM은 이 서비스에 들어오지 않는다.
 */
@Service
class ChildService(
    private val repo: ChildRepository,
    private val jdbc: JdbcClient,
    private val clock: Clock,
    private val personalities: Personalities,
) {
    private fun today(): LocalDate = LocalDate.now(clock)

    /** 아이 탄생: 가족 구성원의 성향 설문(1명이면 솔로 모드)으로 기질을 물려받는다 */
    @Transactional
    fun create(
        familyId: Long,
        name: String,
        seed: Long = SplittableRandom().nextLong(),
    ): Long {
        val parents = repo.parentTraits(familyId)
        if (parents.isEmpty()) throw ResponseStatusException(HttpStatus.CONFLICT, "성향 설문이 먼저 필요하다")
        return createFrom(familyId, name, seed, parents[0], parents.getOrNull(1))
    }

    /**
     * 정해진 두 부모의 기질로 아이를 만든다. 다음 판(세대 이음, PRD-v2 3-4)에서는 두 AI 아이(우리 아이와 배우자)가 부모다
     */
    @Transactional
    fun createFrom(
        familyId: Long,
        name: String,
        seed: Long,
        parent1: com.miriparent.engine.Temperament,
        parent2: com.miriparent.engine.Temperament?,
    ): Long {
        val inherited = inherit(parent1, parent2, seed)
        val doc = TemperamentDoc(inherited.temperament, inherited.temperament, inherited.source)
        val born = today()
        val id = repo.insert(familyId, name, seed, born, AgeClock.stageOf(0).name, doc)
        repo.saveState(id, born, ChildStats.START, grandparentCare = false)
        repo.savePlaces(id, born, emptyMap(), PlaceRules.update(Catalog.places, 0, emptyMap()))
        return id
    }

    /**
     * 새벽 갱신: 어제 상태에 하루치 변화(스트레스 회복, 기질 이동, 부재 처리)를 더해 오늘 상태를 만들고,
     * 나이·구간·장소를 갱신한다. 오늘 상태가 이미 있으면 아무것도 하지 않는다.
     */
    @Transactional
    fun dailyTick(
        childId: Long,
        day: LocalDate? = null,
    ) {
        // 기본값을 여기서 계산한다: Kotlin 기본 인자는 트랜잭션 프록시 위에서 평가돼 clock이 비어 있다
        val date = day ?: today()
        val child = repo.find(childId) ?: return
        if (child.status != "growing") return // 18살 끝, 커플 해제로 멈춘 아이는 그대로
        if (repo.state(childId, date) != null) return
        val (lastDate, lastStats) = repo.latestState(childId) ?: return
        var stats = lastStats
        var doc = child.temperament
        var care = false
        var paused = 0
        // 서버가 며칠 쉬었어도 빠진 날을 하루씩 채운다. 휴가 중인 날은 아무것도 변하지 않는다
        var d = lastDate.plusDays(1)
        while (!d.isAfter(date)) {
            if (child.pausedUntil != null && !d.isAfter(child.pausedUntil)) {
                paused++
                d = d.plusDays(1)
                continue
            }
            val day = ChronoUnit.DAYS.between(child.bornOn.plusDays(paused.toLong()), d).toInt()
            val away = ChronoUnit.DAYS.between(child.lastResponseOn.plusDays(paused.toLong()), d).toInt()
            val next = DailyTick.tick(stats, doc.current, doc.born, day, away)
            stats = next.stats
            doc = doc.copy(current = next.temperament)
            care = next.grandparentCare
            d = d.plusDays(1)
        }
        if (paused > 0) repo.postpone(childId, paused)
        val age = AgeClock.ageAt(ChronoUnit.DAYS.between(child.bornOn.plusDays(paused.toLong()), date).toInt())
        repo.saveState(childId, date, stats, care)
        repo.updateGrowth(childId, age.years, age.stage.name, doc, if (age.ended) "ended" else "growing")
        val before = repo.places(childId)
        repo.savePlaces(childId, date, before, PlaceRules.update(Catalog.places, age.years, before))
    }

    /** 아침 메시지: 오늘 조건에 맞는 이벤트 하나를 고른다. 문장은 Phase 5에서 LLM이 쓰고, 푸시는 Phase 4 */
    @Transactional
    fun morning(
        childId: Long,
        day: LocalDate? = null,
    ): SentEvent? {
        val date = day ?: today()
        val child = repo.find(childId) ?: return null
        if (child.status != "growing" || (child.pausedUntil != null && !date.isAfter(child.pausedUntil))) return null
        val (stats, _) = repo.state(childId, date) ?: return null
        val age = AgeClock.ageAt(ChronoUnit.DAYS.between(child.bornOn, date).toInt())
        val open = repo.places(childId).filterValues { it == PlaceStatus.OPEN }.keys
        val history =
            jdbc
                .sql("select event_id, date from child_event where child_id = ?")
                .param(childId)
                .query { rs, _ ->
                    Delivered(
                        rs.getString("event_id"),
                        ChronoUnit.DAYS.between(rs.getObject("date", LocalDate::class.java), date).toInt(),
                    )
                }.list()
        // 같은 아이·같은 날이면 같은 이벤트 (재실행해도 결과가 같다)
        val rnd = SplittableRandom(child.seed xor date.toEpochDay())
        val event =
            EventRules.pick(
                Catalog.events,
                EventContext(age.years, stats, child.temperament.current, open, date, personalities.of(child)),
                history,
                rnd,
            )
                ?: return null
        val id =
            jdbc
                .sql(
                    """
                    insert into child_event (child_id, event_id, date) values (?, ?, ?)
                    on conflict (child_id, date) do nothing returning id
                    """,
                ).param(childId)
                .param(event.id)
                .param(date)
                .query(Long::class.java)
                .optional()
                .orElse(null) ?: return null
        return SentEvent(id, event.id)
    }

    /** 부모가 선택지로 답한다. W·S·태그는 이벤트 규칙 데이터에 정해져 있다 */
    @Transactional
    fun answer(
        userId: Long,
        childEventId: Long,
        choiceId: String,
    ): ChildStats {
        val event = Catalog.events.first { it.id == openEvent(userId, childEventId).eventId }
        val choice =
            event.choices.firstOrNull { it.id == choiceId }
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "없는 선택지")
        return answerWith(userId, childEventId, choice.toResponse(), choiceId, null)
    }

    data class OpenEvent(
        val childId: Long,
        val eventId: String,
        val date: LocalDate,
    )

    /** 아직 답하지 않은 오늘 이벤트. 가족이 아니면 403, 이미 답했으면 409 */
    fun openEvent(
        userId: Long,
        childEventId: Long,
    ): OpenEvent {
        val (childId, eventId, date, status) =
            jdbc
                .sql("select child_id, event_id, date, status from child_event where id = ? for update")
                .param(childEventId)
                .query { rs, _ ->
                    listOf(rs.getLong(1), rs.getString(2), rs.getObject(3, LocalDate::class.java), rs.getString(4))
                }.optional()
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND) }
        val child = repo.find(childId as Long)!!
        requireActive(child)
        if (!repo.isMember(child.familyId, userId)) throw ResponseStatusException(HttpStatus.FORBIDDEN)
        if (status == "answered") throw ResponseStatusException(HttpStatus.CONFLICT, "이미 답했다")
        return OpenEvent(childId, eventId as String, date as LocalDate)
    }

    private fun openPlaces(
        childId: Long,
        date: LocalDate,
        ids: Set<String>,
    ) {
        if (ids.isEmpty()) return
        val before = repo.places(childId)
        repo.savePlaces(childId, date, before, PlaceRules.open(before, ids))
    }

    /** 답하거나 말을 걸 수 있는 아이인지: 성장이 멈췄거나(커플 해제·18살) 휴가 중이면 409 */
    fun requireActive(child: ChildRow) {
        if (child.status != "growing") throw ResponseStatusException(HttpStatus.CONFLICT, "성장이 멈춘 아이")
        if (child.pausedUntil != null && !today().isAfter(child.pausedUntil)) throw ResponseStatusException(HttpStatus.CONFLICT, "휴가 중")
    }

    /** 커플 모드에서 먼저 온 답 (아직 반영 전) */
    data class Pending(
        val userId: Long,
        val response: Response,
        val said: String,
        val opens: Set<String> = emptySet(),
    )

    /** 한 명만 답한 이벤트(partial)의 그 답. 없으면 null */
    fun pending(childEventId: Long): Pending? =
        jdbc
            .sql(
                """
                select i.user_id, i.event_id, i.choice_id, i.input_text, i.warmth, i.structure, i.tags::text
                from interaction i join child_event e on e.id = i.child_event_id
                where e.id = ? and e.status = 'partial' order by i.id limit 1
                """,
            ).param(childEventId)
            .query { rs, _ ->
                val choice =
                    rs.getString(3)?.let { cid ->
                        Catalog.events
                            .firstOrNull { it.id == rs.getString(2) }
                            ?.choices
                            ?.firstOrNull { it.id == cid }
                    }
                val tags =
                    Regex("\"([^\"]*)\"")
                        .findAll(rs.getString(7))
                        .map { it.groupValues[1] }
                        .toSet()
                Pending(
                    rs.getLong(1),
                    choice?.toResponse() ?: Response(rs.getInt(5), rs.getInt(6), tags),
                    choice?.label ?: rs.getString(4).orEmpty(),
                    choice?.opens ?: emptySet(),
                )
            }.optional()
            .orElse(null)

    /** 커플 모드의 첫 답: 기록만 하고 상태는 그대로 둔다. 상대가 답하거나 12시간이 지나면 반영된다 */
    @Transactional
    fun answerFirst(
        userId: Long,
        childEventId: Long,
        response: Response,
        choiceId: String?,
        inputText: String?,
    ) {
        val open = openEvent(userId, childEventId)
        if (pending(childEventId) != null) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 답했다")
        record(userId, open.childId, response, childEventId, open.eventId, choiceId, inputText)
        repo.touchResponse(open.childId, open.date)
        jdbc.sql("update child_event set status = 'partial' where id = ?").param(childEventId).update()
    }

    /** 한 명만 답하고 12시간이 지난 이벤트는 그 답만으로 반영한다. 반영한 이벤트 수 */
    @Transactional
    fun settleWaiting(now: Instant = clock.instant()): Int {
        val ids =
            jdbc
                .sql(
                    """
                    select e.id from child_event e where e.status = 'partial'
                    and (select min(i.created_at) from interaction i where i.child_event_id = e.id) < ?
                    """,
                ).param(java.sql.Timestamp.from(now.minusSeconds(Rules.COUPLE_WAIT_HOURS * 3600)))
                .query(Long::class.java)
                .list()
                .filterNotNull()
        ids.forEach { id ->
            val first = pending(id) ?: return@forEach
            val childId =
                jdbc
                    .sql("select child_id from child_event where id = ?")
                    .param(id)
                    .query(Long::class.java)
                    .single()
            val child = repo.find(childId)!!
            val (date, stats) = repo.latestState(childId)!!
            val age = AgeClock.ageAt(ChronoUnit.DAYS.between(child.bornOn, date).toInt())
            repo.saveState(
                childId,
                date,
                Effects.apply(stats, first.response, child.temperament.current, age.years),
                grandparentCare = false,
            )
            openPlaces(childId, date, first.opens)
            jdbc.sql("update child_event set status = 'answered' where id = ?").param(id).update()
        }
        return ids.size
    }

    /** 이벤트에 답한다: 선택지든 분류된 자유 입력이든, 상태 변화는 규칙 엔진(Effects·Couple)만 계산한다.
     *  [partner]가 있으면 커플의 두 번째 답이다 */
    @Transactional
    fun answerWith(
        userId: Long,
        childEventId: Long,
        response: Response,
        choiceId: String?,
        inputText: String?,
        partner: Response? = null,
    ): ChildStats {
        val open = openEvent(userId, childEventId)
        val first = if (partner != null) pending(childEventId) else null
        val next = applyResponse(userId, open.childId, open.date, response, childEventId, open.eventId, choiceId, inputText, partner)
        val mine =
            Catalog.events
                .firstOrNull { it.id == open.eventId }
                ?.choices
                ?.firstOrNull { it.id == choiceId }
                ?.opens ?: emptySet()
        openPlaces(open.childId, open.date, mine + (first?.opens ?: emptySet())) // 커플: 한 사람이라도 허락하면 연다
        jdbc.sql("update child_event set status = 'answered' where id = ?").param(childEventId).update()
        return next
    }

    /** 응답 하나를 규칙 엔진으로 적용하고 기록한다 (이벤트 답, 자유 대화 모두 여기로) */
    @Transactional
    fun applyResponse(
        userId: Long,
        childId: Long,
        date: LocalDate,
        response: Response,
        childEventId: Long? = null,
        eventId: String? = null,
        choiceId: String? = null,
        inputText: String? = null,
        partner: Response? = null,
    ): ChildStats {
        val child = repo.find(childId)!!
        requireActive(child)
        if (!repo.isMember(child.familyId, userId)) throw ResponseStatusException(HttpStatus.FORBIDDEN)
        val (stats, _) = repo.state(childId, date) ?: throw ResponseStatusException(HttpStatus.CONFLICT, "오늘 상태가 없다")
        val age = AgeClock.ageAt(ChronoUnit.DAYS.between(child.bornOn, date).toInt())
        val t = child.temperament.current
        val next =
            if (partner ==
                null
            ) {
                Effects.apply(stats, response, t, age.years)
            } else {
                Couple.apply(stats, partner, response, t, age.years)
            }
        repo.saveState(childId, date, next, grandparentCare = false)
        repo.touchResponse(childId, date)
        record(userId, childId, response, childEventId, eventId, choiceId, inputText)
        return next
    }

    private fun record(
        userId: Long,
        childId: Long,
        response: Response,
        childEventId: Long?,
        eventId: String?,
        choiceId: String?,
        inputText: String?,
    ) {
        jdbc
            .sql(
                """
                insert into interaction (child_id, user_id, child_event_id, event_id, choice_id, input_text, warmth, structure, tags)
                values (?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb))
                """,
            ).param(childId)
            .param(userId)
            .param(childEventId)
            .param(eventId)
            .param(choiceId)
            .param(inputText)
            .param(response.warmth)
            .param(response.structure)
            .param(response.tags.joinToString(prefix = "[", postfix = "]") { "\"$it\"" })
            .update()
    }
}
