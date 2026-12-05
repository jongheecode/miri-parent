import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { api, ApiError, startRoute, type Role } from '@/api';
import { Backdrop, Stage } from '@/components/screen';
import { Gradient, OutlineTitle, Panel, PrimaryButton, SecondaryButton } from '@/components/ui';
import { balconyImage } from '@/data';
import { colors, fonts } from '@/theme';

// 커플 연결 (기획서 화면 3): 초대 코드 만들기 / 받은 코드로 함께하기 / 혼자 시작하기.
// 아이 기질은 태어날 때 가족의 성향 설문으로 정해지므로, 함께 키우려면 아이를 맞기 전에 연결한다
const roles: [Role, string][] = [
  ['mom', '엄마'],
  ['dad', '아빠'],
];

const inputStyle = {
  height: 46,
  borderRadius: 14,
  borderWidth: 2,
  borderColor: colors.choiceBorder,
  backgroundColor: colors.choiceBg,
  paddingHorizontal: 14,
  fontFamily: fonts.title,
  fontSize: 20,
  letterSpacing: 4,
  color: colors.ink,
} as const;

export default function Couple() {
  const [role, setRole] = useState<Role | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (job: () => Promise<void>, fail: (e: unknown) => string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (e) {
      setError(fail(e));
    } finally {
      setBusy(false);
    }
  };
  const failed = () => '연결하지 못했어요. 다시 눌러 주세요.';

  const makeCode = () =>
    run(async () => {
      await api.createFamily(role!);
      setCode((await api.invite()).code);
    }, failed);

  const join = () =>
    run(
      async () => {
        await api.join(typed.trim(), role!);
        router.replace(await startRoute());
      },
      (e) =>
        e instanceof ApiError && e.status === 404
          ? '코드를 찾지 못했어요. 다시 확인해 주세요.'
          : e instanceof ApiError && e.status === 409
            ? '이미 두 사람이 함께하는 코드예요.'
            : failed(),
    );

  // 상대가 코드를 넣었는지 확인하고, 연결됐으면 아이를 맞으러 간다
  const check = () =>
    run(async () => {
      const me = await api.me();
      if (me.partnerRole) router.replace('/birth');
      else setError('아직 연결되지 않았어요. 상대가 코드를 넣으면 다시 눌러 주세요.');
    }, failed);

  const solo = () =>
    run(async () => {
      await api.createFamily(role!);
      router.replace('/birth');
    }, failed);

  return (
    <Stage>
      <Backdrop source={balconyImage}>
        <Gradient
          colors={['rgba(255,236,242,0.55)', 'rgba(255,236,242,0)', 'rgba(255,236,242,0.8)']}
          positions={[0, 0.3, 1]}
        />
      </Backdrop>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 96, alignItems: 'center' }}>
        <OutlineTitle size={40}>함께 키울까요?</OutlineTitle>
        <Text
          style={{
            marginTop: 10,
            fontFamily: fonts.title,
            fontSize: 16,
            color: colors.ink,
            textShadowColor: 'rgba(255,255,255,0.95)', // 사진 위에서도 읽히게
            textShadowRadius: 8,
          }}
        >
          두 사람이 각자 답하면 아이가 두 사람을 닮아요
        </Text>
      </View>

      <Panel
        style={{ position: 'absolute', left: 18, right: 18, bottom: 36, padding: 18, gap: 12 }}
      >
        <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.pinkInk }}>
          아이가 나를 부를 이름
        </Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
          {roles.map(([key, label]) => {
            const on = role === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                disabled={!!code}
                onPress={() => setRole(key)}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 999,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? colors.pink : colors.choiceBg,
                  borderWidth: 2,
                  borderColor: on ? colors.pink : colors.choiceBorder,
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.title,
                    fontSize: 18,
                    color: on ? '#FFFFFF' : colors.ink,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {code ? (
          <>
            <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.ink2 }}>
              상대가 앱에서 이 코드를 넣으면 함께 키울 수 있어요
            </Text>
            <Text
              accessibilityLabel={`초대 코드 ${code.split('').join(' ')}`}
              selectable
              style={{
                textAlign: 'center',
                fontFamily: fonts.title,
                fontSize: 36,
                letterSpacing: 6,
                color: colors.pinkInk,
              }}
            >
              {code}
            </Text>
            <PrimaryButton label="연결됐는지 확인하기" disabled={busy} onPress={check} />
            <SecondaryButton
              label="혼자 먼저 시작하기"
              disabled={busy}
              onPress={() => router.replace('/birth')}
            />
          </>
        ) : (
          <>
            <PrimaryButton label="초대 코드 만들기" disabled={busy || !role} onPress={makeCode} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                accessibilityLabel="받은 초대 코드"
                value={typed}
                onChangeText={(t) => setTyped(t.toUpperCase())}
                placeholder="받은 코드"
                placeholderTextColor={colors.ink3}
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={6}
                style={[inputStyle, { flex: 1, minWidth: 0 }]}
              />
              <SecondaryButton
                label="함께하기"
                disabled={busy || !role || typed.trim().length !== 6}
                onPress={join}
              />
            </View>
            <SecondaryButton label="혼자 시작하기" disabled={busy || !role} onPress={solo} />
          </>
        )}
        {error !== '' && (
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.down }}>{error}</Text>
        )}
      </Panel>
    </Stage>
  );
}
