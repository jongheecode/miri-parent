package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.child.ChildService
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Catalog
import com.miriparent.engine.ChildStats
import com.miriparent.engine.Economy
import com.miriparent.engine.Stat
import com.miriparent.engine.inherit
import com.miriparent.image.FaceArt
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.abs
import kotlin.math.roundToInt

data class MeView(
    val userId: Long,
    val hasTraits: Boolean,
    val familyId: Long?,
    val childId: Long?,
    val role: String?, // mom | dad
    val partnerRole: String?, // 커플로 연결됐으면 상대의 역할
    val inviteCode: String?, // 아직 혼자이고 초대 코드를 만들었으면
    val hasFace: Boolean = false, // 내 얼굴 사진을 올렸는지 (원본은 없고 올린 사실만)
)

data class CreateFamilyRequest(
    val role: String = "mom",
)

data class SurveyRequest(
    val answers: List<Int>,
    val parenting: List<Int>? = null, // 양육관 12문항에서 고른 답(0~3). 평균 W·S만 저장한다
    val efficacy: List<Int>? = null, // 사전 마음 점검 4문항(1~5). 처음 한 번만 저장한다
)

data class CreateChildRequest(
    val name: String,
    val seed: Long,
)

data class AnswerRequest(
    val choiceId: String? = null,
    val text: String? = null, // 직접 말하기
)

data class TalkRequest(
    val text: String,
)

data class DeviceRequest(
    val token: String,
)

data class Change(
    val stat: String,
    val delta: Int,
)

data class TodayEvent(
    val childEventId: Long,
    val eventId: String,
    val answered: Boolean, // 내가 답했다 (커플이면 상대를 기다리는 중일 수 있다)
    val childLine: String,
    val choices: List<Map<String, String>>,
    val waitingFor: String? = null, // 내가 먼저 답하고 상대("아빠")를 기다리는 중
    val partnerAnswered: String? = null, // 상대("엄마")가 먼저 답했다
)

data class ChildView(
    val id: Long,
    val name: String,
    val ageYears: Int,
    val stage: String,
    val daysOld: Int,
    val temperament: Map<String, Int>,
    val source: Map<String, String>,
    val mood: List<String>,
    val place: String,
    val places: Map<String, String>,
    val today: TodayEvent?,
    val grandparentCare: Boolean,
    val status: String = "growing", // growing | stopped(커플 해제, deleteOn에 삭제) | ended
    val pausedUntil: LocalDate? = null, // 휴가 중이면 마지막 날
    val deleteOn: LocalDate? = null,
    val daysAway: Int = 0, // 마지막으로 답한 날부터 며칠 지났는지 (2 이상이면 어제를 놓쳤다)
    val todayDiff: List<Map<String, Any>> = emptyList(), // 어제보다 눈에 띄게 달라진 지표 [{stat, up}], 숫자 없이 방향만
    val face: String? = null, // 지금 나이 얼굴 사진 (data URI). 가족 누구도 사진을 안 올렸으면 null
    val look: Map<String, Any> = emptyMap(), // 홈 캐릭터 생김새 {skin, hair, shirt, longHair}
    val personality: String? = null, // 요즘 모습 한 줄 (성격 경로, 판정 없이). 네 살 전이거나 아직 없으면 null
    val path: String? = null, // 성격 경로 id: 앱은 캐릭터 자세(움츠림·팔짱)에만 쓰고 이름을 보여 주지 않는다
    val placeNames: Map<String, String> = emptyMap(), // 우리 동네 실제 장소 이름 (내 가족 화면에서만)
    val elder: String? = null, // 다음 판: 지난 판의 우리 아이(지금은 젊은 부모)가 건네는 한마디 (PRD-v2 3-4)
)

