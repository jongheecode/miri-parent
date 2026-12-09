package com.miriparent.child

import com.miriparent.engine.AgeClock
import com.miriparent.engine.Personality
import com.miriparent.engine.Schedule
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Component
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** 최근 4주 양육 패턴을 읽어 성격 경로를 정한다 (PRD-v2 2-1). 저장하지 않고 그때그때 계산한다 */
@Component
class Personalities(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val clock: Clock,
) {
    companion object {
        const val WINDOW_DAYS = 28L
    }

    fun pattern(
        c: ChildRow,
        today: LocalDate = LocalDate.now(clock),
    ): Personality.Pattern {
        val from = maxOf(repo.firstDay(c), today.minusDays(WINDOW_DAYS - 1))
        val answers =
            jdbc
                .sql("select warmth, structure, (created_at at time zone 'Asia/Seoul')::date as day from interaction where child_id = ? and created_at >= ?::date")
                .param(c.id)
                .param(from)
                .query { rs, _ -> Triple(rs.getInt(1), rs.getInt(2), rs.getObject(3, LocalDate::class.java)) }
                .list()
        val schedule =
            jdbc
                .sql("select r.reply, r.day from schedule_run r join schedule_block b on b.id = r.block_id where b.child_id = ? and r.day >= ? and r.reply is not null")
                .param(c.id)
                .param(from)
                .query { rs, _ -> Schedule.Reply.valueOf(rs.getString(1)) to rs.getObject(2, LocalDate::class.java) }
                .list()
        val days = ChronoUnit.DAYS.between(from, today).toInt().coerceAtLeast(0) // 오늘은 아직 끝나지 않았다
        val active = (answers.map { it.third } + schedule.map { it.second }).toSet()
        val silent = (0 until days).count { from.plusDays(it.toLong()) !in active }
        return Personality.Pattern(
            warmth = answers.map { it.first } + schedule.map { it.first.warmth },
            structure = answers.map { it.second } + schedule.map { it.first.structure },
            days = days,
            silentDays = silent,
        )
    }

    fun of(c: ChildRow): Personality.Path? {
        val today = LocalDate.now(clock)
        val age = AgeClock.ageAt(ChronoUnit.DAYS.between(c.bornOn, today).toInt().coerceAtLeast(0)).years
        return Personality.path(pattern(c, today), c.temperament.current, age)
    }
}
