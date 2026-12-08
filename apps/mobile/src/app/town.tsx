import { router } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { HomeScreen, toRealChild } from '@/components/home-screen';
import { SecondaryButton } from '@/components/ui';
import { useHomeChild } from '@/lib/use-home-child';
import { colors } from '@/theme';

// 동네 지도: 아이가 지금 동네 어디에 있는지, 어떤 장소가 열렸는지. 아이 방(홈)에서 들어온다
export default function Town() {
  const { child, error, load, friendAlert, now } = useHomeChild();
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
  const real = {
    ...toRealChild(child, undefined, friendAlert, now),
    onBack: () => (router.canGoBack() ? router.back() : router.replace('/home')),
  };
  return <HomeScreen real={real} />;
}
