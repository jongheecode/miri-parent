import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { api, type PlanNow, type Romance } from '@/api';
import { ChildRoom } from '@/components/child-room';
import { toRealChild } from '@/components/home-screen';
import { SecondaryButton } from '@/components/ui';
import { testMode } from '@/lib/test-mode';
import { useHomeChild } from '@/lib/use-home-child';
import { useRegisterPush } from '@/push';
import { colors } from '@/theme';

// 실제 아이의 홈: 아이가 있는 곳 가운데에서 돌아다니는 아이. 동네 전체는 /town
export default function Home() {
  const { child, error, load, friendAlert, now } = useHomeChild();
  const [plan, setPlan] = useState<PlanNow | null>(null);
  const [romance, setRomance] = useState<Romance | null>(null);
  useRegisterPush();
  const childId = child?.id;
  // 일과표: 지금 다룰 일정을 1분마다 새로 본다 (짝꿍이 먼저 보냈으면 바로 반영)
  useEffect(() => {
    if (childId === undefined) return;
    const pull = () =>
      api
        .planNow(childId)
        .then(setPlan)
        .catch(() => {});
    pull();
    const t = setInterval(pull, 60_000);
    return () => clearInterval(t);
  }, [childId]);
  const adult = (child?.ageYears ?? 0) >= 19;
  // 성인 아이의 연애·결혼 소식 (19살부터)
  useEffect(() => {
    if (!adult) return;
    api
      .romance()
      .then(setRomance)
      .catch(() => {});
  }, [adult]);

  if (!child) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.blush,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {error ? (
          <SecondaryButton label="다시 불러오기" onPress={load} />
        ) : (
          <ActivityIndicator color={colors.pink} />
        )}
      </View>
    );
  }
  const nextDay = testMode ? () => api.devNextDay(child.id).then(load) : undefined;
  const grow = testMode ? () => api.devGrow(child.id).then(load) : undefined;
  const real = toRealChild(child, nextDay, friendAlert, now);
  // 보내서 갔으면 일정 동안 아이는 그곳에 있다 (아이 방 = 아이가 지금 있는 곳)
  // 가는 중이면 방이 비고, 도착하면 그곳, 몰래 PC방이 드러나면 PC방
  const phase = plan?.phase;
  const room = { ACADEMY: 'academy', PARK: 'park', HOME: 'home' } as const;
  return (
    <ChildRoom
      real={{
        ...real,
        ...(plan && phase === 'GOING'
          ? { doing: plan.doing, text: '', away: true, awayText: plan.doing, asleep: false }
          : {}),
        ...(plan && phase === 'THERE'
          ? { doing: plan.doing, text: '', room: room[plan.block.activity.place], asleep: false }
          : {}),
        ...(plan && phase === 'PC'
          ? { doing: plan.doing, text: '', room: 'pc' as const, asleep: false }
          : {}),
        id: child.id,
        plan,
        onPlan: setPlan,
        romance,
        onRomance: setRomance,
        onGrow: grow,
      }}
    />
  );
}
