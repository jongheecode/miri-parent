import { Gaegu_700Bold } from '@expo-google-fonts/gaegu';
import { GamjaFlower_400Regular } from '@expo-google-fonts/gamja-flower';
import { GowunDodum_400Regular } from '@expo-google-fonts/gowun-dodum';
import { Jua_400Regular, useFonts } from '@expo-google-fonts/jua';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Jua_400Regular,
    GowunDodum_400Regular,
    Gaegu_700Bold,
    GamjaFlower_400Regular,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;
  const stack = <Stack screenOptions={{ headerShown: false }} />;
  if (Platform.OS !== 'web') return stack;
  // 웹 미리보기: 디자인 기준 폭 390에 맞춰 가운데 둔다
  return (
    <View style={{ flex: 1, alignItems: 'center', backgroundColor: '#EDE3E8' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 390 }}>{stack}</View>
    </View>
  );
}
