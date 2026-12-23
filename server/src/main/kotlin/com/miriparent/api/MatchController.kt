package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildRow
import com.miriparent.child.Personalities
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Romance
import com.miriparent.image.FaceArt
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** 모르는 가족에게 보이는 아이: 일러스트 아바타 색, 이름 첫 글자, 나이, 성격 한 줄. 실사 얼굴·부모 정보·위치는 없다 */
data class MatchCard(
    val childId: Long,
    val initial: String,
    val age: Int,
    val about: String?,
    val look: Map<String, Any>,
)

data class MatchRequestView(
    val id: Long,
    val from: MatchCard,
)

data class MatchView(
    val listed: Boolean, // 우리 아이를 소개팅 주선에 올렸는지
    val eligible: Boolean, // 19살 이상이고 만나는 사람이 없는지
    val candidates: List<MatchCard>,
    val incoming: List<MatchRequestView>, // 받은 신청
    val sent: List<Long>, // 신청한 아이들
)

data class MatchAskRequest(
    val childId: Long,
)

data class MatchBlockRequest(
    val childId: Long,
    val report: Boolean = false,
)

/**
 * 커뮤니티 소개팅 주선 (PRD-v2 3-3, 소셜 2단계 기준). 성인 아이를 키우는 가족끼리 서로 신청·수락하면 연애가 시작된다.
 * 모르는 상대에게는 일러스트 아바타와 성격 한 줄만 보인다. 차단하면 양쪽 모두 서로 보이지 않고, 신고는 검수용으로 남는다.
 * ponytail: 자유 채팅·게시판은 검수 체계가 생긴 뒤에
 */
