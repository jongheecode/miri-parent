import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useRetry } from '@/lib/use-retry';
import { api, type ChildView, type WeeklyReport } from '@/api';
import { ReportScreen } from '@/components/report-screen';
import { LoadState } from '@/components/screen';
import { callName } from '@/lib/korean';
import { colors, fonts } from '@/theme';

const day = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일`;
};

// 주간 결산 (실제 아이). 이번 주 월요일부터의 기록으로 서버가 계산한다. 지난주 결산도 넘겨 볼 수 있다
export default function Report() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [data, setData] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState('');
  const [weeksAgo, setWeeksAgo] = useState(0);

  const [attempt, retry] = useRetry(() => setError(''));

  // 아이는 한 번만 불러오고, 주를 넘길 때는 결산만 다시 받는다. 늦게 온 응답은 버린다
  const childRef = useRef<ChildView | null>(null);
  useEffect(() => {
    let stale = false;
    (async () => {
      let c = childRef.current;
      if (!c) {
        const me = await api.me();
        if (!me.childId) return router.replace('/');
        c = await api.child(me.childId);
      }
      const r = await api.report(c.id, weeksAgo);
      if (stale) return;
      childRef.current = c;
      setChild(c);
      setData(r);
    })().catch(() => !stale && setError('결산을 불러오지 못했어요.'));
    return () => {
      stale = true;
    };
  }, [attempt, weeksAgo]);
  const go = (w: number) => {
    setData(null);
    setWeeksAgo(w);
  };

  if (!child || !data) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.blush,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <LoadState error={error} onRetry={retry} />
        {error !== '' && weeksAgo > 0 && (
          // 지난 결산을 못 불러오면 이번 주로 돌아갈 길을 남긴다
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setError('');
              go(0);
            }}
            hitSlop={8}
            style={{ marginTop: 14 }}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.pinkInk }}>
              이번 주 결산으로
            </Text>
          </Pressable>
        )}
      </View>
    );
  }
  const called = callName(child.name);
  return (
    <ReportScreen
      data={data}
      heading={
        weeksAgo === 0
          ? `${Math.floor(child.daysOld / 7) + 1}주차 결산`
          : weeksAgo === 1
            ? '지난주 결산'
            : `${weeksAgo}주 전 결산`
      }
      subtitle={
        weeksAgo > 0
          ? `${day(data.from)}부터 ${day(data.to)}까지`
          : child.ageYears === 0
            ? `${called}가 태어난 지 ${child.daysOld + 1}일째예요`
            : `${called}가 ${child.ageYears}살이에요`
      }
      back={() => router.dismissTo('/home')}
      prev={data.hasEarlier ? () => go(weeksAgo + 1) : undefined}
      next={weeksAgo > 0 ? () => go(weeksAgo - 1) : undefined}
      // '실제로 이야기했어요'는 이번 주 질문에만 답한다
      onTalked={
        weeksAgo > 0
          ? undefined
          : (talked) => {
              setData({ ...data, talked }); // 바로 표시하고, 실패하면 되돌린다
              api.talked(child.id, talked).catch(() => setData(data));
            }
      }
    />
  );
}
