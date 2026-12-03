package com.miriparent.child

import com.miriparent.engine.Catalog
import org.springframework.boot.context.event.ApplicationReadyEvent
import org.springframework.context.event.EventListener
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Component
import tools.jackson.databind.json.JsonMapper

/** 규칙 데이터(rules 폴더의 JSON)를 event·place 표에 맞춘다. 이벤트를 고치면 다음 배포 때 반영된다 */
@Component
class RuleSync(
    private val jdbc: JdbcClient,
    private val json: JsonMapper,
) {
    @EventListener(ApplicationReadyEvent::class)
    fun sync() {
        Catalog.places.forEach {
            jdbc
                .sql(
                    """
                    insert into place (id, type, min_age, max_age) values (?, ?, ?, ?)
                    on conflict (id) do update set type = excluded.type, min_age = excluded.min_age, max_age = excluded.max_age
                    """,
                ).param(it.id)
                .param(it.type.name)
                .param(it.minAge)
                .param(it.maxAge)
                .update()
        }
        Catalog.events.forEach {
            jdbc
                .sql(
                    """
                    insert into event (id, type, condition, script) values (?, ?, cast(? as jsonb), cast(? as jsonb))
                    on conflict (id) do update set type = excluded.type, condition = excluded.condition, script = excluded.script
                    """,
                ).param(it.id)
                .param(it.type.name)
                .param(json.writeValueAsString(it.condition))
                .param(json.writeValueAsString(mapOf("childLine" to it.childLine, "choices" to it.choices)))
                .update()
        }
    }
}
