package com.miriparent.child

import com.miriparent.engine.Axis
import com.miriparent.engine.Catalog
import com.miriparent.engine.ChildStats
import com.miriparent.engine.PlaceStatus
import com.miriparent.engine.Source
import com.miriparent.engine.Stat
import com.miriparent.engine.Temperament
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import tools.jackson.databind.json.JsonMapper
import tools.jackson.module.kotlin.readValue
import java.sql.ResultSet
import java.time.LocalDate

/** child.temperament JSONB: 타고난 값(±10 한도의 기준), 지금 값, 축마다 누구를 닮았는지 */
data class TemperamentDoc(
    val born: Temperament,
    val current: Temperament,
    val source: Map<Axis, Source>,
)

data class ChildRow(
    val id: Long,
    val familyId: Long,
    val name: String,
    val seed: Long,
    val bornOn: LocalDate,
    val temperament: TemperamentDoc,
    val lastResponseOn: LocalDate,
    val status: String = "growing", // growing | ended(18살) | stopped(커플 해제)
    val pausedUntil: LocalDate? = null, // 휴가 모드
    val stoppedOn: LocalDate? = null,
)

private val statColumns =
    linkedMapOf(
        Stat.ATTACHMENT to "attachment",
        Stat.REGULATION to "regulation",
        Stat.SELF_ESTEEM to "self_esteem",
        Stat.SOCIAL to "social",
        Stat.LEARNING to "learning",
        Stat.HEALTH to "health",
        Stat.STRESS to "stress",
        Stat.TRUST to "trust",
    )

