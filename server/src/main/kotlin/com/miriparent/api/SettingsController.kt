package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildService
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate

data class SettingsView(
    val pushHour: Int,
    val mode: String?, // solo | couple
    val partnerRole: String?,
    val childId: Long?,
    val childStatus: String?, // growing | stopped | ended
    val pausedUntil: LocalDate?, // 휴가 중이면 마지막 날
    val deleteOn: LocalDate?, // 성장이 멈춘 아이가 지워지는 날
)

data class SettingsRequest(
    val pushHour: Int,
)

data class VacationRequest(
    val days: Int,
)

/**
 * 설정 (기획서 화면 10): 알림 시간, 휴가 모드, 커플 해제, 계정(데이터) 삭제.
 * 기획서 '개인정보·윤리 설계': 커플 해제 시 함께 키운 아이는 성장을 멈추고 30일 뒤 삭제, 탈퇴 시 계정 정보 삭제.
 * ponytail: 두 사람이 동의해 한 명에게 아이를 넘기는 기능은 아직 없다. 해제 요청이 생기면 넘기기 동의 흐름을 붙인다
 */
@RestController
class SettingsController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val children: ChildService,
    private val push: Push,
    private val clock: Clock,
) {
    companion object {
        const val VACATION_MAX_DAYS = 14 // 기획서: 휴가 모드로 최대 2주
        const val DELETE_AFTER_DAYS = 30L
    }

    private fun today() = LocalDate.now(clock)

    private fun familyOf(userId: Long): Long? =
        jdbc
            .sql("select family_id from family_member where user_id = ?")
            .param(userId)
            .query(Long::class.java)
            .optional()
            .orElse(null)

    private fun childOf(familyId: Long) =
        jdbc
            .sql("select id from child where family_id = ? order by id desc limit 1")
            .param(familyId)
            .query(Long::class.java)
            .optional()
            .orElse(null)
            ?.let { repo.find(it) }

    @GetMapping("/me/settings")
    fun get(
        @AuthenticationPrincipal jwt: Jwt,
    ): SettingsView {
        val uid = jwt.userId
        val hour =
            jdbc
                .sql("select push_hour from users where id = ?")
                .param(uid)
                .query(Int::class.java)
                .single()
        val fid = familyOf(uid)
        val mode =
            fid?.let {
                jdbc
                    .sql("select mode from family where id = ?")
                    .param(it)
                    .query(String::class.java)
                    .single()
            }
        val partner =
            fid?.let {
                jdbc
                    .sql("select role from family_member where family_id = ? and user_id <> ?")
                    .param(it)
                    .param(uid)
                    .query(String::class.java)
                    .optional()
                    .orElse(null)
            }
        val child = fid?.let { childOf(it) }
        return SettingsView(
            pushHour = hour,
            mode = mode,
            partnerRole = partner,
            childId = child?.id,
            childStatus = child?.status,
            pausedUntil = child?.pausedUntil?.takeIf { !it.isBefore(today()) },
            deleteOn = child?.stoppedOn?.plusDays(DELETE_AFTER_DAYS),
        )
    }

    /** 아침 메시지 푸시 시간 (6~22시, 매시 정각) */
    @PutMapping("/me/settings")
    fun put(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: SettingsRequest,
    ): SettingsView {
        if (body.pushHour !in 6..22) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "알림 시간은 6~22시")
        jdbc
            .sql("update users set push_hour = ? where id = ?")
            .param(body.pushHour)
            .param(jwt.userId)
            .update()
        return get(jwt)
    }

    private fun myChild(
        userId: Long,
        childId: Long,
    ) = repo.find(childId)?.takeIf { repo.isMember(it.familyId, userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)

    /** 휴가 모드: 오늘부터 [days]일 동안 성장을 멈춘다. 나이·지표가 그대로이고 이벤트가 오지 않는다 */
    @PostMapping("/children/{id}/vacation")
    @Transactional
    fun startVacation(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody body: VacationRequest,
    ): SettingsView {
        val child = myChild(jwt.userId, id)
        if (body.days !in 1..VACATION_MAX_DAYS) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "휴가는 1~14일")
        children.requireActive(child) // 이미 휴가 중이거나 멈춘 아이면 409
        children.dailyTick(id) // 오늘 상태까지 만든 뒤 멈춘다
        jdbc
            .sql("update child set paused_until = ? where id = ?")
            .param(today().plusDays(body.days - 1L))
            .param(id)
            .update()
        return get(jwt)
    }

    /** 휴가를 일찍 끝낸다. 오늘 이벤트가 아직 없으면 바로 보낸다 */
    @DeleteMapping("/children/{id}/vacation")
    @Transactional
    fun endVacation(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
    ): SettingsView {
        myChild(jwt.userId, id)
        jdbc
            .sql("update child set paused_until = ? where id = ? and paused_until >= ?")
            .param(today().minusDays(1))
            .param(id)
            .param(today())
            .update()
        children.morning(id)
        return get(jwt)
    }

    /** 함께 키우는 아이의 성장을 멈추고 30일 뒤 지운다. 두 사람 모두 그동안 결산을 볼 수 있다 */
    private fun stopChildren(familyId: Long) {
        jdbc
            .sql("update child set status = 'stopped', stopped_on = ? where family_id = ? and status = 'growing'")
            .param(today())
            .param(familyId)
            .update()
    }

    /** 커플 해제 (기획서 '개인정보·윤리 설계') */
    @PostMapping("/families/me/unlink")
    @Transactional
    fun unlink(
        @AuthenticationPrincipal jwt: Jwt,
    ): SettingsView {
        val fid = familyOf(jwt.userId) ?: throw ResponseStatusException(HttpStatus.CONFLICT, "가족이 없다")
        val couple =
            jdbc
                .sql("select count(*) from family_member where family_id = ?")
                .param(fid)
                .query(Int::class.java)
                .single() >= 2
        if (!couple) throw ResponseStatusException(HttpStatus.CONFLICT, "커플로 연결돼 있지 않다")
        stopChildren(fid)
        push.toFamily(fid, "미리부모", "커플 연결이 해제됐어요. 함께 키운 기록은 30일 동안 볼 수 있어요.", emptyMap(), exceptUser = jwt.userId)
        return get(jwt)
    }

    /**
     * 계정 삭제. 혼자 키우던 가족은 아이까지 바로 지운다. 커플이면 해제처럼 아이를 멈추고(상대는 30일 동안 기록을 본다)
     * 내 계정·성향 점수·기기만 지운다. 함께 쌓은 응답 기록은 작성자 없이 남는다.
     */
    @DeleteMapping("/me")
    @Transactional
    fun deleteMe(
        @AuthenticationPrincipal jwt: Jwt,
    ): Map<String, Boolean> {
        val uid = jwt.userId
        familyOf(uid)?.let { fid ->
            val others =
                jdbc
                    .sql("select count(*) from family_member where family_id = ? and user_id <> ?")
                    .param(fid)
                    .param(uid)
                    .query(Int::class.java)
                    .single()
            if (others == 0) {
                jdbc.sql("delete from family where id = ?").param(fid).update()
            } else {
                stopChildren(fid)
                push.toFamily(fid, "미리부모", "상대가 계정을 삭제했어요. 함께 키운 기록은 30일 동안 볼 수 있어요.", emptyMap(), exceptUser = uid)
            }
        }
        jdbc.sql("delete from report where kind = 'talked' and (payload->>'userId')::bigint = ?").param(uid).update()
        jdbc.sql("delete from users where id = ?").param(uid).update()
        return mapOf("deleted" to true)
    }
}
