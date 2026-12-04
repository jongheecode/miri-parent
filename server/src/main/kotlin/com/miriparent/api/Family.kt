package com.miriparent.api

import com.miriparent.auth.userId
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.security.SecureRandom

/** 아이가 부모를 부르는 이름. 가족 구성원마다 하나 */
object Roles {
    val ALL = setOf("mom", "dad")

    fun label(role: String?) = if (role == "dad") "아빠" else "엄마"

    fun check(role: String?): String = role?.takeIf { it in ALL } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "역할은 mom 또는 dad")
}

data class JoinRequest(
    val code: String,
    val role: String,
)

/**
 * 커플 연결 (기획서 '커플 모드'): 한 사람이 초대 코드를 만들고, 다른 사람이 그 코드로 들어온다.
 * 들어오는 사람은 성향 설문을 먼저 마쳐야 한다(본인 성향은 본인 계정에서만 입력).
 * ponytail: 커플 해제·아이 넘기기는 설정 화면 단계에서. 지금은 연결만 있다
 */
@RestController
class FamilyController(
    private val jdbc: JdbcClient,
) {
    companion object {
        private const val ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // 헷갈리는 0·O·1·I 제외
        private val random = SecureRandom()
    }

    private fun familyOf(userId: Long): Long? =
        jdbc
            .sql("select family_id from family_member where user_id = ?")
            .param(userId)
            .query(Long::class.java)
            .optional()
            .orElse(null)

    private fun members(familyId: Long): Int =
        jdbc
            .sql("select count(*) from family_member where family_id = ?")
            .param(familyId)
            .query(Int::class.java)
            .single()

    private fun hasChild(familyId: Long): Boolean =
        jdbc
            .sql("select exists(select 1 from child where family_id = ?)")
            .param(familyId)
            .query(Boolean::class.java)
            .single()

    /** 초대 코드 (이미 있으면 그대로). 이미 두 사람이면 409 */
    @PostMapping("/families/me/invite")
    fun invite(
        @AuthenticationPrincipal jwt: Jwt,
    ): Map<String, String> {
        val fid = familyOf(jwt.userId) ?: throw ResponseStatusException(HttpStatus.CONFLICT, "가족 먼저")
        if (members(fid) >= 2) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 두 사람이다")
        val code = (1..6).map { ALPHABET[random.nextInt(ALPHABET.length)] }.joinToString("")
        val saved =
            jdbc
                .sql("update family set invite_code = coalesce(invite_code, ?) where id = ? returning invite_code")
                .param(code)
                .param(fid)
                .query(String::class.java)
                .single()
        return mapOf("code" to saved)
    }

    /**
     * 초대 코드로 들어간다. 내 가족이 이미 있으면 아이가 없고 혼자일 때만 그 가족을 지우고 옮긴다.
     * 상대 가족에 아이가 이미 있으면 그 아이를 같이 키운다 (기질은 태어날 때 정해져 바뀌지 않는다).
     */
    @PostMapping("/families/join")
    @Transactional
    fun join(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: JoinRequest,
    ): Map<String, Long> {
        val uid = jwt.userId
        val role = Roles.check(body.role)
        val hasTraits =
            jdbc
                .sql("select exists(select 1 from trait_profile where user_id = ?)")
                .param(uid)
                .query(Boolean::class.java)
                .single()
        if (!hasTraits) throw ResponseStatusException(HttpStatus.CONFLICT, "성향 설문이 먼저 필요하다")
        val target =
            jdbc
                .sql("select id from family where invite_code = ? for update")
                .param(body.code.trim().uppercase())
                .query(Long::class.java)
                .optional()
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "없는 코드") }
        val mine = familyOf(uid)
        if (mine == target) return mapOf("familyId" to target)
        if (members(target) >= 2) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 두 사람이다")
        if (mine != null) {
            if (members(mine) > 1 || hasChild(mine)) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 함께 키우는 아이가 있다")
            jdbc.sql("delete from family where id = ?").param(mine).update()
        }
        jdbc
            .sql("insert into family_member (family_id, user_id, role) values (?, ?, ?)")
            .param(target)
            .param(uid)
            .param(role)
            .update()
        jdbc.sql("update family set mode = 'couple', invite_code = null where id = ?").param(target).update()
        return mapOf("familyId" to target)
    }
}
