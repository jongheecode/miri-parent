package com.miriparent.engine

/** 기획서 '장소의 네 종류' */
enum class PlaceType { BASIC, OPTIONAL, CHILD_LED, EVENT }

enum class PlaceStatus { LOCKED, AVAILABLE, OPEN, CLOSED }

data class PlaceDef(
    val id: String,
    val type: PlaceType,
    val minAge: Int,
    val maxAge: Int? = null,
)

object PlaceRules {
    /**
     * 나이가 되면 '열릴 수 있는 상태'가 된다. 기본 장소는 바로 열리고,
     * 선택·아이 주도 장소는 부모 선택이나 아이의 허락 요청으로 OPEN이 될 때까지 AVAILABLE에 머문다.
     * 이벤트 장소는 사건이 직접 열고 닫는다.
     */
    fun status(
        place: PlaceDef,
        ageYears: Int,
        current: PlaceStatus,
    ): PlaceStatus {
        if (place.type == PlaceType.EVENT) return current
        if (place.maxAge != null && ageYears > place.maxAge) return PlaceStatus.CLOSED
        if (ageYears < place.minAge) return PlaceStatus.LOCKED
        return when {
            place.type == PlaceType.BASIC -> PlaceStatus.OPEN
            current == PlaceStatus.OPEN -> PlaceStatus.OPEN
            else -> PlaceStatus.AVAILABLE
        }
    }

    /** 부모가 허락한 장소를 연다. 나이가 되어 '열릴 수 있는 상태'(AVAILABLE)인 곳만 */
    fun open(
        current: Map<String, PlaceStatus>,
        ids: Set<String>,
    ): Map<String, PlaceStatus> = current.mapValues { (id, s) -> if (id in ids && s == PlaceStatus.AVAILABLE) PlaceStatus.OPEN else s }

    fun update(
        places: List<PlaceDef>,
        ageYears: Int,
        current: Map<String, PlaceStatus>,
    ): Map<String, PlaceStatus> = places.associate { it.id to status(it, ageYears, current[it.id] ?: PlaceStatus.LOCKED) }
}
