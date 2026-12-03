package com.miriparent.engine

import java.util.SplittableRandom
import java.util.random.RandomGenerator
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sign

enum class Source { PARENT1, PARENT2, OWN }

data class Inherited(
    val temperament: Temperament,
    val source: Map<Axis, Source>,
)

/**
 * 성향 상속. 부모 성향 평균의 절반 + 무작위(N(50,15²)) 절반.
 * 축마다 30% 확률로 '닮음 이벤트'가 일어나 한쪽 부모 값 쪽으로 15점 당긴다.
 * 같은 seed면 같은 아이가 나온다 (평행세계 리플레이의 전제). 솔로 모드는 parent2 = 전 축 50.
 */
fun inherit(
    parent1: Temperament,
    parent2: Temperament?,
    seed: Long,
): Inherited {
    val p2 = parent2 ?: Temperament.NEUTRAL
    val rnd = SplittableRandom(seed)
    val sources = mutableMapOf<Axis, Source>()
    val values =
        Axis.entries.associateWith { axis ->
            val a = parent1.get(axis)
            val b = p2.get(axis)
            var v =
                Rules.INHERIT_ALPHA * (a + b) / 2 +
                    (1 - Rules.INHERIT_ALPHA) * (Rules.RANDOM_MEAN + Rules.RANDOM_SD * rnd.nextGaussian())
            val resemble = rnd.nextDouble() < Rules.RESEMBLE_CHANCE
            val pickFirst = rnd.nextBoolean()
            if (resemble) {
                val target = if (pickFirst) a else b
                v += sign(target - v) * min(Rules.RESEMBLE_PULL.toDouble(), abs(target - v))
                sources[axis] = if (pickFirst) Source.PARENT1 else Source.PARENT2
            } else {
                sources[axis] = Source.OWN
            }
            v.roundToInt().coerceIn(0, 100)
        }
    return Inherited(Temperament.of(values), sources)
}