/** 화면에 보이는 지표 이름. 스트레스·신뢰는 숨은 지표라 숫자로 내보내지 않는다 (기획서 '지표 체계') */
internal val visibleStats =
    linkedMapOf(
        Stat.ATTACHMENT to "애착",
        Stat.REGULATION to "정서 조절",
        Stat.SELF_ESTEEM to "자존감",
        Stat.SOCIAL to "사회성",
        Stat.LEARNING to "학습 흥미",
        Stat.HEALTH to "건강",
    )

/** 수치 대신 단어로 보여 주는 오늘 상태 (홈 패널의 세 알약) */
fun moodWords(s: ChildStats): List<String> =
    listOf(
        when {
            s[Stat.STRESS] >= 60 || s[Stat.SELF_ESTEEM] < 35 -> "속상함"
            s[Stat.STRESS] < 30 && s[Stat.SELF_ESTEEM] >= 50 -> "기분 좋음"
            else -> "기분 보통"
        },
        when {
            s[Stat.ATTACHMENT] >= 60 -> "애착 안정"
            s[Stat.ATTACHMENT] < 40 -> "애착 불안"
            else -> "애착 보통"
        },
        when {
            s[Stat.REGULATION] >= 60 -> "마음 차분"
            s[Stat.REGULATION] < 40 -> "쉽게 속상함"
            else -> "마음 보통"
        },
    )

/** 응답으로 바뀐 보이는 지표 중 큰 것 2개 (대화 화면의 변화 팝업) */
fun topChanges(
    before: ChildStats,
    after: ChildStats,
): List<Change> =
    visibleStats
        .map { (k, name) -> Change(name, (after[k] - before[k]).roundToInt()) }
        .filter { it.delta != 0 }
        .sortedByDescending { abs(it.delta) }
        .take(2)

