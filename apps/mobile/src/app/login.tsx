import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { api, startRoute } from '@/api';
import { googleAvailable, googleIdToken } from '@/lib/google-login';
import { kakaoCode } from '@/lib/kakao-login';
import { Backdrop, Stage } from '@/components/screen';
import { Gradient, OutlineTitle, Panel, PrimaryButton } from '@/components/ui';
import { balconyImage } from '@/data';
import { colors, fonts } from '@/theme';

// 로그인 (기획서 화면 1). 카카오·구글 버튼은 키(.env의 EXPO_PUBLIC_…)가 있을 때만 보인다.
// 카카오: 로그인 창에서 인가 코드만 받아 서버에 넘긴다 (토큰 교환·확인은 서버). 구글: ID 토큰을 서버가 확인한다
WebBrowser.maybeCompleteAuthSession(); // 웹에서 로그인 팝업이 닫히게

// 개발 중이거나, 지인 시험용 공유 빌드(npm run share)일 때만 이름으로 들어가는 로그인을 보인다
const devLoginShown = __DEV__ || process.env.EXPO_PUBLIC_DEV_LOGIN === 'true';

export default function Login() {
  const kakaoKey = process.env.EXPO_PUBLIC_KAKAO_REST_KEY ?? ''; // 빌드할 때 값이 들어간다
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const finish = async (signIn: () => Promise<boolean>) => {
    setBusy(true);
    setError('');
    try {
      if (await signIn()) router.replace(await startRoute());
    } catch {
      setError('로그인하지 못했어요. 잠시 뒤에 다시 눌러 주세요.');
    } finally {
      setBusy(false);
    }
  };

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
        <OutlineTitle size={44}>에이아기</OutlineTitle>
        <Text style={{ marginTop: 10, fontFamily: fonts.title, fontSize: 17, color: colors.ink }}>
          우리 둘을 닮은 아이, 0살부터 18살까지
        </Text>
      </View>

      <Panel
        style={{ position: 'absolute', left: 18, right: 18, bottom: 40, padding: 18, gap: 12 }}
      >
        <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 20, color: colors.ink2 }}>
          아이의 성향은 실제 유전 예측이 아니에요. 두 분이 답한 성향 설문을 섞어 만든 게임 속
          모습이고, 아이의 말은 AI가 만들어요.
        </Text>
        {kakaoKey !== '' && (
          // 카카오 로그인 버튼 색 (카카오 디자인 가이드: #FEE500 바탕, 85% 검정 글자)
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() =>
              finish(async () => {
                const res = await kakaoCode(kakaoKey);
                if (!res) return false; // 창을 닫았다
                await api.kakaoLogin(res.code, res.redirectUri);
                return true;
              })
            }
            style={({ pressed }) => ({
              height: 48,
              borderRadius: 12,
              backgroundColor: '#FEE500',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: busy ? 0.6 : pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 17, color: 'rgba(0,0,0,0.85)' }}>
              카카오로 시작하기
            </Text>
          </Pressable>
        )}
        {googleAvailable && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() =>
              finish(async () => {
                const token = await googleIdToken();
                if (!token) return false; // 취소
                await api.googleLogin(token);
                return true;
              })
            }
            style={({ pressed }) => ({
              height: 48,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#DADCE0',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: busy ? 0.6 : pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 17, color: '#1F1F1F' }}>
              Google로 시작하기
            </Text>
          </Pressable>
        )}
        {devLoginShown && (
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
