package com.miriparent.engine

import tools.jackson.module.kotlin.jacksonObjectMapper
import tools.jackson.module.kotlin.readValue

/** 규칙 데이터(src/main/resources/rules 폴더의 JSON)를 읽는다. 이벤트와 장소는 코드가 아니라 데이터로 늘린다 */
object Catalog {
    private val mapper = jacksonObjectMapper()

    val events: List<EventDef> by lazy { read("rules/events.json") }
    val places: List<PlaceDef> by lazy { read("rules/places.json") }

    private inline fun <reified T> read(path: String): T {
        val stream = requireNotNull(Catalog::class.java.classLoader.getResourceAsStream(path)) { "$path 없음" }
        return stream.use { mapper.readValue(it) }
    }
}