@Repository
class ChildRepository(
    private val jdbc: JdbcClient,
    private val json: JsonMapper,
) {
    private fun child(rs: ResultSet) =
        ChildRow(
            id = rs.getLong("id"),
            familyId = rs.getLong("family_id"),
            name = rs.getString("name"),
            seed = rs.getLong("seed"),
            bornOn = rs.getObject("born_on", LocalDate::class.java),
            temperament = json.readValue(rs.getString("temperament")),
            lastResponseOn = rs.getObject("last_response_on", LocalDate::class.java),
            status = rs.getString("status"),
            pausedUntil = rs.getObject("paused_until", LocalDate::class.java),
            stoppedOn = rs.getObject("stopped_on", LocalDate::class.java),
        )

    data class Due(
        val userId: Long,
        val childId: Long,
        val childName: String,
        val childLine: String,
    )

    /** 이 시간에 알림을 받기로 했고, 오늘 이벤트에 아직 답하지 않은 사람 */
    fun dueToday(
        hour: Int,
        today: LocalDate,
    ): List<Due> =
        jdbc
            .sql(
                """
                select u.id, c.id, c.name, e.event_id from users u
                join family_member m on m.user_id = u.id
                join child c on c.family_id = m.family_id and c.status = 'growing'
                join child_event e on e.child_id = c.id and e.date = ? and e.status <> 'answered'
                where u.push_hour = ?
                  and not exists (select 1 from interaction i where i.child_event_id = e.id and i.user_id = u.id)
                """,
            ).param(today)
            .param(hour)
            .query { rs, _ ->
                val line = Catalog.events.firstOrNull { it.id == rs.getString(4) }?.childLine ?: ""
                Due(rs.getLong(1), rs.getLong(2), rs.getString(3), line)
            }.list()

    /** 성장이 멈춘 지 [days]일 지난 아이의 가족을 지운다 (아이·상태·기록이 함께 지워진다). 지운 가족 수 */
    fun purgeStopped(
        days: Long,
        today: LocalDate,
    ): Int =
        jdbc
            .sql("delete from family where id in (select family_id from child where status = 'stopped' and stopped_on < ?)")
            .param(today.minusDays(days))
            .update()

    /** 휴가로 멈춘 날만큼 태어난 날·마지막 응답 날을 미룬다 (나이와 부재 일수가 그대로 남는다) */
    fun postpone(
        id: Long,
        days: Int,
    ) {
        jdbc
            .sql("update child set born_on = born_on + ?, last_response_on = last_response_on + ? where id = ?")
            .param(days)
            .param(days)
            .param(id)
            .update()
    }

    fun find(id: Long): ChildRow? =
        jdbc
            .sql("select * from child where id = ?")
            .param(id)
            .query { rs, _ -> child(rs) }
            .optional()
            .orElse(null)

    fun growingIds(): List<Long> =
        jdbc
            .sql("select id from child where status = 'growing' order by id")
            .query(Long::class.java)
            .list()
            .filterNotNull()

    fun insert(
        familyId: Long,
        name: String,
        seed: Long,
        bornOn: LocalDate,
        stage: String,
        doc: TemperamentDoc,
    ): Long =
        jdbc
            .sql(
                """
                insert into child (family_id, name, seed, born_on, stage, temperament, last_response_on)
                values (?, ?, ?, ?, ?, cast(? as jsonb), ?) returning id
                """,
            ).param(familyId)
            .param(name)
            .param(seed)
            .param(bornOn)
            .param(stage)
            .param(json.writeValueAsString(doc))
            .param(bornOn)
            .query(Long::class.java)
            .single()

    fun updateGrowth(
        id: Long,
        ageYears: Int,
        stage: String,
        doc: TemperamentDoc,
        status: String,
    ) {
        jdbc
            .sql("update child set age_years = ?, stage = ?, temperament = cast(? as jsonb), status = ? where id = ?")
            .param(ageYears)
            .param(stage)
            .param(json.writeValueAsString(doc))
            .param(status)
            .param(id)
            .update()
    }

    fun touchResponse(
        id: Long,
        on: LocalDate,
    ) {
        jdbc
            .sql("update child set last_response_on = greatest(last_response_on, ?) where id = ?")
            .param(on)
            .param(id)
            .update()
    }

    fun isMember(
        familyId: Long,
        userId: Long,
    ): Boolean =
        jdbc
            .sql("select exists(select 1 from family_member where family_id = ? and user_id = ?)")
            .param(familyId)
            .param(userId)
            .query(Boolean::class.java)
            .single()

    fun parentTraits(familyId: Long): List<Temperament> =
        jdbc
            .sql(
                """
                select t.* from family_member m join trait_profile t on t.user_id = m.user_id
                where m.family_id = ? order by m.user_id
                """,
            ).param(familyId)
            .query { rs, _ ->
                Temperament(
                    activity = rs.getInt("extraversion"),
                    sensitivity = rs.getInt("sensitivity"),
                    curiosity = rs.getInt("openness"),
                    persistence = rs.getInt("conscientiousness"),
                    kindness = rs.getInt("agreeableness"),
                )
            }.list()

    // 하루 상태 스냅샷

    fun state(
        childId: Long,
        date: LocalDate,
    ): Pair<ChildStats, Boolean>? =
        jdbc
            .sql("select * from child_state where child_id = ? and date = ?")
            .param(childId)
            .param(date)
            .query { rs, _ ->
                ChildStats(statColumns.mapValues { (_, col) -> rs.getDouble(col) }) to rs.getBoolean("grandparent_care")
            }.optional()
            .orElse(null)

    /**
     * 아이가 실제로 시작한 날 (첫 상태 기록). born_on은 휴가 모드에서 뒤로 밀리므로 지난 기록의 시작으로는 이걸 쓴다
     */
    fun firstDay(child: ChildRow): LocalDate =
        jdbc
            .sql("select min(date) from child_state where child_id = ?")
            .param(child.id)
            .query(LocalDate::class.java)
            .optional()
            .orElse(null) ?: child.bornOn

    /** [date] 당일이나 그 전 마지막 상태 (하루가 비어도 읽는다) */
    fun stateOnOrBefore(
        childId: Long,
        date: LocalDate,
    ): ChildStats? =
        jdbc
            .sql("select * from child_state where child_id = ? and date <= ? order by date desc limit 1")
            .param(childId)
            .param(date)
            .query { rs, _ -> ChildStats(statColumns.mapValues { (_, col) -> rs.getDouble(col) }) }
            .optional()
            .orElse(null)

    fun latestState(childId: Long): Pair<LocalDate, ChildStats>? =
        jdbc
            .sql("select * from child_state where child_id = ? order by date desc limit 1")
            .param(childId)
            .query { rs, _ ->
                rs.getObject("date", LocalDate::class.java) to
                    ChildStats(statColumns.mapValues { (_, col) -> rs.getDouble(col) })
            }.optional()
            .orElse(null)

    /** 그날 상태를 쓴다. 이미 있으면 덮어쓴다 */
    fun saveState(
        childId: Long,
        date: LocalDate,
        stats: ChildStats,
        grandparentCare: Boolean,
    ) {
        val cols = statColumns.values.joinToString()
        val marks = statColumns.values.joinToString { "?" }
        val updates = statColumns.values.joinToString { "$it = excluded.$it" }
        var spec =
            jdbc
                .sql(
                    """
                    insert into child_state (child_id, date, $cols, grandparent_care) values (?, ?, $marks, ?)
                    on conflict (child_id, date) do update set $updates, grandparent_care = excluded.grandparent_care
                    """,
                ).param(childId)
                .param(date)
        statColumns.keys.forEach { spec = spec.param(stats[it]) }
        spec.param(grandparentCare).update()
    }

    // 장소

    fun places(childId: Long): Map<String, PlaceStatus> =
        jdbc
            .sql("select place_id, status from child_place where child_id = ?")
            .param(childId)
            .query { rs, _ -> rs.getString("place_id") to PlaceStatus.valueOf(rs.getString("status")) }
            .list()
            .toMap()

    fun savePlaces(
        childId: Long,
        on: LocalDate,
        before: Map<String, PlaceStatus>,
        after: Map<String, PlaceStatus>,
    ) {
        after.forEach { (place, status) ->
            if (before[place] == status) return@forEach
            jdbc
                .sql(
                    """
                    insert into child_place (child_id, place_id, status, opened_on, reason) values (?, ?, ?, ?, 'age')
                    on conflict (child_id, place_id) do update set status = excluded.status,
                      opened_on = coalesce(child_place.opened_on, excluded.opened_on), reason = excluded.reason
                    """,
                ).param(childId)
                .param(place)
                .param(status.name)
                .param(if (status == PlaceStatus.OPEN) on else null)
                .update()
        }
    }
}
