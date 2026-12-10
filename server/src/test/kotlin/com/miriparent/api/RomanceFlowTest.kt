package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Romance
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.LocalDate
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** 완료 기준: 단짝 친구 가족의 성인 아이들이 연애 → 청혼 → 두 집 허락 → 결혼 → 출산, 두 집이 각자 손주를 키운다. 미성년은 연애가 없다 */
class RomanceFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val jdbc: JdbcClient,
    @Autowired val repo: ChildRepository,
    @Autowired val romance: RomanceController,
    @Autowired val clock: Clock,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun token(n: String) =
        mvc
            .post("/auth/dev") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"token":"$n-${System.nanoTime()}"}"""
            }.body()["accessToken"]
            .asString()

    private fun post(
        t: String,
        url: String,
        body: String = "{}",
    ) = mvc.post(url) {
        header("Authorization", "Bearer $t")
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    private fun get(
        t: String,
        url: String,
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }

    /** 한 가족과 [age]살 아이 */
    private fun family(
        name: String,
        seed: Int,
        age: Int,
    ): Pair<String, Long> {
        val t = token(name)
        post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")
        post(t, "/families", """{"role":"mom"}""")
        val id = post(t, "/children", """{"name":"$name","seed":$seed}""").body()["childId"].asLong()
        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(age)).param(id).update()
        return t to id
    }

    private fun friends(
        a: String,
        b: String,
        bond: Int,
    ) {
        val code = post(a, "/friends/invite").body()["code"].asString()
        post(b, "/friends/join", """{"code":"$code"}""").andExpect { status { isOk() } }
        jdbc.sql("update friendship set bond = ? where family_a in (select family_id from family_member) ").param(bond).update()
    }

    private fun today() = LocalDate.now(clock)

    @Test
    fun `단짝 성인 아이들이 연애하고, 두 집이 허락하면 결혼하고, 출산하면 두 집이 각자 손주를 키운다`() {
        val (a, ca) = family("하린", 5, 24)
        val (b, cb) = family("도윤", 9, 24)
        friends(a, b, 80)
        romance.advance(today())
        val dating = get(a, "/romance").body()
        assertEquals("DATING", dating["stage"].asString())
        assertEquals("도윤", dating["partner"].asString())
        assertEquals("하린", get(b, "/romance").body()["partner"].asString())

        romance.advance(today().plusDays(Romance.PROPOSE_AFTER_DAYS.toLong()))
        val proposed = get(a, "/romance").body()
        assertEquals("PROPOSED", proposed["stage"].asString())
        val id = proposed["id"].asLong()
        assertTrue("상견례" in proposed["meeting"].asString())
        assertTrue("비슷하게" in proposed["meeting"].asString()) // 둘 다 아직 답한 적이 없어 같은 성향
        post(a, "/romance/$id/consent", """{"yes":true}""").andExpect { status { isOk() } }
        post(a, "/romance/$id/consent", """{"yes":false}""").andExpect { status { isConflict() } } // 이미 정했다
        assertEquals("PROPOSED", get(b, "/romance").body()["stage"].asString()) // 한 집만 허락
        val married = post(b, "/romance/$id/consent", """{"yes":true}""").body()
        assertEquals("MARRIED", married["stage"].asString())
        val wedding = married["wedding"]
        assertEquals("도윤과 하린이 오늘 가족이 됐어요.", wedding["toast"].asString()) // 기억 카드가 없으면 기본 축사
        assertTrue(wedding["photo"].isNull) // 얼굴 사진 동의가 없으면 결혼식 사진도 없다

        romance.advance(today().plusDays(Romance.BIRTH_AFTER_DAYS.toLong()))
        assertEquals("ended", repo.find(ca)!!.status)
        assertEquals("ended", repo.find(cb)!!.status)
        val babyA = get(a, "/me").body()["childId"].asLong()
        val babyB = get(b, "/me").body()["childId"].asLong()
        assertNotEquals(ca, babyA)
        assertNotEquals(babyA, babyB) // 두 집이 각자 키운다
        val ga = repo.find(babyA)!!
        val gb = repo.find(babyB)!!
        assertEquals(ga.name, gb.name)
        assertEquals(ga.temperament.born, gb.temperament.born) // 같은 손주
        assertEquals(2, jdbc.sql("select generation from lineage where child_id = ?").param(babyA).query(Int::class.java).single())
        assertTrue(get(a, "/romance").andReturn().response.contentAsString.isBlank()) // 새 판에는 아직 연애가 없다
        assertEquals("하린: 엄마 아빠가 나 키운 것처럼만 해 주면 돼.", get(a, "/children/$babyA").body()["elder"].asString()) // 지난 판 아이의 한마디
        val chronicle = get(a, "/children/$babyA/timeline").body()["chronicle"]
        assertEquals(listOf("하린", ga.name), (0 until chronicle.size()).map { chronicle[it]["name"].asString() }) // 1대 하린 → 2대 손주
        assertEquals(listOf("하린", "도윤"), (0 until 2).map { chronicle[1]["parents"][it].asString() })
        val closing = get(a, "/children/$ca/ending").body()["closing"].asString() // 지난 판 회고에 끝 한 줄
        assertTrue("손주 ${ga.name}" in closing, closing)

        // 손주를 18살에 다시 키우면: 같은 두 AI 부모의 기질로, 연대기도 이어진다. 비교 대상은 엄마(하린)가 아니라 앞의 손주
        jdbc.sql("update child set born_on = born_on - ? where id = ?").param(AgeClock.firstDayOfAge(18)).param(babyA).update()
        assertTrue(get(a, "/children/$babyA/ending").body()["previous"].isNull)
        val again = post(a, "/children/$babyA/replay").body()["childId"].asLong()
        assertEquals(ga.temperament.born, repo.find(again)!!.temperament.born)
        assertEquals(2, jdbc.sql("select generation from lineage where child_id = ?").param(again).query(Int::class.java).single())
    }

    @Test
    fun `한 집이라도 반대하면 없던 일이 되고, 미성년이거나 단짝이 아니면 연애가 시작되지 않는다`() {
        val (a, _) = family("서연", 3, 24)
        val (b, _) = family("민준", 4, 24)
        friends(a, b, 80)
        romance.advance(today())
        romance.advance(today().plusDays(Romance.PROPOSE_AFTER_DAYS.toLong()))
        val id = get(a, "/romance").body()["id"].asLong()
        post(b, "/romance/$id/consent", """{"yes":false}""")
        assertTrue(get(a, "/romance").andReturn().response.contentAsString.isBlank())

        val (c, _) = family("지우", 6, 17)
        val (d, _) = family("하준", 7, 24)
        friends(c, d, 90)
        romance.advance(today())
        assertTrue(get(c, "/romance").andReturn().response.contentAsString.isBlank()) // 17살은 연애가 없다
        assertTrue(get(d, "/romance").andReturn().response.contentAsString.isBlank())
    }

    @Test
    fun `한쪽 아이가 더 자라지 않게 되면(다시 키우기) 연애도 멈춘다`() {
        val (a, ca) = family("나린", 11, 24)
        val (b, _) = family("시온", 12, 24)
        friends(a, b, 80)
        romance.advance(today())
        assertEquals("DATING", get(a, "/romance").body()["stage"].asString())
        jdbc.sql("update child set status = 'ended' where id = ?").param(ca).update()
        romance.advance(today().plusDays(1))
        assertTrue(get(b, "/romance").andReturn().response.contentAsString.isBlank())
    }
}
