import { Redirect, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { startRoute } from '@/api';
import { SecondaryButton } from '@/components/ui';
import { colors, fonts } from '@/theme';

// 로그인·설문·아이 유무에 따라 첫 화면을 고른다
export default function Index() {
  const [to, setTo] = useState<Href | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    startRoute()
      .then(setTo)
      .catch(() => setError(true));
  }, [attempt]);
  const load = () => {
    setError(false);
    setAttempt((a) => a + 1);
  };

  if (to) return <Redirect href={to} />;
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.blush,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
      }}
    >
      {error ? (
        <>
          <Text
            style={{ fontFamily: fonts.body, fontSize: 15, color: colors.ink, textAlign: 'center' }}
          >
            서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.
          </Text>
          <SecondaryButton label="다시 시도" onPress={load} />
        </>
      ) : (
        <ActivityIndicator color={colors.pink} />
      )}
    </View>
  );
}
