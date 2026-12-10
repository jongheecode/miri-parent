package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.engine.Catalog
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException

data class Neighborhood(
    val dong: String? = null, // 예: 망원동
    val names: Map<String, String> = emptyMap(), // 장소 id → 실제 이름 (예: school → 망원초등학교)
)

/**
 * 우리 동네 (PRD-v2 4-5): 위치 정보 없이 동 이름과 장소 이름을 직접 적는다. 좌표를 받지 않아 위치정보법 부담이 없다.
 * 내 화면의 지도 이름표에만 쓰인다 (친구·커뮤니티에는 보이지 않고, 사건 문구에도 넣지 않는다).
 * ponytail: 지도 API(카카오·네이버) 검색으로 장소 고르기는 키가 생기면
 */
@RestController
class NeighborhoodController(
    private val jdbc: JdbcClient,
) {
    companion object {
        const val MAX_NAME = 20
        private val ok = Regex("^[가-힣A-Za-z0-9 .·-]+$") // 이모지·기호 없이
    }

    private fun familyOf(userId: Long): Long =
        jdbc
            .sql("select family_id from family_member where user_id = ?")
            .param(userId)
            .query(Long::class.java)
            .optional()
            .orElseThrow { ResponseStatusException(HttpStatus.CONFLICT, "가족이 먼저 필요하다") }

    fun of(familyId: Long): Neighborhood {
        val dong =
            jdbc
                .sql("select coalesce(dong, '') from family where id = ?")
                .param(familyId)
                .query(String::class.java)
                .single()
                .ifEmpty { null }
        val names =
            jdbc
                .sql("select place_id, name from family_place where family_id = ?")
                .param(familyId)
                .query { rs, _ -> rs.getString(1) to rs.getString(2) }
                .list()
                .toMap()
        return Neighborhood(dong, names)
    }

    @GetMapping("/me/neighborhood")
    fun get(
        @AuthenticationPrincipal jwt: Jwt,
    ) = of(familyOf(jwt.userId))

    @PutMapping("/me/neighborhood")
    @Transactional
    fun put(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody req: Neighborhood,
    ): Neighborhood {
        val family = familyOf(jwt.userId)
        val clean = { s: String? -> s?.trim()?.ifEmpty { null } }
        val dong = clean(req.dong)
        val known = Catalog.places.map { it.id }.toSet()
        val names = req.names.mapValues { clean(it.value) }.filterValues { it != null }.mapValues { it.value!! }
        (listOfNotNull(dong) + names.values).forEach {
            if (it.length > MAX_NAME || !ok.matches(it)) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "${MAX_NAME}자 안, 글자와 숫자만")
        }
        if (names.keys.any { it !in known }) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "없는 장소")
        jdbc.sql("update family set dong = ? where id = ?").param(dong).param(family).update()
        jdbc.sql("delete from family_place where family_id = ?").param(family).update()
        names.forEach { (place, name) ->
            jdbc
                .sql("insert into family_place (family_id, place_id, name) values (?, ?, ?)")
                .param(family)
                .param(place)
                .param(name)
                .update()
        }
        return of(family)
    }
}