@RestController
class MatchController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val friends: FriendService,
    private val personalities: Personalities,
    private val romance: RomanceController,
    private val push: Push,
    private val clock: Clock,
) {
    private fun today() = LocalDate.now(clock)

    private fun ageOf(c: ChildRow) = AgeClock.ageAt(ChronoUnit.DAYS.between(c.bornOn, today()).toInt().coerceAtLeast(0)).years

    private fun myChild(userId: Long): ChildRow =
        friends.childOf(friends.familyOf(userId))?.takeIf { it.status == "growing" }
            ?: throw ResponseStatusException(HttpStatus.CONFLICT, "키우는 아이가 없다")

    private fun dating(childId: Long): Boolean =
        jdbc
            .sql("select exists(select 1 from romance where (child_a = ? or child_b = ?) and stage <> 'DECLINED')")
            .param(childId)
            .param(childId)
            .query(Boolean::class.java)
            .single()

    private fun eligible(c: ChildRow) = ageOf(c) >= Romance.MIN_AGE && !dating(c.id)

    private fun card(c: ChildRow) = MatchCard(c.id, c.name.take(1), ageOf(c), personalities.of(c)?.sign, FaceArt.colors(c.seed))

    /** 서로 차단한 가족은 소개팅 목록에 없다 */
    private fun hidden(familyId: Long): Set<Long> =
        jdbc
            .sql(
                """
                select blocked from match_block where family_id = ?
                union select family_id from match_block where blocked = ?
                """,
            ).param(familyId)
            .param(familyId)
            .query { rs, _ -> rs.getLong(1) }
            .set()

    @GetMapping("/matchmaking")
    fun view(
        @AuthenticationPrincipal jwt: Jwt,
    ): MatchView {
        val me = myChild(jwt.userId)
        val hide = hidden(me.familyId) + me.familyId
        val listed =
            jdbc
                .sql("select exists(select 1 from match_listing where child_id = ?)")
                .param(me.id)
                .query(Boolean::class.java)
                .single()
        val ok = eligible(me)
        val candidates =
            if (!ok || !listed) {
                emptyList()
            } else {
                jdbc
                    .sql("select child_id from match_listing order by created_at desc limit 50")
                    .query { rs, _ -> rs.getLong(1) }
                    .list()
                    .mapNotNull { repo.find(it) }
                    .filter { it.status == "growing" && it.familyId !in hide && eligible(it) }
                    .map { card(it) }
            }
        val incoming =
            jdbc
                .sql("select id, from_child from match_request where to_child = ? and status = 'PENDING'")
                .param(me.id)
                .query { rs, _ -> rs.getLong(1) to rs.getLong(2) }
                .list()
                .mapNotNull { (id, from) -> repo.find(from)?.takeIf { it.familyId !in hide }?.let { MatchRequestView(id, card(it)) } }
        val sent =
            jdbc
                .sql("select to_child from match_request where from_child = ? and status = 'PENDING'")
                .param(me.id)
                .query { rs, _ -> rs.getLong(1) }
                .list()
        return MatchView(listed, ok, candidates, incoming, sent)
    }

    /** 우리 아이를 소개팅 주선에 올린다 (19살 이상, 만나는 사람 없음) */
    @PostMapping("/matchmaking/listing")
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
    ): MatchView {
        val me = myChild(jwt.userId)
        if (!eligible(me)) throw ResponseStatusException(HttpStatus.CONFLICT, "19살 이상, 만나는 사람이 없을 때만")
        jdbc.sql("insert into match_listing (child_id) values (?) on conflict do nothing").param(me.id).update()
        return view(jwt)
    }

    @DeleteMapping("/matchmaking/listing")
    fun unlist(
        @AuthenticationPrincipal jwt: Jwt,
    ): MatchView {
        jdbc.sql("delete from match_listing where child_id = ?").param(myChild(jwt.userId).id).update()
        return view(jwt)
    }

    @PostMapping("/matchmaking/ask")
    fun ask(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody req: MatchAskRequest,
    ): MatchView {
        val me = myChild(jwt.userId)
        val v = view(jwt)
        val target = v.candidates.firstOrNull { it.childId == req.childId } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        jdbc
            .sql("insert into match_request (from_child, to_child) values (?, ?) on conflict do nothing")
            .param(me.id)
            .param(target.childId)
            .update()
        repo.find(target.childId)?.let {
            push.toFamily(it.familyId, "소개팅 주선", "${it.name}에게 소개팅 신청이 왔어요.", mapOf("type" to "match"))
        }
        return view(jwt)
    }

    /** 받은 신청에 답한다. 수락하면 두 아이의 연애가 시작된다 (두 집이 모두 원한 것) */
    @PostMapping("/matchmaking/requests/{id}/{answer}")
    @Transactional
    fun answer(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @PathVariable answer: String,
    ): MatchView {
        val me = myChild(jwt.userId)
        val from =
            jdbc
                .sql("select from_child from match_request where id = ? and to_child = ? and status = 'PENDING'")
                .param(id)
                .param(me.id)
                .query(Long::class.java)
                .list()
                .firstOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val yes =
            when (answer) {
                "accept" -> true
                "decline" -> false
                else -> throw ResponseStatusException(HttpStatus.BAD_REQUEST)
            }
        jdbc
            .sql("update match_request set status = ? where id = ?")
            .param(if (yes) "ACCEPTED" else "DECLINED")
            .param(id)
            .update()
        val other = repo.find(from) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (yes) {
            if (!romance.start(me, other)) throw ResponseStatusException(HttpStatus.CONFLICT, "둘 중 누군가 이미 만나는 사람이 있다")
            jdbc.sql("delete from match_listing where child_id in (?, ?)").param(me.id).param(other.id).update()
        }
        // 연애가 실제로 시작된 뒤에 알린다 (실패하면 위에서 409로 되돌린다). 상대 이름 대신 나이만
        push.toFamily(
            other.familyId,
            "소개팅 주선",
            if (yes) "${ageOf(me)}살 아이네가 소개팅을 수락했어요." else "이번 소개팅은 성사되지 않았어요.",
            mapOf("type" to "match"),
        )
        return view(jwt)
    }

    /** 차단: 서로 보이지 않는다. report면 검수용으로 남긴다 */
    @PostMapping("/matchmaking/block")
    fun block(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody req: MatchBlockRequest,
    ): MatchView {
        val me = myChild(jwt.userId)
        val other = repo.find(req.childId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        jdbc
            .sql(
                "insert into match_block (family_id, blocked, reported) values (?, ?, ?) on conflict (family_id, blocked) do update set reported = match_block.reported or excluded.reported",
            ).param(me.familyId)
            .param(other.familyId)
            .param(req.report)
            .update()
        jdbc
            .sql("update match_request set status = 'DECLINED' where status = 'PENDING' and ((from_child = ? and to_child = ?) or (from_child = ? and to_child = ?))")
            .param(me.id)
            .param(other.id)
            .param(other.id)
            .param(me.id)
            .update()
        return view(jwt)
    }
}
