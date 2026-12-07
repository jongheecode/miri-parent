import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useRetry } from '@/lib/use-retry';
import { api, type ChildView, type WeeklyReport } from '@/api';
import { ReportScreen } from '@/components/report-screen';
import { LoadState } from '@/components/screen';
import { callName } from '@/lib/korean';
import { colors } from '@/theme';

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

  useEffect(() => {
    api
      .me()
      .then(async (me) => {
        if (!me.childId) return router.replace('/');
        const [c, r] = await Promise.all([api.child(me.childId), api.report(me.childId, weeksAgo)]);
        setChild(c);
        setData(r);
      })
      .catch(() => setError('결산을 불러오지 못했어요.'));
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
