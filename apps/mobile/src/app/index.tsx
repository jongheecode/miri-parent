import { router } from 'expo-router';
import { View } from 'react-native';

import { SecondaryButton } from '@/components/ui';
import { colors } from '@/theme';

export default function Home() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.blush, justifyContent: 'center', padding: 24 }}>
      {__DEV__ && (
        <SecondaryButton label="컴포넌트 모아 보기" onPress={() => router.push('/dev')} />
      )}
    </View>
  );
}
