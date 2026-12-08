import { ActivityIndicator, View } from 'react-native';

import { api } from '@/api';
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
  useRegisterPush();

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
  return <ChildRoom real={{ ...toRealChild(child, nextDay, friendAlert, now), onGrow: grow }} />;
}
