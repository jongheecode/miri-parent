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
) {
    private val log = LoggerFactory.getLogger(javaClass)

    @Scheduled(cron = "0 0 4 * * *", zone = "Asia/Seoul")
    fun nightly() = each("새벽 갱신") { children.dailyTick(it) }

    @Scheduled(cron = "0 0 8 * * *", zone = "Asia/Seoul")
    fun morning() = each("아침 이벤트") { children.morning(it) }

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