@RestController
class Api(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val children: ChildService,
    private val conversation: Conversation,
    private val clock: Clock,
    private val faces: Faces,
    private val personalities: com.miriparent.child.Personalities,
    private val neighborhood: NeighborhoodController,
) {
    private fun familyOf(userId: Long): Long? =
        jdbc
            .sql("select family_id from family_member where user_id = ? order by family_id limit 1")
            .param(userId)
            .query(Long::class.java)
            .optional()
            .orElse(null)

    private fun requireFamily(userId: Long): Long = familyOf(userId) ?: throw ResponseStatusException(HttpStatus.CONFLICT, "가족이 먼저 필요하다")

    private fun requireChild(
        userId: Long,
        childId: Long,
    ) = repo.find(childId)?.takeIf { repo.isMember(it.familyId, userId) }
        ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)

    /** 입고 있는 옷 (백화점에서 산 옷, 없으면 null) */
    private fun outfit(childId: Long): String? =
        jdbc
            .sql("select coalesce(outfit, '') from child where id = ?")
            .param(childId)
            .query(String::class.java)
            .list()
            .firstOrNull()
            ?.ifEmpty { null }

    /**
     * 다음 판의 아이에게: 지난 판의 우리 아이가 자기 기억 카드로 조언한다. 날마다 다른 카드
     */
    private fun elder(
        c: com.miriparent.child.ChildRow,
        today: java.time.LocalDate,
    ): String? {
        val parent =
            jdbc
                .sql(
                    "select p.id, p.name from lineage l join child p on p.id in (l.parent_a, l.parent_b) where l.child_id = ? and p.family_id = ?",
                ).param(c.id)
                .param(c.familyId)
                .query { rs, _ -> rs.getLong(1) to rs.getString(2) }
                .list()
                .firstOrNull() ?: return null
        val cards =
            jdbc
                .sql("select content from memory where child_id = ? and kind = 'card' order by id")
                .param(parent.first)
                .query(String::class.java)
                .list()
        if (cards.isEmpty()) return "${parent.second}: 엄마 아빠가 나 키운 것처럼만 해 주면 돼."
        val card = cards[Math.floorMod(today.toEpochDay(), cards.size.toLong()).toInt()]
        return "${parent.second}: 나 어릴 때 이런 일이 있었잖아. \"$card\" 그때처럼 이 아이도 봐 줘."
    }

    @GetMapping("/me")
    fun me(
        @AuthenticationPrincipal jwt: Jwt,
    ): MeView {
        val uid = jwt.userId
        val hasTraits =
            jdbc
                .sql("select exists(select 1 from trait_profile where user_id = ?)")
                .param(uid)
                .query(Boolean::class.java)
                .single()
        val fid = familyOf(uid)
        val childId =
            fid?.let {
                jdbc
                    .sql("select id from child where family_id = ? order by id desc limit 1")
                    .param(it)
                    .query(Long::class.java)
                    .optional()
                    .orElse(null)
            }

        data class Member(
            val userId: Long,
            val role: String,
        )
        val members =
            fid?.let {
                jdbc
                    .sql("select user_id, role from family_member where family_id = ?")
                    .param(it)
                    .query { rs, _ -> Member(rs.getLong(1), rs.getString(2)) }
                    .list()
            } ?: emptyList()
        val invite =
            fid?.let {
                jdbc
                    .sql("select invite_code from family where id = ?")
                    .param(it)
                    .query(String::class.java)
                    .optional()
                    .orElse(null)
            }
        return MeView(
            uid,
            hasTraits,
            fid,
            childId,
            role = members.firstOrNull { it.userId == uid }?.role,
            partnerRole = members.firstOrNull { it.userId != uid }?.role,
            inviteCode = invite,
            hasFace =
                jdbc
                    .sql("select face_at is not null from users where id = ?")
                    .param(uid)
                    .query(Boolean::class.java)
                    .single(),
        )
    }

    /** 설문 답을 받아 축 점수만 저장한다. 문항별 답은 여기서 버린다 */
    @PostMapping("/me/survey")
    fun survey(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: SurveyRequest,
    ): Map<String, Int> {
        if (body.efficacy != null && !EfficacyController.valid(body.efficacy)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "마음 점검은 1~5 답 4개")
        }
        val s = Survey.score(body.answers)
        val (pw, ps) = body.parenting?.let { ParentingSurvey.score(it) } ?: (null to null)
        jdbc
            .sql(
                """
                insert into trait_profile (user_id, extraversion, sensitivity, openness, conscientiousness, agreeableness, parenting_w, parenting_s)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (user_id) do update set extraversion = excluded.extraversion, sensitivity = excluded.sensitivity,
                  openness = excluded.openness, conscientiousness = excluded.conscientiousness, agreeableness = excluded.agreeableness,
                  parenting_w = coalesce(excluded.parenting_w, trait_profile.parenting_w),
                  parenting_s = coalesce(excluded.parenting_s, trait_profile.parenting_s)
                """,
            ).param(jwt.userId)
            .param(s.getValue(Survey.Factor.EXTRAVERSION))
            .param(s.getValue(Survey.Factor.NEUROTICISM))
            .param(s.getValue(Survey.Factor.OPENNESS))
            .param(s.getValue(Survey.Factor.CONSCIENTIOUSNESS))
            .param(s.getValue(Survey.Factor.AGREEABLENESS))
            .param(pw)
            .param(ps)
            .update()
        body.efficacy?.let { EfficacyController.save(jdbc, jwt.userId, "pre", it) }
        return s.mapKeys { it.key.name }
    }

    /** 양육관 설문 문항 (점수는 보내지 않는다) */
    @GetMapping("/survey/parenting")
    fun parentingItems(): List<Map<String, Any>> =
        ParentingSurvey.items.map { item -> mapOf("situation" to item.situation, "options" to item.options.map { it.label }) }

    /** 가족을 만든다 (혼자 시작하기, 또는 초대 코드를 만들기 전). 커플 연결은 FamilyController */
    @PostMapping("/families")
    fun createFamily(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody(required = false) body: CreateFamilyRequest?,
    ): Map<String, Long> {
        val role = Roles.check(body?.role ?: "mom")
        familyOf(jwt.userId)?.let { return mapOf("familyId" to it) }
        val fid =
            jdbc
                .sql(
                    """
                    with f as (insert into family (mode) values ('solo') returning id)
                    insert into family_member (family_id, user_id, role) select id, ?, ? from f returning family_id
                    """,
                ).param(jwt.userId)
                .param(role)
                .query(Long::class.java)
                .single()
        return mapOf("familyId" to fid)
    }

    /** 탄생 화면: 이 시드로 태어날 아이의 기질을 미리 보여 준다. 같은 시드로 만들면 같은 아이다 */
    @GetMapping("/families/me/birth-preview")
    fun birthPreview(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestParam seed: Long,
    ): Map<String, Any?> {
        val parents = repo.parentTraits(requireFamily(jwt.userId))
        if (parents.isEmpty()) throw ResponseStatusException(HttpStatus.CONFLICT, "성향 설문이 먼저 필요하다")
        val born = inherit(parents[0], parents.getOrNull(1), seed)
        val fid = requireFamily(jwt.userId)
        return mapOf(
            "temperament" to born.temperament,
            "source" to born.source,
            "parents" to parents,
            "face" to (if (faces.has(fid)) FaceArt.dataUri(FaceArt.childFace(seed, 0)) else null),
        )
    }

    @PostMapping("/children")
    fun createChild(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: CreateChildRequest,
    ): Map<String, Long> {
        val name = body.name.trim()
        if (name.isEmpty() || name.length > 6) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "이름은 1~6자")
        val fid = requireFamily(jwt.userId)
        val has =
            jdbc
                .sql("select exists(select 1 from child where family_id = ?)")
                .param(fid)
                .query(Boolean::class.java)
                .single()
        if (has) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 아이가 있다") // MVP: 가족당 아이 한 명
        val id = children.create(fid, name, body.seed)
        children.morning(id) // 태어난 날에도 첫 이벤트가 있게
        return mapOf("childId" to id)
    }

    @GetMapping("/children/{id}")
    fun child(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
    ): ChildView {
        requireChild(jwt.userId, id)
        val today = LocalDate.now(clock)
        children.dailyTick(id, today) // 새벽 작업 전에 열어도 오늘 상태가 있게
        val c = repo.find(id)!! // 휴가로 태어난 날이 미뤄졌을 수 있어 갱신 뒤에 읽는다
        val (stats, care) = repo.state(id, today) ?: (repo.latestState(id)!!.second to false)
        val daysOld = ChronoUnit.DAYS.between(c.bornOn, today).toInt()
        val age = AgeClock.ageAt(daysOld)
        val ev =
            jdbc
                .sql("select id, event_id, status from child_event where child_id = ? and date = ?")
                .param(id)
                .param(today)
                .query { rs, _ -> Triple(rs.getLong(1), rs.getString(2), rs.getString(3)) }
                .optional()
                .orElse(null)
        val def = ev?.let { e -> Catalog.events.first { it.id == e.second } }
        // 커플: 한 명만 답한 이벤트(partial)에서 누가 답했는지
        val firstBy = ev?.takeIf { it.third == "partial" }?.let { children.pending(it.first) }
        val roleOf = { userId: Long ->
            jdbc
                .sql("select role from family_member where user_id = ?")
                .param(userId)
                .query(String::class.java)
                .optional()
                .orElse(null) // 계정을 지운 사람의 답이면 역할이 없다
        }
        val partnerRole =
            jdbc
                .sql("select role from family_member where family_id = ? and user_id <> ?")
                .param(c.familyId)
                .param(jwt.userId)
                .query(String::class.java)
                .optional()
                .orElse(null)
        val path = personalities.of(c)
        return ChildView(
            id = c.id,
            name = c.name,
            ageYears = age.years,
            stage = age.stage.name,
            daysOld = daysOld,
            temperament =
                c.temperament.current.let { t ->
                    com.miriparent.engine.Axis.entries
                        .associate { it.name to t.get(it) }
                },
            source =
                c.temperament.source
                    .mapKeys { it.key.name }
                    .mapValues { it.value.name },
            mood = moodWords(stats),
            place = def?.condition?.places?.firstOrNull() ?: "home",
            places = repo.places(id).mapValues { it.value.name },
            today =
                if (ev != null && def != null) {
                    TodayEvent(
                        ev.first,
                        ev.second,
                        ev.third == "answered" || firstBy?.userId == jwt.userId,
                        def.childLine,
                        def.choices.map { mapOf("id" to it.id, "label" to it.label) },
                        waitingFor = if (firstBy?.userId == jwt.userId) Roles.label(partnerRole) else null,
                        partnerAnswered = firstBy?.takeIf { it.userId != jwt.userId }?.let { Roles.label(roleOf(it.userId)) },
                    )
                } else {
                    null
                },
            grandparentCare = care,
            status = c.status,
            pausedUntil = c.pausedUntil?.takeIf { !it.isBefore(today) },
            deleteOn = c.stoppedOn?.plusDays(SettingsController.DELETE_AFTER_DAYS),
            daysAway =
                ChronoUnit.DAYS
                    .between(c.lastResponseOn, today)
                    .toInt()
                    .coerceAtLeast(0),
            // 기획서 '저녁 하루 요약 카드': 지표 변화의 방향만 (숫자는 주간 결산에서)
            todayDiff =
                repo.state(id, today.minusDays(1))?.first?.let { y ->
                    topChanges(y, stats).map { mapOf("stat" to it.stat, "up" to (it.delta > 0)) }
                } ?: emptyList(),
            face = faces.of(c, age.years),
            personality = path?.sign,
            path = path?.name,
            placeNames = neighborhood.of(c.familyId).names,
            elder = elder(c, today),
            look = FaceArt.colors(c.seed) + (Economy.cloth(outfit(id))?.let { mapOf("shirt" to it.shirt) } ?: emptyMap()),
        )
    }

    /** 오늘 이벤트에 답한다 (선택지 또는 직접 말하기). 아이의 대답과 보이는 지표 변화를 돌려준다 */
    @PostMapping("/child-events/{id}/answer")
    fun answer(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody body: AnswerRequest,
    ): TalkResult {
        val childId =
            jdbc
                .sql("select child_id from child_event where id = ?")
                .param(id)
                .query(Long::class.java)
                .optional()
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND) }
        requireChild(jwt.userId, childId)
        return conversation.answerEvent(jwt.userId, id, body.choiceId, body.text)
    }

    /** 자유 대화 (하루 10턴) */
    @PostMapping("/children/{id}/talk")
    fun talk(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody body: TalkRequest,
    ): TalkResult = conversation.talk(jwt.userId, id, body.text)

    /** 오늘 대화 기록 (안전 안내로 바뀐 말은 빼고) */
    @GetMapping("/children/{id}/messages")
    fun messages(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
    ): List<Map<String, Any>> {
        requireChild(jwt.userId, id)
        return jdbc
            .sql(
                "select role, text, created_at from chat_message where child_id = ? and created_at >= ?::date and safety = 'ok' order by id",
            ).param(id)
            .param(LocalDate.now(clock))
            .query { rs, _ ->
                mapOf(
                    "role" to rs.getString(1),
                    "text" to rs.getString(2),
                    "at" to rs.getObject(3, java.time.OffsetDateTime::class.java).toString(),
                )
            }.list()
    }

    @PostMapping("/devices")
    fun device(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: DeviceRequest,
    ) {
        if (!body.token.startsWith("ExponentPushToken[") && !body.token.startsWith("ExpoPushToken[")) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Expo 푸시 토큰이 아니다")
        }
        jdbc
            .sql("insert into device (token, user_id) values (?, ?) on conflict (token) do update set user_id = excluded.user_id")
            .param(body.token)
            .param(jwt.userId)
            .update()
    }
}

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(IllegalArgumentException::class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    fun bad(e: IllegalArgumentException) = mapOf("error" to e.message)
}
