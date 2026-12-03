package com.miriparent.engine

data class Age(
    val years: Int,
    val dayInYear: Int,
    val stage: Stage,
    val ended: Boolean,
)

/** 하루는 실제 시계, 나이만 압축한다. 0~2세 1살=6주, 2~6세 4주, 6~12세 3주, 12~18세 4주 */
object AgeClock {
    fun daysPerYear(years: Int): Int = stageOf(years).weeksPerYear * 7

    fun stageOf(years: Int): Stage = Stage.entries.first { years < it.toAge || it == Stage.TEEN }

    /** 태어난 지 [daysSinceBirth]일째의 나이. 18살을 다 채우면 ended */
    fun ageAt(daysSinceBirth: Int): Age {
        require(daysSinceBirth >= 0)
        var left = daysSinceBirth
        for (y in 0 until 18) {
            val len = daysPerYear(y)
            if (left < len) return Age(y, left, stageOf(y), ended = false)
            left -= len
        }
        return Age(18, 0, Stage.TEEN, ended = true)
    }

    /** [years]살이 되는 날 (태어난 날 = 0) */
    fun firstDayOfAge(years: Int): Int = (0 until years).sumOf { daysPerYear(it) }
}
