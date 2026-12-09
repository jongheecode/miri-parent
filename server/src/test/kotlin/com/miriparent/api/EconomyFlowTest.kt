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

        post(mom, "/children/$id/shop", """{"reply":"SUGGEST","itemId":"jelly"}""")
        assertEquals(0, get(mom, "/children/$id/shop")["left"].asInt())
        post(mom, "/children/$id/shop", """{"reply":"NO"}""").andExpect { status { isTooManyRequests() } }

        assertEquals("이번 주 간식 2번, 조를 때 다른 걸 권하거나 직접 고르게 했어요.", get(mom, "/children/$id/report")["shopping"].asString())

        val stranger = token("x")
        mvc.get("/children/$id/shop") { header("Authorization", "Bearer $stranger") }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `세 살 전에는 편의점에 같이 못 간다`() {
        val (mom, _, id) = couple(age = 2)
        assertFalse(get(mom, "/children/$id/shop")["open"].asBoolean())
        post(mom, "/children/$id/shop", """{"reply":"NO"}""").andExpect { status { isConflict() } }
        assertEquals(Economy.snacks.size, get(mom, "/children/$id/shop")["items"].size())
    }
}
