package com.miriparent.engine

/**
 * 밸런스 수치. 기획서는 공식의 모양만 정했고, 아래 크기는 Phase 3의 초기값을 Phase 7 배속 점검으로 맞춘 것이다
 * (docs/balance-report.md, BalanceTest가 목표를 지킨다). 계수는 모두 여기에만 둔다.
 */
object Rules {
    // 성향 상속: T = α·(P1+P2)/2 + (1−α)·N(50, 15²), 축마다 30% 확률로 한쪽 부모 쪽으로 15점
    const val INHERIT_ALPHA = 0.5
    const val RANDOM_MEAN = 50.0
    const val RANDOM_SD = 15.0
    const val RESEMBLE_CHANCE = 0.3
    const val RESEMBLE_PULL = 15

    // 기질은 18년 동안 타고난 값에서 ±10까지만
    const val TEMPERAMENT_DRIFT_MAX = 10
    const val TEMPERAMENT_DRIFT_EVERY_DAYS = 7
    const val TEMPERAMENT_STATE_THRESHOLD = 70.0

    // 기질이 '높다/낮다'의 기준
    const val HIGH = 65
    const val LOW = 35

    // 응답 하나의 기본 효과 (W, S 1점당)
    const val W_ATTACHMENT = 1.5
    const val W_SELF_ESTEEM = 1.0
    const val W_TRUST = 1.0
    const val W_STRESS_RELIEF = 0.5 // W>0이면 스트레스 감소
    const val W_STRESS_HURT = 1.5 // W<0이면 스트레스 증가
    const val S_REGULATION = 1.5
    const val S_LEARNING = 1.0
    const val S_OVER_STRESS = 2.0 // S=+2(지나친 통제)는 스트레스
    const val S_OVER_TRUST = -1.0 // S=+2이고 W≤0이면 신뢰 하락

    /** S가 '적정'한 정도. +1이 가장 좋고, +2는 지나쳐서 효과가 줄고, 음수는 방임 */
    fun structureFit(s: Int): Double =
        when (s) {
            -2 -> -1.0
            -1 -> -0.5
            0 -> 0.0
            1 -> 1.0
            else -> 0.5
        }

    // 나이 가중치
    const val INFANT_WARMTH_WEIGHT = 1.5 // 영아기 W 영향 1.5배
    const val TEEN_OVER_STRUCTURE_WEIGHT = 1.5 // 청소년기 지나친 S 반발 1.5배

    // 기질 적합도 (토머스·체스). 기획서 표의 다섯 줄
    const val FIT_SENSITIVE_CONTROL_STRESS = 1.5
    const val FIT_SENSITIVE_WARMTH_REGULATION = 1.3
    const val FIT_ACTIVE_RESTRICT_SOCIAL = 1.3
    const val FIT_CURIOUS_DISMISS_LEARNING = 1.5
    const val FIT_LOW_PERSISTENCE_SMALL_GOAL_LEARNING = 1.3

    // 응답 태그 (분류기가 고르는 30개 중 적합도 규칙에 쓰는 것)
    const val TAG_RESTRICT_OUTING = "외출_제한"
    const val TAG_DISMISS_QUESTION = "질문_무시"
    const val TAG_SMALL_GOAL_PRAISE = "작은목표_칭찬"

    // 응답 효과는 끝(0·100)에 가까울수록 줄어든다: 50을 넘어 올라가거나 50 밑으로 내려가면 남은 거리에 비례
    const val SOFT_LIMIT_FROM = 50.0

    // 하루 갱신
    const val DAILY_STRESS_RECOVERY = 2.0
    const val DAILY_RETURN = 0.04 // 밤마다 스트레스 외 지표가 시작값 쪽으로 4% 돌아온다: 지표가 '최근 양육'을 따라간다
    const val ABSENCE_DAYS_FOR_GRANDPARENT = 3 // 3일 넘게 답이 없으면 조부모 돌봄: 지표 변화 멈춤

    // 커플 모드: 두 사람이 같은 이벤트에 따로 답한다. 둘 다 답하면 효과의 평균, 한 명만 답하고 12시간이 지나면 그 답으로
    const val COUPLE_WAIT_HOURS = 12L
    const val COUPLE_MISMATCH_GAP = 2 // W나 S가 이만큼 벌어지면 '의견이 갈림': 아이가 혼란스러워한다
    const val COUPLE_MISMATCH_STRESS = 3.0
    const val COUPLE_MISMATCH_TRUST = -2.0
    const val COUPLE_MISMATCH_REGULATION = -1.0

    // 이벤트
    const val EVENT_REPEAT_COOLDOWN_DAYS = 7
    const val CRISIS_COOLDOWN_DAYS = 7 // 같은 위기 이벤트끼리
    const val CRISIS_MIN_GAP_DAYS = 3 // 위기 이벤트 사이 (일상이 사라지지 않게)
    const val SEASON_REPEAT_DAYS = 300 // 시즌 이벤트는 한 해에 한 번
}
