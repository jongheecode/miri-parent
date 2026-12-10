import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, type Romance } from '@/api';
import { AiPhoto, withTap } from '@/components/ui';
import { callName, josa } from '@/lib/korean';
import { colors, fonts, shadow } from '@/theme';

// 성인 아이의 연애·결혼 (PRD-v2 3-3): 결혼은 두 집이 모두 허락해야 한다. 커플 중 먼저 정한 사람의 답이 우리 집 답
const title: Record<Romance['stage'], (p: string) => string> = {
  DATING: (p) => `${josa(callName(p), '와', '랑')} 만나는 중`,
  PROPOSED: (p) => `${josa(callName(p), '과', '와')} 결혼하고 싶대요`,
  MARRIED: (p) => `${josa(callName(p), '과', '와')} 결혼했어요`,
  BORN: () => '아기가 태어났어요',
  DECLINED: () => '없던 일이 됐어요',
};

export function RomanceCard({
  romance,
  onChange,
}: {
  romance: Romance;
  onChange: (r: Romance | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState<string | null>(null);
  const ask = romance.stage === 'PROPOSED' && romance.myConsent === null;
  if (closed === romance.stage && !ask) return null;

  const answer = async (yes: boolean) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onChange(await api.consent(romance.id, yes));
    } catch {
      setError('이미 정해졌어요.');
      onChange(await api.romance().catch(() => romance));
    } finally {
      setBusy(false);
    }
  };
  const btn = (label: string, onPress: () => void, primary = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={withTap(onPress)}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 44,
        borderRadius: 12,
        borderWidth: primary ? 0 : 1.5,
        borderColor: colors.lineStrong,
        backgroundColor: primary ? colors.pink : colors.panel,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: pressed ? 'none' : primary ? shadow.press : shadow.pressNeutral,
      })}
    >
      <Text
        style={{ fontFamily: fonts.title, fontSize: 15, color: primary ? '#FFF8F1' : colors.ink }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View
      accessibilityLabel="연애와 결혼 소식"
      style={{
        backgroundColor: colors.panel,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.line,
        boxShadow: shadow.paper,
        padding: 12,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
          {title[romance.stage](romance.partner)}
        </Text>
        {!ask && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="소식 닫기"
            hitSlop={8}
            onPress={() => setClosed(romance.stage)}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>닫기</Text>
          </Pressable>
        )}
      </View>
      <Text style={{ fontFamily: fonts.hand, fontSize: 19, lineHeight: 25, color: colors.ink }}>
        {romance.line}
      </Text>
      {romance.wedding && (
        <View style={{ gap: 6 }}>
          {romance.wedding.photo && (
            <AiPhoto uri={romance.wedding.photo} label="결혼식 사진" width={200} height={140} />
          )}
          <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink }}>
            {romance.wedding.toast}
          </Text>
          {romance.wedding.guests > 0 && (
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink2 }}>
              친구 가족 {romance.wedding.guests}집이 축하하러 왔어요.
            </Text>
          )}
        </View>
      )}
      {romance.meeting && (
        <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink }}>
          {romance.meeting}
        </Text>
      )}
      {romance.stage === 'PROPOSED' && (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink2 }}>
          {romance.myConsent === null
            ? '두 집이 모두 허락해야 결혼해요. 한 집이라도 반대하면 없던 일이 돼요.'
            : romance.theirConsent === null
              ? '우리 집은 허락했어요. 상대 집의 답을 기다려요.'
              : ''}
        </Text>
      )}
      {ask && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {btn('결혼 허락하기', () => answer(true), true)}
          {btn('아직은 반대', () => answer(false))}
        </View>
      )}
      {error !== '' && (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.down }}>{error}</Text>
      )}
    </View>
  );
}
