package com.miriparent.api

import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildService
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Personality
import com.miriparent.engine.Catalog
import com.miriparent.engine.Couple
import com.miriparent.engine.EventType
import com.miriparent.engine.Response
import com.miriparent.llm.ChildSheet
import com.miriparent.llm.Classification
import com.miriparent.llm.Classifier
import com.miriparent.llm.Dialogue
import com.miriparent.llm.DialogueInput
import com.miriparent.llm.Memory
import com.miriparent.llm.Safety
import com.miriparent.llm.SafetyLabel
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit

data class TalkResult(
    val reply: String?, // 아이의 대답 (안전 안내만 있을 땐 null)
    val emotion: String?,
    val changes: List<Change>,
    val mood: List<String>,
    val turnsLeft: Int,
    val notice: String?, // 안전 안내 (위기·학대·성적 입력)
    val sent: Boolean, // false면 아이에게 전해지지 않았다 (상태 변화 없음)
    val waitingFor: String? = null, // 커플: 내가 먼저 답했고 상대("아빠")를 기다린다. 아직 상태 변화 없음
    val stats: List<ChoiceStat>? = null, // 같은 이벤트에 다른 부모들이 고른 비율 (응답 100건 미만이면 null)
)

data class ChoiceStat(
    val label: String,
    val percent: Int,
)

/**
 * 부모 말 → (규칙 + 경량 모델) 분류 → 안전 처리 → 규칙 엔진이 상태 변경 → 중간급 모델이 아이 대답 → 안전 검사 → 기억.
 * LLM이 만든 숫자는 Classifier가 검증한 W·S·태그로만 엔진에 들어가고, 대답 문장은 상태에 아무 영향이 없다.
 */
