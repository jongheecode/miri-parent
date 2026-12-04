package com.miriparent.child

import com.miriparent.api.SettingsController
import org.slf4j.LoggerFactory
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

/**
 * 하루 일정. 새벽 4시에 상태 갱신과 이벤트 배정, 6~22시 매시 정각에 각자 고른 시간의 푸시.
 * ponytail: 서버 1대 기준. 여러 대로 늘리면 ShedLock 같은 분산 잠금을 건다 (지금도 하루 상태·이벤트는 unique라 중복은 막힌다)
 */
@Component
class Jobs(
    private val children: ChildService,
    private val repo: ChildRepository,
    private val push: com.miriparent.api.Push,
    private val clock: java.time.Clock,
    private val friends: com.miriparent.api.FriendService,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    /** 새벽 4시: 상태 갱신(나이 증가 포함) 뒤 오늘 이벤트를 미리 고른다. 푸시는 각자 고른 시간에 (pushDue) */
    @Scheduled(cron = "0 0 4 * * *", zone = "Asia/Seoul")
    fun nightly() {
        each("새벽 갱신·이벤트") {
            children.dailyTick(it)
            children.morning(it)
        }
        runCatching { friends.schedule() }
            .onSuccess { if (it > 0) log.info("공동 사건: ${it}개") }
            .onFailure { log.error("공동 사건 배정 실패", it) }
        val purged = repo.purgeStopped(SettingsController.DELETE_AFTER_DAYS, java.time.LocalDate.now(clock))
        if (purged > 0) log.info("성장이 멈춘 지 30일 지난 가족 삭제: ${purged}개")
    }

    /** 매시: 마감(24시간)이 지난 공동 사건을 양육 좌표로 대신 골라 끝낸다 */
    @Scheduled(cron = "0 30 * * * *", zone = "Asia/Seoul")
    fun settleShared() {
        runCatching { friends.settle() }.onFailure { log.error("공동 사건 마감 실패", it) }
    }

    /** 매시 정각(6~22시): 이 시간에 받기로 한 사람에게, 아직 답하지 않은 오늘 이벤트를 알린다 */
    @Scheduled(cron = "0 0 6-22 * * *", zone = "Asia/Seoul")
    fun pushDue() {
        val hour =
            java.time.LocalTime
                .now(clock)
                .hour
        repo.dueToday(hour, java.time.LocalDate.now(clock)).forEach { due ->
            runCatching { push.toUser(due.userId, due.childName, due.childLine, mapOf("childId" to due.childId)) }
                .onFailure { log.error("아침 푸시 실패: user=${due.userId}", it) }
        }
        friends.dueShared(hour).forEach { (userId, title) ->
            runCatching { push.toUser(userId, "두 집 공동 사건", "$title: 친구네와 같이 정해 주세요", mapOf("screen" to "friends")) }
                .onFailure { log.error("공동 사건 푸시 실패: user=$userId", it) }
        }
    }

    /** 커플 중 한 명만 답하고 12시간이 지난 이벤트를 그 답으로 반영한다 */
    @Scheduled(cron = "0 */10 * * * *", zone = "Asia/Seoul")
    fun settleWaiting() {
        val n = children.settleWaiting()
        if (n > 0) log.info("커플 대기 반영: ${n}건")
    }

    /** 아침 이벤트를 고르고 아이 이름으로 푸시를 보낸다. 문장은 Phase 5에서 LLM이 쓴다 */
    fun morningWithPush(childId: Long) {
        val sent = children.morning(childId) ?: return
        val child = repo.find(childId) ?: return
        val line =
            com.miriparent.engine.Catalog.events
                .first { it.id == sent.eventId }
                .childLine
        push.toFamily(child.familyId, child.name, line, mapOf("childId" to childId, "childEventId" to sent.childEventId))
    }

    private fun each(
        name: String,
        job: (Long) -> Unit,
    ) {
        val ids = repo.growingIds()
        var failed = 0
        ids.forEach { id ->
            runCatching { job(id) }.onFailure {
                failed++
                log.error("$name 실패: child=$id", it)
            }
        }
        log.info("$name: ${ids.size}명, 실패 $failed")
    }
}
