package com.miriparent.api

import com.miriparent.IntegrationTest
import com.miriparent.child.ChildRepository
import com.miriparent.engine.AgeClock
import com.miriparent.engine.Economy
import com.miriparent.engine.Stat
import com.miriparent.image.FaceArt
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.util.Base64
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** 완료 기준: 커플 미션으로 콩을 모아 가족 지갑에 쌓고(하루 한 번), 편의점에서 아이가 조르면 대응에 따라 사 준다 */
class EconomyFlowTest(
    @Autowired val mvc: MockMvc,
    @Autowired val json: JsonMapper,
    @Autowired val jdbc: JdbcClient,
    @Autowired val repo: ChildRepository,
) : IntegrationTest() {
    private fun ResultActionsDsl.body(): JsonNode = json.readTree(andReturn().response.contentAsString)

    private fun token(name: String) =
        mvc
            .post("/auth/dev") {
                contentType = MediaType.APPLICATION_JSON
                content = """{"token":"$name-${System.nanoTime()}"}"""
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
    ) = mvc.get(url) { header("Authorization", "Bearer $t") }.body()

    private fun survey(t: String) = post(t, "/me/survey", """{"answers":${List(20) { 3 }}}""")

    private fun couple(age: Int = 5): Triple<String, String, Long> {
        val mom = token("mom")
        survey(mom)
        post(mom, "/families", """{"role":"mom"}""")
        val code = post(mom, "/families/me/invite").body()["code"].asString()
        val dad = token("dad")
        survey(dad)
        post(dad, "/families/join", """{"code":"$code","role":"dad"}""")
        val id = post(mom, "/children", """{"name":"하린","seed":5}""").body()["childId"].asLong()
        jdbc
            .sql("update child set born_on = born_on - ? where id = ?")
            .param(AgeClock.firstDayOfAge(age))
            .param(id)
            .update()
        return Triple(mom, dad, id)
    }

    private fun mission(
        v: JsonNode,
        id: String,
    ) = v["missions"].first { it["id"].asString() == id }

    @Test
    fun `오늘의 질문은 둘 다 답해야 서로의 답이 보이고 콩은 한 번만 쌓인다`() {
        val (mom, dad, _) = couple()
        val start = get(mom, "/missions")
        assertEquals(0, start["kong"].asInt())
        assertTrue(start["couple"].asBoolean())

        val afterMom = post(mom, "/missions/question", """{"text":"웃는 게 좋았어"}""").body()
        assertFalse(mission(afterMom, "question")["done"].asBoolean())
        assertEquals(0, afterMom["kong"].asInt())
        assertFalse(mission(get(dad, "/missions"), "question")["partner"].isString) // 아직 엄마 답이 안 보인다
        assertTrue(mission(get(dad, "/missions"), "question")["partnerDone"].asBoolean())

        val afterDad = post(dad, "/missions/question", """{"text":"말이 잘 통했어"}""").body()
        assertTrue(mission(afterDad, "question")["done"].asBoolean())
        assertEquals("웃는 게 좋았어", mission(afterDad, "question")["partner"].asString())
        assertEquals(30, afterDad["kong"].asInt())
        post(dad, "/missions/question", """{"text":"다시"}""").andExpect { status { isConflict() } }
        post(mom, "/missions/note", """{"text":" "}""").andExpect { status { isBadRequest() } }
        assertEquals(30, get(mom, "/missions")["kong"].asInt())
    }

    @Test
    fun `사진은 한 사람이 올리고 짝꿍이 확인하면 끝난다 - 가족에게만 보이고 올린 사람이 지운다`() {
        val (mom, dad, _) = couple()
        val photo = Base64.getEncoder().encodeToString(FaceArt.childFace(1, 30))
        post(mom, "/missions/selfie", """{"image":"${Base64.getEncoder().encodeToString("no".toByteArray())}"}""")
            .andExpect { status { isBadRequest() } }
        post(mom, "/missions/selfie", """{"image":"data:image/png;base64,$photo"}""").andExpect { status { isOk() } }
        post(dad, "/missions/selfie", """{"image":"$photo"}""").andExpect { status { isConflict() } } // 하루 한 장
        post(mom, "/missions/selfie/confirm").andExpect { status { isConflict() } } // 올린 사람은 확인 못 한다
        val seen = get(dad, "/missions")
        assertTrue(seen["photo"].asString().startsWith("data:image/png"))
        assertFalse(seen["photoMine"].asBoolean())
        assertEquals(20, post(dad, "/missions/selfie/confirm").body()["kong"].asInt())

        val stranger = token("x")
        survey(stranger)
        post(stranger, "/families", """{"role":"mom"}""")
        assertTrue(get(stranger, "/missions")["photo"].isNull)

        mvc.delete("/missions/selfie") { header("Authorization", "Bearer $dad") } // 남의 사진은 안 지워진다
        assertFalse(get(mom, "/missions")["photo"].isNull)
        mvc.delete("/missions/selfie") { header("Authorization", "Bearer $mom") }
        assertTrue(get(mom, "/missions")["photo"].isNull)
        assertEquals(20, get(mom, "/missions")["kong"].asInt())
    }

    @Test
    fun `편의점에서 조르면 대응대로 사 주고, 콩과 하루 횟수를 지킨다`() {
        val (mom, dad, id) = couple()
        val shop = get(mom, "/children/$id/shop")
        assertTrue(shop["open"].asBoolean())
        assertTrue(shop["line"].asString().startsWith("이거 사 줘!"))
        post(mom, "/children/$id/shop", """{"reply":"BUY"}""").andExpect { status { isConflict() } } // 콩이 없다

        post(mom, "/missions/question", """{"text":"a"}""")
        post(dad, "/missions/question", """{"text":"b"}""") // 30콩
        val stressBefore = repo.latestState(id)!!.second[Stat.STRESS]
        val no = post(mom, "/children/$id/shop", """{"reply":"NO"}""").body()
        assertTrue(no["bought"].isNull)
        assertEquals(30, no["kong"].asInt())

        val bought = post(mom, "/children/$id/shop", """{"reply":"SUGGEST","itemId":"jelly"}""").body()
        assertEquals("jelly", bought["bought"]["id"].asString())
        assertEquals(20, bought["kong"].asInt())
        assertTrue(repo.latestState(id)!!.second[Stat.STRESS] < stressBefore)

        // 안 된다고 한 것도 하루 장 보기 횟수에 들어간다 (거절을 끝없이 반복할 수 없게)
        assertEquals(0, get(mom, "/children/$id/shop")["left"].asInt())
        post(mom, "/children/$id/shop", """{"reply":"NO"}""").andExpect { status { isTooManyRequests() } }

        assertEquals("이번 주 가게에서 1번 사 줬고, 조를 때마다 다르게 대응했어요.", get(mom, "/children/$id/report")["shopping"].asString())

        val stranger = token("x")
        mvc.get("/children/$id/shop") { header("Authorization", "Bearer $stranger") }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `세 살 전에는 편의점에 같이 못 간다`() {
        val (mom, _, id) = couple(age = 2)
        assertFalse(get(mom, "/children/$id/shop")["open"].asBoolean())
        post(mom, "/children/$id/shop", """{"reply":"NO"}""").andExpect { status { isForbidden() } } // 콩 부족(409)과 구분
        assertEquals(Economy.snacks.size, get(mom, "/children/$id/shop")["items"].size())
    }

    @Test
    fun `백화점 옷을 사면 옷장에 남고 홈 캐릭터 옷이 바뀐다 - 지표는 그대로`() {
        val (mom, dad, id) = couple()
        post(mom, "/children/$id/closet/buy", """{"itemId":"yellow"}""").andExpect { status { isConflict() } } // 콩이 없다
        assertFalse(get(mom, "/children/$id/closet")["items"].first()["owned"].asBoolean()) // 되돌렸다

        post(mom, "/missions/question", """{"text":"a"}""")
        post(dad, "/missions/question", """{"text":"b"}""")
        post(mom, "/missions/selfie", """{"image":"${Base64.getEncoder().encodeToString(FaceArt.childFace(1, 30))}"}""")
        post(dad, "/missions/selfie/confirm") // 50콩
        val stats = repo.latestState(id)!!.second
        val out = post(mom, "/children/$id/closet/buy", """{"itemId":"yellow"}""").body()
        assertEquals(20, out["closet"]["kong"].asInt())
        assertEquals("yellow", out["closet"]["wearing"].asString())
        assertTrue(out["line"].asString().isNotBlank())
        assertEquals(Economy.cloth("yellow")!!.shirt, get(dad, "/children/$id")["look"]["shirt"].asString())
        assertEquals(stats, repo.latestState(id)!!.second)
        post(mom, "/children/$id/closet/buy", """{"itemId":"yellow"}""").andExpect { status { isConflict() } } // 이미 있다

        post(mom, "/children/$id/closet/wear", """{"itemId":"navy"}""").andExpect { status { isConflict() } } // 없는 옷
        assertTrue(post(mom, "/children/$id/closet/wear", "{}").body()["wearing"].isNull)
        assertNotEquals(Economy.cloth("yellow")!!.shirt, get(mom, "/children/$id")["look"]["shirt"].asString())
    }

    @Test
    fun `좋아하는 옷인지, 열세 살이 넘었는지에 따라 반응이 다르다`() {
        val fav = Economy.favorite(5)
        val other = Economy.clothes.first { it != fav }
        assertTrue("제일 좋아" in Economy.clothLine(fav, true, 5))
        assertTrue("내가 고를래" in Economy.clothLine(other, false, 14))
    }

    @Test
    fun `서점과 장난감 가게는 가게마다 나이와 하루 횟수가 따로다 - 매번 사 주면 더 크게 조른다`() {
        val (mom, dad, id) = couple(age = 5)
        jdbc.sql("insert into wallet (family_id, kong) select family_id, 500 from child where id = ?").param(id).update()
        val books = get(mom, "/children/$id/shop?kind=BOOKS")
        assertTrue(books["open"].asBoolean())
        assertEquals("서점", books["title"].asString())
        assertTrue(books["items"].all { Economy.snack(it["id"].asString())!!.shop == Economy.Shop.BOOKS })
        val learning = repo.latestState(id)!!.second[Stat.LEARNING]
        post(mom, "/children/$id/shop", """{"reply":"BUY","kind":"BOOKS"}""").andExpect { status { isOk() } }
        assertTrue(repo.latestState(id)!!.second[Stat.LEARNING] > learning)
        post(mom, "/children/$id/shop", """{"reply":"BUY","kind":"BOOKS"}""").andExpect { status { isTooManyRequests() } } // 책은 하루 한 권
        post(mom, "/children/$id/shop", """{"reply":"SUGGEST","kind":"TOYS","itemId":"jelly"}""").andExpect { status { isBadRequest() } } // 다른 가게 물건

        post(dad, "/children/$id/shop", """{"reply":"BUY","kind":"TOYS"}""").andExpect { status { isOk() } }
        assertFalse(get(mom, "/children/$id/shop")["soothed"].asBoolean())
        post(mom, "/children/$id/shop", """{"reply":"BUY"}""").andExpect { status { isOk() } } // 일주일에 세 번 바로 사 줬다
        val store = get(mom, "/children/$id/shop")
        assertTrue(store["soothed"].asBoolean())
        assertTrue("안 갈 거야" in store["line"].asString())
        val stress = repo.latestState(id)!!.second[Stat.STRESS]
        post(mom, "/children/$id/shop", """{"reply":"NO"}""")
        assertTrue(repo.latestState(id)!!.second[Stat.STRESS] > stress)
        assertTrue("더 크게 조르기" in get(mom, "/children/$id/report")["shopping"].asString())

        val old = couple(age = 13)
        assertFalse(get(old.first, "/children/${old.third}/shop?kind=TOYS")["open"].asBoolean()) // 장난감 가게는 12살까지
    }

    @Test
    fun `아이가 먼저 건넨 말에 답하면 콩 10개를 한 번만 받는다`() {
        val (mom, _, id) = couple()
        assertFalse(mission(get(mom, "/missions"), "answer")["done"].asBoolean())
        jdbc.sql("update child_event set status = 'answered' where child_id = ?").param(id).update()
        val after = get(mom, "/missions")
        assertTrue(mission(after, "answer")["done"].asBoolean())
        assertEquals(10, after["kong"].asInt())
        assertEquals(10, get(mom, "/missions")["kong"].asInt())
    }
}