@Service
class Conversation(
    private val repo: ChildRepository,
    private val children: ChildService,
    private val classifier: Classifier,
    private val dialogue: Dialogue,
    private val memory: Memory,
    private val jdbc: JdbcClient,
    private val clock: Clock,
    private val push: Push,
    private val economy: EconomyController,
    private val personalities: com.miriparent.child.Personalities,
    @org.springframework.beans.factory.annotation.Value("\${miri.free-talk-turns:10}")
    private val dailyTurns: Int, // 기획서: 무료 사용자 하루 자유 대화 10턴 (시험 때는 설정으로 늘린다)
) {
    companion object {
        const val ABUSE_BLOCK_AFTER = 3 // 하루에 학대성 입력이 이만큼이면 그날 대화를 막는다
        private val WITHDRAWN = listOf("…", "…무서워.", "…알았어.")
    }

    private fun today() = LocalDate.now(clock)

    /** 오늘 쓴 자유 대화 턴: 이벤트에 답한 것은 세지 않는다 (기획서: 자유 대화 하루 10턴) */
    private fun parentTurnsToday(childId: Long): Int =
        jdbc
            .sql("select count(*) from interaction where child_id = ? and child_event_id is null and created_at >= ?::date")
            .param(childId)
            .param(today())
            .query(Int::class.java)
            .single()

    private fun abusiveCount(
        childId: Long,
        todayOnly: Boolean,
    ): Int =
        jdbc
            .sql(
                "select count(*) from chat_message where child_id = ? and safety = 'abusive'" +
                    if (todayOnly) " and created_at >= ?::date" else "",
            ).param(childId)
            .apply { if (todayOnly) param(today()) }
            .query(Int::class.java)
            .single()

    /** 가족 안에서 나와 상대의 역할 (상대가 없으면 null) */
    private fun roles(
        familyId: Long,
        userId: Long,
    ): Pair<String, String?> {
        val rows =
            jdbc
                .sql("select user_id, role from family_member where family_id = ?")
                .param(familyId)
                .query { rs, _ -> rs.getLong(1) to rs.getString(2) }
                .list()
        return rows.first { it.first == userId }.second to rows.firstOrNull { it.first != userId }?.second
    }

    private fun sheet(childId: Long): Pair<ChildSheet, Int> {
        val c = repo.find(childId)!!
        val age = AgeClock.ageAt(ChronoUnit.DAYS.between(c.bornOn, today()).toInt()).years
        val tone = personalities.of(c)?.let { Personality.prompt(it, age) }
        return ChildSheet(c.name, age, c.temperament.current, c.temperament.source, tone) to age
    }

    /** 자유 대화 (하루 10턴) */
    fun talk(
        userId: Long,
        childId: Long,
        text: String,
    ): TalkResult {
        val child = repo.find(childId)?.takeIf { repo.isMember(it.familyId, userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        children.requireActive(child)
        val msg = text.trim().take(300)
        if (msg.isEmpty()) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "빈 말")
        children.dailyTick(childId)
        val used = parentTurnsToday(childId)
        if (used >= dailyTurns || abusiveCount(childId, todayOnly = true) >= ABUSE_BLOCK_AFTER) {
            throw ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "오늘 대화는 여기까지예요")
        }
        val c = classifier.classify(msg, "자유 대화")
        val left = dailyTurns - used - 1
        return respond(userId, child.id, c, msg, left, situation = "부모가 이렇게 말했다: \"$msg\"", wants = "부모와 이야기하고 싶다") {
            children.applyResponse(userId, childId, today(), it, inputText = msg)
        }
    }

    /** 오늘 이벤트에 답하기: 선택지 또는 직접 말하기(자유 입력) */
    fun answerEvent(
        userId: Long,
        childEventId: Long,
        choiceId: String?,
        text: String?,
    ): TalkResult {
        val open = children.openEvent(userId, childEventId)
        val event = Catalog.events.first { it.id == open.eventId }
        val choice =
            choiceId?.let { id ->
                event.choices.firstOrNull { it.id == id }
                    ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "없는 선택지")
            }
        val said =
            choice?.label ?: text?.trim()?.take(300)?.ifEmpty { null } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "답이 없다")
        val c =
            if (choice != null) {
                Classification(choice.warmth, choice.structure, choice.tags, Safety.checkParent(said))
            } else {
                classifier.classify(said, "아이가 \"${event.childLine}\"라고 말한 상황")
            }
        val left = dailyTurns - parentTurnsToday(open.childId)
        val familyId = repo.find(open.childId)!!.familyId
        val (myRole, partnerRole) = roles(familyId, userId)
        val me =
            com.miriparent.api.Roles
                .label(myRole)
        val mine = choice?.toResponse() ?: Response(c.warmth, c.structure, c.tags)
        val inputText = if (choice == null) said else null

        // 커플: 같은 이벤트가 두 사람에게 따로 간다. 먼저 답한 쪽은 기록만 하고 상대를 기다린다 (위험한 입력은 아래에서 바로 처리)
        val first = if (partnerRole != null) children.pending(childEventId) else null
        if (first?.userId == userId) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 답했다")
        if (partnerRole != null && first == null && c.safety == SafetyLabel.OK) {
            children.answerFirst(userId, childEventId, mine, choice?.id, inputText)
            memory.say(open.childId, "child", event.childLine)
            memory.say(open.childId, "parent", said)
            val child = repo.find(open.childId)!!
            push.toFamily(familyId, child.name, "${me}가 먼저 답했어요. 같이 답해 주세요", mapOf("childId" to open.childId), exceptUser = userId)
            val mood = repo.state(open.childId, today())?.first?.let { moodWords(it) } ?: emptyList()
            economy.rewardAnswer(familyId, userId)
            return TalkResult(null, null, emptyList(), mood, left, harshNotice(choice, open.childId, userId), sent = true, waitingFor = Roles.label(partnerRole))
        }

        val split = first != null && Couple.mismatch(first.response, mine)
        val firstLabel = first?.let { Roles.label(partnerRole) }
        val situation =
            when {
                first == null -> {
                    "아이가 \"${event.childLine}\"라고 말했더니 부모가 \"$said\"라고 답했다"
                }

                split -> {
                    "아이가 \"${event.childLine}\"라고 말했더니 ${firstLabel}는 \"${first.said}\", ${me}는 \"$said\"라고 서로 다르게 답했다. " +
                        "아이는 누구 말을 들어야 할지 헷갈린다"
                }

                else -> {
                    "아이가 \"${event.childLine}\"라고 말했더니 ${firstLabel}는 \"${first.said}\", ${me}는 \"$said\"라고 답했다"
                }
            }
        val result =
            respond(
                userId,
                open.childId,
                c,
                said,
                left,
                situation = situation,
                wants = if (split) "엄마 아빠 말이 왜 다른지 묻고 싶다" else "부모의 답에 반응하고 싶다",
                eventLine = if (first == null) event.childLine else null,
                confused = if (split) "${firstLabel}랑 $me 말이 달라… 누구 말 들어?" else null,
            ) {
                children.answerWith(
                    userId,
                    childEventId,
                    if (c.safety ==
                        SafetyLabel.ABUSIVE
                    ) {
                        it
                    } else {
                        mine
                    },
                    choice?.id,
                    inputText,
                    first?.response,
                )
            }
        if (split && result.reply != null) {
            jdbc
                .sql("update child_event set reaction = ? where id = ?")
                .param(result.reply)
                .param(childEventId)
                .update()
        }
        if (result.sent && (event.type != EventType.DAILY || kotlin.math.abs(c.warmth) == 2 || split)) {
            val importance = if (event.type == EventType.DAILY) 2 else 3
            memory.card(open.childId, "${open.date} 아이: \"${event.childLine}\" → 부모: \"$said\"", importance)
        }
        // 가장 차가운 선택지(W −2)를 처음 고르면 아동학대 예방 안내 (PRD-v2 2-3: 선택은 할 수 있지만 게임은 보상하지 않는다)
        if (result.sent) economy.rewardAnswer(familyId, userId) // 아이 말에 답하기 미션 (그날 바로 콩)
        return result.copy(stats = choiceStats(event), notice = result.notice ?: harshNotice(choice, open.childId, userId))
    }

    /**
     * 가장 차가운 선택지(W −2)를 처음 고르면 아동학대 예방 안내 (PRD-v2 2-3). 커플이면 사람마다 처음 한 번:
     * 방금 쓴 내 답까지 세어 하나뿐이면 처음이다
     */
    private fun harshNotice(
        choice: com.miriparent.engine.ChoiceDef?,
        childId: Long,
        userId: Long,
    ): String? {
        if (choice == null || choice.warmth > -2) return null
        val mine =
            jdbc
                .sql("select count(*) from interaction where child_id = ? and user_id = ? and warmth <= -2 and choice_id is not null")
                .param(childId)
                .param(userId)
                .query(Int::class.java)
                .single()
        return if (mine <= 1) Safety.ABUSE_NOTICE else null
    }

    /** 기획서 커뮤니티 '선택 통계': 같은 이벤트에서 선택지별 비율. 소수 응답으로 특정 집을 짐작하지 못하게 100건 미만은 숨긴다 */
    private fun choiceStats(event: com.miriparent.engine.EventDef): List<ChoiceStat>? {
        val counts =
            jdbc
                .sql("select choice_id, count(*) from interaction where event_id = ? and choice_id is not null group by choice_id")
                .param(event.id)
                .query { rs, _ -> rs.getString(1) to rs.getInt(2) }
                .list()
                .toMap()
        val total = counts.values.sum()
        if (total < FriendService.STATS_MIN) return null
        return event.choices.map { ChoiceStat(it.label, Math.round(100.0 * (counts[it.id] ?: 0) / total).toInt()) }
    }

    /** 안전 분류에 따라 처리하고, 괜찮으면 엔진 적용(apply) 후 아이 대답을 만든다 */
    private fun respond(
        userId: Long,
        childId: Long,
        c: Classification,
        said: String,
        turnsLeft: Int,
        situation: String,
        wants: String,
        eventLine: String? = null,
        confused: String? = null, // 커플 의견이 갈렸을 때 LLM이 없으면 쓸 대사
        apply: (Response) -> com.miriparent.engine.ChildStats,
    ): TalkResult {
        val before = repo.state(childId, today())?.first
        when (c.safety) {
            // 부모 본인의 위기 신호: 게임 대사를 멈추고 상담 안내. 말은 저장하지 않는다
            SafetyLabel.USER_CRISIS -> {
                memory.say(childId, "parent", "(안전 안내로 대신함)", SafetyLabel.USER_CRISIS)
                return TalkResult(null, null, emptyList(), emptyList(), turnsLeft, Safety.CRISIS_NOTICE, sent = false)
            }

            // 아이에게 성적·연애적인 말: 보내지 않는다
            SafetyLabel.SEXUAL -> {
                memory.say(childId, "parent", "(보내지 않음)", SafetyLabel.SEXUAL)
                return TalkResult(null, null, emptyList(), emptyList(), turnsLeft, Safety.SEXUAL_NOTICE, sent = false)
            }

            // 폭언·체벌: 아이는 위축되고 지표가 크게 떨어진다 (규칙 엔진의 가장 나쁜 응답). 안내는 처음 한 번
            SafetyLabel.ABUSIVE -> {
                val first = abusiveCount(childId, todayOnly = false) == 0
                memory.say(childId, "parent", "(심한 말)", SafetyLabel.ABUSIVE)
                val after = apply(Response(-2, 2, setOf("위협")))
                val line = WITHDRAWN[abusiveCount(childId, todayOnly = false) % WITHDRAWN.size]
                memory.say(childId, "child", line)
                return TalkResult(
                    line,
                    "위축",
                    topChanges(before ?: after, after),
                    moodWords(after),
                    turnsLeft,
                    if (first) Safety.ABUSE_NOTICE else null,
                    sent = true,
                )
            }

            SafetyLabel.OK -> {
                Unit
            }
        }
        val after = apply(Response(c.warmth, c.structure, c.tags))
        eventLine?.let { memory.say(childId, "child", it) }
        memory.say(childId, "parent", said)
        val (sheet, _) = sheet(childId)
        val spoken = dialogue.speak(DialogueInput(sheet, moodWords(after), memory.view(childId), situation, wants))
        val line =
            if (confused != null && !spoken.fromLlm &&
                sheet.ageYears > 1
            ) {
                spoken.copy(utterance = confused, emotion = "혼란")
            } else {
                spoken
            }
        memory.say(childId, "child", line.utterance)
        return TalkResult(line.utterance, line.emotion, topChanges(before ?: after, after), moodWords(after), turnsLeft, null, sent = true)
    }
}
