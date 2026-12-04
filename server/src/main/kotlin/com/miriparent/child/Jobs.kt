package com.miriparent.child

import org.slf4j.LoggerFactory
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

/**
 * 하루 일정. 새벽 4시에 상태 갱신(나이 증가 포함), 아침 8시에 이벤트 배정.
 * ponytail: 서버 1대 기준. 여러 대로 늘리면 ShedLock 같은 분산 잠금을 건다 (지금도 하루 상태·이벤트는 unique라 중복은 막힌다)
 */
@Component
class Jobs(
    private val children: ChildService,
    private val repo: ChildRepository,
    private val push: com.miriparent.api.Push,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    @Scheduled(cron = "0 0 4 * * *", zone = "Asia/Seoul")
    fun nightly() = each("새벽 갱신") { children.dailyTick(it) }

    @Scheduled(cron = "0 0 8 * * *", zone = "Asia/Seoul")
    fun morning() = each("아침 이벤트") { morningWithPush(it) }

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
