import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { api, type ChildView } from '@/api';

/**
 * 홈(아이 방)과 동네 지도가 같이 쓰는 실제 아이 불러오기. 화면에 돌아올 때마다 새로 불러오고,
 * 켜 둬도 일과대로 움직이게 1분마다 시계를 넘긴다
 */
export function useHomeChild() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [error, setError] = useState(false);
  const [friendAlert, setFriendAlert] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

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

  return { child, error, load, friendAlert, now };
}
