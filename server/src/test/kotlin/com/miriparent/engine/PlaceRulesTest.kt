package com.miriparent.engine

import kotlin.test.Test
import kotlin.test.assertEquals

class PlaceRulesTest {
    @Test
    fun `기본 장소는 나이가 되면 바로 열린다`() {
        val school = PlaceDef("school", PlaceType.BASIC, 7)
        assertEquals(PlaceStatus.LOCKED, PlaceRules.status(school, 6, PlaceStatus.LOCKED))
        assertEquals(PlaceStatus.OPEN, PlaceRules.status(school, 7, PlaceStatus.LOCKED))
    }

    @Test
    fun `아이 주도·선택 장소는 나이가 되면 열릴 수 있는 상태가 되고, 열리면 계속 열려 있다`() {
        val pc = PlaceDef("pc", PlaceType.CHILD_LED, 10)
        assertEquals(PlaceStatus.AVAILABLE, PlaceRules.status(pc, 10, PlaceStatus.LOCKED))
        assertEquals(PlaceStatus.OPEN, PlaceRules.status(pc, 11, PlaceStatus.OPEN))
    }

    @Test
    fun `나이가 지나면 닫히고, 이벤트 장소는 사건이 정한다`() {
        assertEquals(PlaceStatus.CLOSED, PlaceRules.status(PlaceDef("kids_cafe", PlaceType.BASIC, 3, 7), 8, PlaceStatus.OPEN))
        val clinic = PlaceDef("clinic", PlaceType.EVENT, 0)
        assertEquals(PlaceStatus.LOCKED, PlaceRules.status(clinic, 5, PlaceStatus.LOCKED))
    }
}
