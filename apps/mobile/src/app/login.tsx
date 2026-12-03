import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api, startRoute } from '@/api';
import { Backdrop, Stage } from '@/components/screen';
import { Gradient, OutlineTitle, Panel, PrimaryButton } from '@/components/ui';
import { balconyImage } from '@/data';
import { colors, fonts } from '@/theme';

// 온보딩·로그인. 카카오·구글 로그인 버튼은 앱 키를 받으면 붙인다 (서버 검증은 준비됨)
export default function Login() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const devLogin = async () => {
    setBusy(true);
    setError('');
    try {
      await api.devLogin(name.trim() || 'tester');
      router.replace(await startRoute());
    } catch {
      setError('로그인하지 못했어요. 서버가 켜져 있는지 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stage>
      <Backdrop source={balconyImage}>
        <Gradient
          colors={['rgba(255,236,242,0.55)', 'rgba(255,236,242,0)', 'rgba(255,236,242,0.75)']}
          positions={[0, 0.3, 1]}
        />
      </Backdrop>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 120, alignItems: 'center' }}>
        <OutlineTitle size={44}>미리부모</OutlineTitle>
        <Text style={{ marginTop: 10, fontFamily: fonts.title, fontSize: 17, color: colors.ink }}>
          두 사람을 닮은 아이를 미리 키워 봐요
        </Text>
      </View>

      <Panel
        style={{ position: 'absolute', left: 18, right: 18, bottom: 40, padding: 18, gap: 12 }}
      >
        <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 20, color: colors.ink2 }}>
          아이의 성향은 실제 유전 예측이 아니에요. 두 분이 답한 성향 설문을 섞어 만든 게임 속
          모습이고, 아이의 말은 AI가 만들어요.
        </Text>
        {__DEV__ && (
          <>
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.pinkInk }}>
              개발용 로그인
            </Text>
            <TextInput
              accessibilityLabel="개발용 로그인 이름"
              value={name}
              onChangeText={setName}
              placeholder="아무 이름 (같은 이름 = 같은 계정)"
              placeholderTextColor={colors.ink3}
              autoCapitalize="none"
              style={{
                height: 46,
                borderRadius: 14,
                borderWidth: 2,
                borderColor: colors.choiceBorder,
                backgroundColor: colors.choiceBg,
                paddingHorizontal: 14,
                fontFamily: fonts.body,
                fontSize: 15,
                color: colors.ink,
              }}
            />
            <PrimaryButton
              label={busy ? '들어가는 중…' : '시작하기'}
              disabled={busy}
              onPress={devLogin}
            />
          </>
        )}
        {error !== '' && (
          <Text
            accessibilityLiveRegion="polite"
            style={{ fontFamily: fonts.body, fontSize: 13, color: colors.down }}
          >
            {error}
          </Text>
        )}
      </Panel>
    </Stage>
  );
}
