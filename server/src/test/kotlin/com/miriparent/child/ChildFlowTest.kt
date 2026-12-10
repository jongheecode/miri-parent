package com.miriparent.child

import com.miriparent.IntegrationTest
import com.miriparent.auth.AuthService
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Catalog
import com.miriparent.engine.PlaceStatus
import com.miriparent.engine.Stat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post
import org.springframework.web.server.ResponseStatusException
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class ChildFlowTest(
    @Autowired val children: ChildService,
    @Autowired val repo: ChildRepository,
    @Autowired val auth: AuthService,
    @Autowired val jdbc: JdbcClient,
    @Autowired val mvc: MockMvc,
) : IntegrationTest() {
    private fun parent(
        name: String,
        traits: List<Int>,
    ): Long {
        val id = auth.login("dev", "$name-${System.nanoTime()}").userId
        jdbc
            .sql("insert into trait_profile values (?, ?, ?, ?, ?, ?, 0, 0)")
            .params(listOf(id) + traits)
            .update()
        return id
    }

    private fun family(vararg users: Long): Long {
        val fid =
            jdbc
                .sql("insert into family (mode) values (?) returning id")
                .param(if (users.size > 1) "couple" else "solo")
                .query(Long::class.java)
                .single()
        users.forEach { jdbc.sql("insert into family_member values (?, ?, 'mom')").params(fid, it).update() }
        return fid
    }

    @Test
    fun `탄생 - 아침 이벤트 - 답하기 - 다음 날 갱신`() {
        val mom = parent("mom", listOf(80, 30, 85, 45, 55))
        val dad = parent("dad", listOf(40, 70, 55, 50, 85))
        val childId = children.create(family(mom, dad), "하린", seed = 2026)
        val child = repo.find(childId)!!
        val today = child.bornOn

        // 기질은 물려받고, 0살 장소(집·놀이터)가 열린다
        assertEquals(child.temperament.born, child.temperament.current)
        assertEquals(PlaceStatus.OPEN, repo.places(childId)["home"])
        assertEquals(PlaceStatus.LOCKED, repo.places(childId)["academy"])

        // 아침 이벤트: 태어난 날은 첫 이정표(첫 웃음), 같은 날 두 번 돌려도 하나만
        val sent = assertNotNull(children.morning(childId, today))
        assertEquals("first_smile", sent.eventId)
        assertEquals(null, children.morning(childId, today))

        // 따뜻하게 답하면 애착이 오른다 (영아기 1.5배)
        val before = repo.state(childId, today)!!.first
        val after = children.answer(dad, sent.childEventId, "smile_back")
        assertEquals(before[Stat.ATTACHMENT] + (3.0 + 2.0) * 1.5, after[Stat.ATTACHMENT]) // (W 효과 + 이벤트 고유 효과) × 영아기 1.5
        assertFailsWith<ResponseStatusException> { children.answer(mom, sent.childEventId, "smile_back") } // 이미 답함

        // 이틀 뒤 갱신하면 빠진 하루도 채운다: 스트레스 2일치 회복
        val later = today.plusDays(2)
        children.dailyTick(childId, later)
        assertEquals((after[Stat.STRESS] - 4).coerceAtLeast(0.0), repo.state(childId, later)!!.first[Stat.STRESS])
    }

    @Test
    fun `가족이 아니면 답할 수 없고, 없는 선택지는 거절한다`() {
        val mom = parent("solo", listOf(50, 50, 50, 50, 50))
        val stranger = parent("stranger", listOf(50, 50, 50, 50, 50))
        val childId = children.create(family(mom), "서아", seed = 7)
        val sent = children.morning(childId, repo.find(childId)!!.bornOn)!!
        assertFailsWith<ResponseStatusException> { children.answer(stranger, sent.childEventId, "hold") }
        assertFailsWith<ResponseStatusException> { children.answer(mom, sent.childEventId, "nope") }
    }

    @Test
    fun `성향 설문 없이는 아이를 만들 수 없다`() {
        val fid = family()
        assertFailsWith<ResponseStatusException> { children.create(fid, "도윤") }
    }

    @Test
    fun `5살이 되면 학원이 열릴 수 있는 상태가 되고, 18살에도 계속 자라고 30살이 지나면 끝난다`() {
        val mom = parent("p", listOf(50, 50, 50, 50, 50))
        val childId = children.create(family(mom), "이안", seed = 3)
        val born = repo.find(childId)!!.bornOn
        children.dailyTick(childId, born.plusDays(84 + 4 * 28L)) // 2살(84일) + 3년(28일씩) = 5살
        assertEquals(PlaceStatus.AVAILABLE, repo.places(childId)["academy"])
        children.dailyTick(childId, born.plusDays(490))
        assertEquals("growing", repo.find(childId)!!.status) // 18살은 1부 완결
        children.dailyTick(childId, born.plusDays(AgeClock.firstDayOfAge(30).toLong()))
        assertEquals(
            "ended",
            jdbc
                .sql("select status from child where id = ?")
                .param(childId)
                .query(String::class.java)
                .single(),
        )
    }

    @Test
    fun `규칙 데이터가 DB 이벤트·장소 표에 들어간다`() {
        val events = jdbc.sql("select count(*) from event").query(Int::class.java).single()
        val places = jdbc.sql("select count(*) from place").query(Int::class.java).single()
        assertEquals(Catalog.events.size, events)
        assertEquals(Catalog.places.size, places)
    }

    @Test
    fun `배속 모드 API - 0~6세를 한 번에 돌려 주 단위로 돌려준다`() {
        val token = auth.login("dev", "dev-sim").accessToken
        val body =
            mvc
                .post("/dev/simulate") {
                    header("Authorization", "Bearer $token")
                    contentType = MediaType.APPLICATION_JSON
                    content =
                        """{"parent1":{"activity":70,"sensitivity":60,"curiosity":75,"persistence":45,"kindness":55},"seed":5,"policy":"WARMEST"}"""
                }.andExpect { status { isOk() } }
                .andReturn()
                .response.contentAsString
        assertTrue(body.contains("\"weeks\""))
        assertTrue(body.contains("first_word"))
    }
}
