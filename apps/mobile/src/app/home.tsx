import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { api, type ChildView } from '@/api';
import { HomeScreen, toRealChild } from '@/components/home-screen';
import { SecondaryButton } from '@/components/ui';
import { useRegisterPush } from '@/push';
import { colors } from '@/theme';

// 실제 아이의 홈. 화면에 돌아올 때마다 새로 불러온다
export default function Home() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [error, setError] = useState(false);
  const [friendAlert, setFriendAlert] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000); // 홈을 켜 둬도 아이가 일과대로 움직이게
    return () => clearInterval(t);
  }, []);
  useRegisterPush();

  const load = useCallback(() => {
    setError(false);
    api
      .me()
      .then((me) => {
        if (!me.childId) return router.replace('/');
        api
          .sharedEvent()
          .then((e) => setFriendAlert(!!e && !e.result && e.myPick === null))
          .catch(() => setFriendAlert(false)); // 친구 기능이 안 돼도 홈은 뜬다
        return api.child(me.childId).then((c) => {
          if (c.status === 'ended') return router.replace('/ending'); // 18살을 다 채웠다
          setChild(c);
        });
      })
      .catch(() => setError(true));
  }, []);
  useFocusEffect(load);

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
  const nextDay = __DEV__ ? () => api.devNextDay(child.id).then(load) : undefined;
  return <HomeScreen real={toRealChild(child, nextDay, friendAlert, now)} />;
}
