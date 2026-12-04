package com.miriparent.engine

import tools.jackson.module.kotlin.jacksonObjectMapper
import tools.jackson.module.kotlin.readValue
import kotlin.math.abs

/**
 * 두 집 공동 사건 (기획서 '친구와 함께 푸는 스토리', V2). 한 사건이 두 집에 각자의 아이 시점으로 도착하고,
 * 두 집의 선택 조합으로 결과(우정 변화, 각 아이의 신뢰·지표 변화)가 정해진다. 결과는 규칙 데이터로만 정한다.
 * 문장의 {me}는 이 집 아이, {friend}는 친구 아이의 부르는 이름이다.
 */
data class SharedChoice(
    val id: String,
    val label: String,
    val warmth: Int,
    val structure: Int,
)

data class SharedOutcome(
    val title: String,
    val friendship: Int, // 우정 변화 (두 집이 같다)
    val trust: Int = 0, // 이 집 아이의 부모 신뢰 변화
    val stats: Map<Stat, Double> = emptyMap(),
    val chat: List<String> = emptyList(), // 아이들끼리 나눈 말 (내 아이, 친구 순서)
)

data class SharedEventDef(
    val id: String,
    val minAge: Int,
    val maxAge: Int,
    val place: String,
    val title: String,
    val facts: String, // 선생님 알림처럼 두 집에 같은 사실
    val line: String, // 이 집 아이의 해명 (자기 시점)
    val choices: List<SharedChoice>,
    val outcomes: List<List<SharedOutcome>>, // [내 선택][친구 선택], 내 쪽 시점
)

enum class FriendLevel { AWKWARD, ACQUAINTANCE, FRIEND, BEST }

object Shared {
    const val BOND_START = 50
    const val BOND_PER_POINT = 8 // 우정 변화 1 = 8점 (0~100)
    const val TRUST_PER_POINT = 2.0
    const val DEADLINE_HOURS = 24L

    val events: List<SharedEventDef> by lazy {
        val stream = requireNotNull(Shared::class.java.classLoader.getResourceAsStream("rules/shared-events.json"))
        stream.use { jacksonObjectMapper().readValue(it) }
    }

    fun level(bond: Int): FriendLevel =
        when {
            bond < 35 -> FriendLevel.AWKWARD
            bond < 50 -> FriendLevel.ACQUAINTANCE
            bond < 75 -> FriendLevel.FRIEND
            else -> FriendLevel.BEST
        }

    /** 사이가 좋을수록 공동 사건이 자주 열린다 (기획서: 단짝이면 더 자주) */
    fun intervalDays(level: FriendLevel): Int =
        when (level) {
            FriendLevel.BEST -> 4
            FriendLevel.FRIEND -> 6
            FriendLevel.ACQUAINTANCE -> 8
            FriendLevel.AWKWARD -> 10
        }

    fun outcome(
        def: SharedEventDef,
        mine: Int,
        theirs: Int,
    ): SharedOutcome = def.outcomes[mine][theirs]

    fun bondAfter(
        bond: Int,
        outcome: SharedOutcome,
    ): Int = (bond + outcome.friendship * BOND_PER_POINT).coerceIn(0, 100)

    /** 이 집 아이의 상태 변화: 고른 답의 기본 효과(W·S, 기질 적합도) + 사건 결과(신뢰·지표) */
    fun apply(
        stats: ChildStats,
        choice: SharedChoice,
        outcome: SharedOutcome,
        t: Temperament,
        ageYears: Int,
    ): ChildStats {
        val extra = outcome.stats + (Stat.TRUST to (outcome.stats[Stat.TRUST] ?: 0.0) + outcome.trust * TRUST_PER_POINT)
        return Effects.apply(stats, Response(choice.warmth, choice.structure, extra = extra), t, ageYears)
    }

    /** 24시간 안에 고르지 않으면 그 집의 양육 좌표(W·S)와 가장 가까운 답을 대신 고른다 */
    fun autoPick(
        def: SharedEventDef,
        warmth: Double,
        structure: Double,
    ): Int =
        def.choices.indices.minBy { i ->
            abs(def.choices[i].warmth - warmth) + abs(def.choices[i].structure - structure)
        }

    fun fill(
        text: String,
        me: String,
        friend: String,
    ) = text.replace("{me}", me).replace("{friend}", friend)
}
