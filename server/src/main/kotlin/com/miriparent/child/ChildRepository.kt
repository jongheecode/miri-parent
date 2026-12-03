package com.miriparent.child

import com.miriparent.engine.Axis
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
        )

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
