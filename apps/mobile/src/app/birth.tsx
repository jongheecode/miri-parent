import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Backdrop, Stage } from '@/components/screen';
import {
  Chip,
  Gauge,
  Gradient,
  OutlineTitle,
  Panel,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { balconyImage } from '@/data';
import { callName } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// Birth.dc.html
const namePool = ['하린', '서아', '지우', '도윤', '이안', '로하', '은우'];
const traits = [
  { label: '활발함', mom: 78, dad: 40, kid: 72, from: 'mom' },
  { label: '예민함', mom: 34, dad: 70, kid: 66, from: 'dad' },
  { label: '호기심', mom: 82, dad: 55, kid: 76, from: 'mom' },
  { label: '끈기', mom: 45, dad: 50, kid: 84, from: 'own' },
  { label: '다정함', mom: 55, dad: 82, kid: 78, from: 'dad' },
] as const;
const tags = {
  mom: { tag: '엄마 닮음', ink: '#C2672E', bg: '#FFEBDD', color: '#FFB58C' },
  dad: { tag: '아빠 닮음', ink: '#2F79B8', bg: '#E2F1FF', color: '#86C4F7' },
  own: { tag: '고유 특성', ink: '#FFFFFF', bg: '#FF8FAB', color: '#FF9EB7' },
};

export default function Birth() {
  const [name, setName] = useState('하린');
  const [roll, setRoll] = useState(0);
  const [focused, setFocused] = useState(false);

  return (
    <Stage>
      <Backdrop
        source={balconyImage}
        label="해 질 무렵 햇살이 드는 집 베란다. 소파 앞 바닥에 장난감과 그림책이 놓여 있다"
      >
        <Gradient
          colors={[
            'rgba(255,236,242,0.55)',
            'rgba(255,236,242,0)',
            'rgba(255,236,242,0)',
            'rgba(255,236,242,0.6)',
          ]}
          positions={[0, 0.24, 0.46, 1]}
        />
      </Backdrop>

      <Animated.View
        entering={ZoomIn.duration(500).springify()}
        style={{ position: 'absolute', left: 0, right: 0, top: 38, alignItems: 'center' }}
      >
        <OutlineTitle size={36}>새 가족이 생겼어요</OutlineTitle>
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 92, alignItems: 'center' }}>
        <Chip style={{ alignSelf: 'center' }}>2026년 12월 2일 오후 2시 14분</Chip>
      </View>

      <Panel
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          top: 142,
          padding: 14,
          paddingLeft: 18,
          paddingBottom: 16,
        }}
      >
        <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.pinkInk }}>
          이름을 지어 주세요
        </Text>
        <View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TextInput
            accessibilityLabel="아이 이름"
            value={name}
            onChangeText={setName}
            maxLength={6}
            autoComplete="off"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={{
              flex: 1,
              minWidth: 0,
              height: 44,
              paddingHorizontal: 2,
              fontFamily: fonts.title,
              fontSize: 32,
              color: colors.ink,
              borderBottomWidth: 2.5,
              borderBottomColor: focused ? colors.pink : '#FFC2D2',
              outlineWidth: 0,
            }}
          />
          <SecondaryButton
            label="이름 추천"
            height={40}
            fontSize={16}
            onPress={() => {
              const next = (roll + 1) % namePool.length;
              setRoll(next);
              setName(namePool[next]);
            }}
          />
        </View>
      </Panel>

      <Panel
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          top: 430,
          padding: 16,
          paddingBottom: 14,
        }}
      >
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Text
            accessibilityRole="header"
            style={{ fontFamily: fonts.title, fontSize: 20, color: colors.pinkInk }}
          >
            물려받은 성향
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(
              [
                ['엄마', colors.momInk, colors.mom],
                ['아빠', colors.dadInk, colors.dad],
              ] as const
            ).map(([who, ink, dot]) => (
              <View key={who} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot }} />
                <Text style={{ fontFamily: fonts.title, fontSize: 14, color: ink }}>{who}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ marginTop: 8 }}>
          {traits.map((t) => {
            const tone = tags[t.from];
            return (
              <View
                key={t.label}
                style={{ height: 38, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <Text
                  style={{ width: 46, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}
                >
                  {t.label}
                </Text>
                <Gauge
                  value={t.kid}
                  mom={t.mom}
                  dad={t.dad}
                  color={tone.color}
                  style={{ flex: 1 }}
                />
                <Text
                  style={{
                    width: 24,
                    textAlign: 'right',
                    fontFamily: fonts.title,
                    fontSize: 17,
                    color: colors.ink,
                  }}
                >
                  {t.kid}
                </Text>
                <View style={{ width: 70, alignItems: 'flex-end' }}>
                  <Text
                    style={{
                      fontFamily: fonts.title,
                      fontSize: 13,
                      color: tone.ink,
                      backgroundColor: tone.bg,
                      borderRadius: 999,
                      paddingVertical: 2,
                      paddingHorizontal: 9,
                      overflow: 'hidden',
                    }}
                  >
                    {tone.tag}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
        <Text
          style={{
            marginTop: 8,
            fontFamily: fonts.body,
            fontSize: 12,
            lineHeight: 18,
            color: colors.ink2,
          }}
        >
          실제 유전 예측이 아니에요. 두 분이 답한 성향 설문을 반씩 섞고, 나머지는 이 아이만의
          모습으로 채웠어요.
        </Text>
      </Panel>

      <PrimaryButton
        label={`${callName(name || '하린')} 키우기 시작`}
        height={60}
        fontSize={23}
        onPress={() => router.replace('/home')}
        style={{ position: 'absolute', left: 18, right: 18, bottom: 30 }}
      />
    </Stage>
  );
}
