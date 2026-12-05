import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api, type ChildView, type WeeklyReport } from '@/api';
import { ReportScreen } from '@/components/report-screen';
import { LoadState } from '@/components/screen';
import { callName } from '@/lib/korean';
import { colors } from '@/theme';

// 주간 결산 (실제 아이). 이번 주 월요일부터의 기록으로 서버가 계산한다
export default function Report() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [data, setData] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState('');

  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setError('');
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    api
      .me()
      .then(async (me) => {
        if (!me.childId) return router.replace('/');
        const [c, r] = await Promise.all([api.child(me.childId), api.report(me.childId)]);
        setChild(c);
        setData(r);
      })
      .catch(() => setError('결산을 불러오지 못했어요.'));
  }, [attempt]);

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
      heading={`${Math.floor(child.daysOld / 7) + 1}주차 결산`}
      subtitle={
        child.ageYears === 0
          ? `${called}가 태어난 지 ${child.daysOld + 1}일째예요`
          : `${called}가 ${child.ageYears}살이에요`
      }
      back={() => router.dismissTo('/home')}
      onTalked={(talked) => {
        setData({ ...data, talked }); // 바로 표시하고, 실패하면 되돌린다
        api.talked(child.id, talked).catch(() => setData(data));
      }}
    />
  );
}
