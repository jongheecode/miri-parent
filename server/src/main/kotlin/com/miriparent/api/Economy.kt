package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Economy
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
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit

data class MissionView(
    val id: String,
    val title: String,
    val reward: Int,
    val done: Boolean,
    val mine: String?, // 내가 쓴 답·한마디 (사진은 올렸으면 "photo", 확인했으면 "ok")
    val partner: String?, // 짝꿍 답: 둘 다 쓴 뒤에만 보인다
    val partnerDone: Boolean,
)

data class MissionsView(
    val kong: Int,
    val couple: Boolean, // 짝꿍이 연결됐는지 (혼자면 혼자 해도 미션이 끝난다)
    val question: String,
    val photo: String?, // 오늘 같이 찍은 사진 (가족에게만)
    val photoMine: Boolean, // 내가 올린 사진인지 (지울 수 있다)
    val missions: List<MissionView>,
)

data class TextRequest(
    val text: String,
)

data class PhotoRequest(
    val image: String,
)

data class ShopItemView(
    val id: String,
    val name: String,
    val price: Int,
)

data class ShopView(
    val kong: Int,
    val open: Boolean, // 3살부터 같이 간다
    val left: Int, // 오늘 더 사 줄 수 있는 횟수
    val wanted: ShopItemView,
    val line: String,
    val items: List<ShopItemView>,
    val budget: Int,
    val kind: Economy.Shop = Economy.Shop.STORE,
    val title: String = kind.title,
    val minAge: Int = kind.minAge,
    val soothed: Boolean = false, // '보상으로 달래기': 조를 때마다 바로 사 줘서 더 크게 조른다
)

data class ShopRequest(
    val reply: Economy.Reply,
    val itemId: String? = null, // SUGGEST일 때 권한 물건
    val kind: Economy.Shop = Economy.Shop.STORE,
)

data class ShopResult(
    val kong: Int,
    val bought: ShopItemView?,
    val line: String,
)

data class ClothView(
    val id: String,
    val name: String,
    val price: Int,
    val shirt: String,
    val owned: Boolean,
)

data class ClosetView(
    val kong: Int,
    val wearing: String?, // 입고 있는 옷 id (없으면 원래 옷)
    val items: List<ClothView>,
    val teen: Boolean, // 13살부터 "내가 고를래"
    val baseShirt: String, // 원래 옷 색 (갈아입힌 옷을 벗길 때)
)

data class ClosetRequest(
    val itemId: String? = null, // wear에서 null이면 원래 옷으로
)

data class ClosetResult(
    val closet: ClosetView,
    val line: String?,
)

private fun Economy.Item.view() = ShopItemView(id, name, price)

/**
 * 앱 캐시(콩)와 동네 편의점 (PRD-v2 8-1 1단계). 미션은 커플이 함께 하는 일(오늘의 질문, 같이 찍은 사진, 한마디).
 * 콩은 가족 지갑 하나에 모이고, 변동은 원장(ledger)에 남는다. 미션 보상은 원장의 유일 인덱스로 하루 한 번만.
 * ponytail: 결산의 '조를 때 대부분 사 줬어요'와 '보상으로 달래기' 패턴은 purchase 표를 읽어 2단계에서 붙인다
 */
@RestController
class EconomyController(
    private val jdbc: JdbcClient,
    private val repo: ChildRepository,
    private val clock: Clock,
) {
    companion object {
        const val MAX_TEXT = 300
        const val PHOTO_BYTES = 3 * 1024 * 1024
        const val PHOTO_SIDE = 6000
    }

    private fun today() = LocalDate.now(clock)

    private fun familyOf(userId: Long): Long =
        jdbc
            .sql("select family_id from family_member where user_id = ?")
            .param(userId)
            .query(Long::class.java)
            .optional()
            .orElseThrow { ResponseStatusException(HttpStatus.CONFLICT, "가족이 먼저 필요하다") }

    private fun members(familyId: Long): List<Long> =
        jdbc
            .sql("select user_id from family_member where family_id = ?")
            .param(familyId)
            .query { rs, _ -> rs.getLong(1) }
            .list()

    private fun kong(familyId: Long): Int =
        jdbc
            .sql("select kong from wallet where family_id = ?")
            .param(familyId)
            .query(Int::class.java)
            .optional()
            .orElse(0)

    private fun entries(
        familyId: Long,
        missionId: String,
    ): Map<Long, String> =
        jdbc
            .sql("select user_id, body from mission_entry where family_id = ? and mission_id = ? and day = ?")
            .param(familyId)
            .param(missionId)
            .param(today())
            .query { rs, _ -> rs.getLong("user_id") to rs.getString("body") }
            .list()
            .toMap()

    private fun photoOwner(familyId: Long): Long? =
        jdbc
            .sql("select user_id from couple_photo where family_id = ? and day = ?")
            .param(familyId)
            .param(today())
            .query(Long::class.java)
            .optional()
            .orElse(null)

    /** 미션이 끝났는지: 가족 모두 썼거나, 사진은 한 사람이 올리고 나머지가 확인했을 때 */
    private fun done(
        familyId: Long,
        missionId: String,
        members: List<Long>,
    ): Boolean {
        if (missionId == "answer") {
            // 오늘 아이가 건넨 말에 가족 누구라도 답했다 (커플은 한 사람만 답해도)
            return jdbc
                .sql(
                    "select exists(select 1 from child_event e join child c on c.id = e.child_id where c.family_id = ? and e.date = ? and e.status in ('partial', 'answered'))",
                ).param(familyId)
                .param(today())
                .query(Boolean::class.java)
                .single()
        }
        val e = entries(familyId, missionId)
        if (missionId != "selfie") return members.all { it in e }
        val owner = photoOwner(familyId) ?: return false
        return members.all { it == owner || it in e }
    }

    /** 끝났으면 보상을 준다. 같은 날 같은 미션은 원장 유일 인덱스로 한 번만 */
    private fun reward(
        familyId: Long,
        userId: Long,
        missionId: String,
    ) {
        val def = Economy.mission(missionId) ?: return
        if (!done(familyId, missionId, members(familyId))) return
        val inserted =
            jdbc
                .sql(
                    "insert into ledger (family_id, user_id, delta, reason, ref) values (?, ?, ?, 'mission', ?) on conflict do nothing",
                ).param(familyId)
                .param(userId)
                .param(def.reward)
                .param("$missionId:${today()}")
                .update()
        if (inserted == 1) {
            jdbc
                .sql("insert into wallet (family_id, kong) values (?, ?) on conflict (family_id) do update set kong = wallet.kong + excluded.kong")
                .param(familyId)
                .param(def.reward)
                .update()
        }
    }

    /** 아이 말에 답하면 그 자리에서 '아이 말에 답하기' 미션 콩을 준다 (원장 유일 키로 하루 한 번) */
    @Transactional
    fun rewardAnswer(
        familyId: Long,
        userId: Long,
    ) = reward(familyId, userId, "answer")

    @GetMapping("/missions")
    @Transactional
    fun missions(
        @AuthenticationPrincipal jwt: Jwt,
    ): MissionsView {
        val me = jwt.userId
        val family = familyOf(me)
        val members = members(family)
        reward(family, me, "answer") // 대화 화면에서 답했으면 여기서 콩을 받는다 (원장 유일 키로 한 번만)
        val owner = photoOwner(family)
        val photo =
            owner?.let {
                jdbc
                    .sql("select image from couple_photo where family_id = ? and day = ?")
                    .param(family)
                    .param(today())
                    .query(String::class.java)
                    .single()
            }
        return MissionsView(
            kong = kong(family),
            couple = members.size > 1,
            question = Economy.question(family, today()),
            photo = photo,
            photoMine = owner == me,
            missions =
                Economy.missions.map { m ->
                    val e = entries(family, m.id)
                    val done = done(family, m.id, members)
                    val partnerEntry = e.entries.firstOrNull { it.key != me }?.value
                    MissionView(
                        id = m.id,
                        title = m.title,
                        reward = m.reward,
                        done = done,
                        mine = if (m.id == "selfie" && owner == me) "photo" else e[me],
                        partner = if (done && m.id != "selfie") partnerEntry else null,
                        partnerDone = if (m.id == "selfie") owner != null && owner != me else partnerEntry != null,
                    )
                },
        )
    }

    /** 커플이 동시에 써도 보상이 한 번은 들어가게 가족 단위로 줄을 세운다 */
    private fun lock(familyId: Long) {
        jdbc.sql("select id from family where id = ? for update").param(familyId).query(Long::class.java).list()
    }

    private fun write(
        jwt: Jwt,
        missionId: String,
        text: String,
    ): MissionsView {
        val body = text.trim()
        if (body.isEmpty() || body.length > MAX_TEXT) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "1~${MAX_TEXT}자")
        val family = familyOf(jwt.userId)
        lock(family)
        // 둘 다 쓰기 전에는 고칠 수 있다. 끝난 뒤에는 그대로 둔다
        if (done(family, missionId, members(family))) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 끝난 미션")
        jdbc
            .sql(
                """
                insert into mission_entry (family_id, mission_id, day, user_id, body) values (?, ?, ?, ?, ?)
                on conflict (family_id, mission_id, day, user_id) do update set body = excluded.body
                """,
            ).param(family)
            .param(missionId)
            .param(today())
            .param(jwt.userId)
            .param(body)
            .update()
        reward(family, jwt.userId, missionId)
        return missions(jwt)
    }

    @PostMapping("/missions/question")
    @Transactional
    fun answerQuestion(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody req: TextRequest,
    ) = write(jwt, "question", req.text)

    @PostMapping("/missions/note")
    @Transactional
    fun note(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody req: TextRequest,
    ) = write(jwt, "note", req.text)

    /** 같이 찍은 사진 올리기: 하루 한 장. 짝꿍이 확인하면 미션이 끝난다 (혼자면 올리면 끝) */
    @PostMapping("/missions/selfie")
    @Transactional
    fun selfie(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody req: PhotoRequest,
    ): MissionsView {
        val family = familyOf(jwt.userId)
        decodeImage(req.image, PHOTO_BYTES, PHOTO_SIDE)
        lock(family)
        val uri = if (req.image.startsWith("data:")) req.image else "data:image/jpeg;base64,${req.image}"
        val saved =
            jdbc
                .sql("insert into couple_photo (family_id, day, user_id, image) values (?, ?, ?, ?) on conflict do nothing")
                .param(family)
                .param(today())
                .param(jwt.userId)
                .param(uri)
                .update()
        if (saved == 0) throw ResponseStatusException(HttpStatus.CONFLICT, "오늘 사진은 이미 있다")
        reward(family, jwt.userId, "selfie")
        return missions(jwt)
    }

    @PostMapping("/missions/selfie/confirm")
    @Transactional
    fun confirmSelfie(
        @AuthenticationPrincipal jwt: Jwt,
    ): MissionsView {
        val family = familyOf(jwt.userId)
        lock(family)
        val owner = photoOwner(family) ?: throw ResponseStatusException(HttpStatus.CONFLICT, "아직 사진이 없다")
        if (owner == jwt.userId) throw ResponseStatusException(HttpStatus.CONFLICT, "짝꿍이 확인한다")
        jdbc
            .sql("insert into mission_entry (family_id, mission_id, day, user_id, body) values (?, 'selfie', ?, ?, 'ok') on conflict do nothing")
            .param(family)
            .param(today())
            .param(jwt.userId)
            .update()
        reward(family, jwt.userId, "selfie")
        return missions(jwt)
    }

    /** 올린 사람이 오늘 사진을 지운다. 이미 받은 콩은 그대로 */
    @DeleteMapping("/missions/selfie")
    @Transactional
    fun deleteSelfie(
        @AuthenticationPrincipal jwt: Jwt,
    ): MissionsView {
        val family = familyOf(jwt.userId)
        jdbc
            .sql("delete from couple_photo where family_id = ? and day = ? and user_id = ?")
            .param(family)
            .param(today())
            .param(jwt.userId)
            .update()
        return missions(jwt)
    }

    // 같이 장 보기: 동네 편의점, 서점, 장난감 가게

    private fun child(
        id: Long,
        userId: Long,
    ) = repo.find(id)?.takeIf { repo.isMember(it.familyId, userId) } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)

    /** [onlyBought]가 false면 사지 않은 날(안 된다고 한 것)도 센다: 하루 횟수는 장 보러 간 횟수 */
    private fun boughtSince(
        childId: Long,
        shop: Economy.Shop,
        from: LocalDate,
        onlyBought: Boolean = true,
    ): Int =
        jdbc
            .sql("select count(*) from purchase where child_id = ? and shop = ? and day >= ?" + if (onlyBought) " and item_id is not null" else "")
            .param(childId)
            .param(shop.name)
            .param(from)
            .query(Int::class.java)
            .single()

    /** 최근 7일 동안 조를 때 바로 사 준 횟수 (가게 상관없이) */
    private fun soothed(childId: Long): Boolean =
        Economy.soothed(
            jdbc
                .sql("select count(*) from purchase where child_id = ? and day >= ? and reply = 'BUY'")
                .param(childId)
                .param(today().minusDays(6))
                .query(Int::class.java)
                .single(),
        )

    @GetMapping("/children/{id}/shop")
    fun shop(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestParam(defaultValue = "STORE") kind: Economy.Shop,
    ): ShopView {
        val c = child(id, jwt.userId)
        val age = ageOf(c)
        val wanted = Economy.wants(c.seed, today(), kind)
        val soothed = soothed(c.id)
        return ShopView(
            kong = kong(c.familyId),
            open = age in kind.minAge..kind.maxAge,
            left = (kind.dailyLimit - boughtSince(c.id, kind, today(), onlyBought = false)).coerceAtLeast(0),
            wanted = wanted.view(),
            line = Economy.begLine(wanted, soothed, age),
            items = Economy.itemsOf(kind).map { it.view() },
            budget = kind.budget,
            kind = kind,
            soothed = soothed,
        )
    }

    @PostMapping("/children/{id}/shop")
    @Transactional
    fun buy(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody req: ShopRequest,
    ): ShopResult {
        val kind = req.kind
        val view = shop(jwt, id, kind)
        if (!view.open) throw ResponseStatusException(HttpStatus.FORBIDDEN, "${kind.minAge}~${kind.maxAge}살") // 409(콩 부족)와 구분
        if (view.left == 0) throw ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "오늘은 여기까지")
        val c = child(id, jwt.userId)
        val wanted = Economy.wants(c.seed, today(), kind)
        val other =
            req.itemId?.let { itemId ->
                Economy.itemsOf(kind).firstOrNull { it.id == itemId } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "없는 물건")
            }
        val out = Economy.respond(req.reply, wanted, other, c.temperament.current, view.soothed, ageOf(c))
        val item = out.bought
        if (item != null) {
            val paid =
                jdbc
                    .sql("update wallet set kong = kong - ? where family_id = ? and kong >= ?")
                    .param(item.price)
                    .param(c.familyId)
                    .param(item.price)
                    .update()
            if (paid == 0) throw ResponseStatusException(HttpStatus.CONFLICT, "콩이 모자라다")
            jdbc
                .sql("insert into ledger (family_id, user_id, delta, reason, ref) values (?, ?, ?, 'purchase', ?)")
                .param(c.familyId)
                .param(jwt.userId)
                .param(-item.price)
                .param("${kind.name.lowercase()}:${item.id}")
                .update()
        }
        jdbc
            .sql("insert into purchase (child_id, user_id, day, wanted, reply, item_id, price, shop) values (?, ?, ?, ?, ?, ?, ?, ?)")
            .param(c.id)
            .param(jwt.userId)
            .param(today())
            .param(wanted.id)
            .param(req.reply.name)
            .param(item?.id)
            .param(item?.price ?: 0)
            .param(kind.name)
            .update()
        // 작은 효과는 가장 최근 상태 기록에 더한다 (하루 상태는 일과가 만든다)
        val effect =
            Economy.effect(
                kind,
                item != null,
                boughtSince(c.id, kind, today()),
                boughtSince(c.id, kind, today().minusDays(6)),
                view.soothed,
            )
        if (effect.isNotEmpty()) {
            repo.latestState(c.id)?.let { (date, stats) ->
                val care = repo.state(c.id, date)?.second ?: false
                repo.saveState(c.id, date, stats.plus(effect), care)
            }
        }
        return ShopResult(kong(c.familyId), item?.view(), out.line)
    }

    // 백화점 옷과 옷장

    private fun ageOf(c: com.miriparent.child.ChildRow) =
        AgeClock.ageAt(ChronoUnit.DAYS.between(c.bornOn, today()).toInt().coerceAtLeast(0)).years

    private fun closetOf(c: com.miriparent.child.ChildRow): ClosetView {
        val owned =
            jdbc
                .sql("select item_id from inventory where child_id = ?")
                .param(c.id)
                .query { rs, _ -> rs.getString(1) }
                .list()
                .toSet()
        val wearing =
            jdbc
                .sql("select coalesce(outfit, '') from child where id = ?")
                .param(c.id)
                .query(String::class.java)
                .single()
                .ifEmpty { null }
        return ClosetView(
            kong = kong(c.familyId),
            wearing = wearing,
            items = Economy.clothes.map { ClothView(it.id, it.name, it.price, it.shirt, it.id in owned) },
            teen = ageOf(c) >= Economy.TEEN_AGE,
            baseShirt = FaceArt.colors(c.seed)["shirt"] as String,
        )
    }

    @GetMapping("/children/{id}/closet")
    fun closet(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
    ) = closetOf(child(id, jwt.userId))

    /** 옷을 사서 바로 입힌다. 아이가 좋아하는 옷인지에 따라 반응이 다르다 (외형만, 지표 효과 없음) */
    @PostMapping("/children/{id}/closet/buy")
    @Transactional
    fun buyCloth(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody req: ClosetRequest,
    ): ClosetResult {
        val c = child(id, jwt.userId)
        val cloth = Economy.cloth(req.itemId) ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "없는 옷")
        val added =
            jdbc
                .sql("insert into inventory (child_id, item_id) values (?, ?) on conflict do nothing")
                .param(c.id)
                .param(cloth.id)
                .update()
        if (added == 0) throw ResponseStatusException(HttpStatus.CONFLICT, "이미 있는 옷")
        val paid =
            jdbc
                .sql("update wallet set kong = kong - ? where family_id = ? and kong >= ?")
                .param(cloth.price)
                .param(c.familyId)
                .param(cloth.price)
                .update()
        if (paid == 0) throw ResponseStatusException(HttpStatus.CONFLICT, "콩이 모자라다") // 트랜잭션이라 옷장 추가도 되돌린다
        jdbc
            .sql("insert into ledger (family_id, user_id, delta, reason, ref) values (?, ?, ?, 'purchase', ?)")
            .param(c.familyId)
            .param(jwt.userId)
            .param(-cloth.price)
            .param("cloth:${cloth.id}")
            .update()
        jdbc.sql("update child set outfit = ? where id = ?").param(cloth.id).param(c.id).update()
        val line = Economy.clothLine(cloth, cloth == Economy.favorite(c.seed), ageOf(c))
        return ClosetResult(closetOf(c), line)
    }

    @PostMapping("/children/{id}/closet/wear")
    @Transactional
    fun wear(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable id: Long,
        @RequestBody req: ClosetRequest,
    ): ClosetView {
        val c = child(id, jwt.userId)
        if (req.itemId != null && req.itemId !in closetOf(c).items.filter { it.owned }.map { it.id }) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "옷장에 없는 옷")
        }
        jdbc.sql("update child set outfit = ? where id = ?").param(req.itemId).param(c.id).update()
        return closetOf(c)
    }
}
