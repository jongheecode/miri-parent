import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Chip,
  ChildAvatar,
  Choice,
  Gauge,
  IconButton,
  Panel,
  Plate,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { Kid } from '@/components/kid';
import { Scene } from '@/components/scene';
import { colors, fonts } from '@/theme';

// 개발용: design-guide.md와 눈으로 비교하는 화면
const traitTones = {
  mom: { tag: '엄마 닮음', ink: '#C2672E', bg: '#FFEBDD', color: '#FFB58C' },
  dad: { tag: '아빠 닮음', ink: '#2F79B8', bg: '#E2F1FF', color: '#86C4F7' },
  own: { tag: '고유 특성', ink: '#FFFFFF', bg: '#C2491D', color: '#C2491D' },
};
const traits = [
  { label: '활발함', mom: 78, dad: 40, kid: 72, from: 'mom' },
  { label: '예민함', mom: 34, dad: 70, kid: 66, from: 'dad' },
  { label: '호기심', mom: 82, dad: 55, kid: 76, from: 'mom' },
  { label: '끈기', mom: 45, dad: 50, kid: 84, from: 'own' },
  { label: '다정함', mom: 55, dad: 82, kid: 78, from: 'dad' },
] as const;

const palette = Object.entries(colors).filter(([, v]) => v.startsWith('#'));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk }}>{title}</Text>
      {children}
    </View>
  );
}

export default function Dev() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.blush }}
      contentContainerStyle={{
        padding: 20,
        paddingTop: insets.top + 12,
        paddingBottom: 60,
        gap: 28,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="back" label="뒤로" onPress={() => router.back()} />
        <Chip>컴포넌트 모아 보기</Chip>
      </View>

      <Section title="글꼴">
        <Panel style={{ padding: 18, gap: 8 }}>
          <Text style={{ fontFamily: fonts.title, fontSize: 22, color: colors.ink }}>
            Jua 제목과 버튼
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink }}>
            Gowun Dodum 본문. 두 분이 답한 성향 설문을 반씩 섞었어요.
          </Text>
          <Text style={{ fontFamily: fonts.hand, fontSize: 20, color: colors.ink }}>
            Gaegu 아이 손글씨 엄마 사랑해
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink2 }}>
            보조 글자 #85758A
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink3 }}>
            흐린 글자 #A595A9
          </Text>
        </Panel>
      </Section>

      <Section title="색">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {palette.map(([name, v]) => (
            <View key={name} style={{ width: 76, alignItems: 'center', gap: 4 }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  backgroundColor: v,
                  borderWidth: 1,
                  borderColor: '#0001',
                }}
              />
              <Text style={{ fontFamily: fonts.body, fontSize: 10, color: colors.ink2 }}>
                {name}
              </Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="버튼">
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SecondaryButton label="나중에" style={{ flex: 1 }} />
          <PrimaryButton label="하린이에게 답장" style={{ flex: 1 }} />
        </View>
        <PrimaryButton label="하린이 키우기 시작" height={60} fontSize={23} />
        <PrimaryButton label="누를 수 없음" disabled />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <IconButton icon="back" label="뒤로" />
          <IconButton icon="bell" label="알림" />
          <IconButton icon="report" label="결산" />
          <IconButton icon="log" label="기록" />
          <IconButton icon="close" label="닫기" />
        </View>
      </Section>

      <Section title="칩">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip>하린 · 4살</Chip>
          <Chip>오후 4:00</Chip>
        </View>
      </Section>

      <Section title="패널 · 이름표 · 선택지">
        <Panel style={{ padding: 18, paddingTop: 26, marginTop: 14, gap: 10 }}>
          <Plate label="두 집 공동 사건" tone="butter" />
          <Choice label="그래, 학원 끝나고 6시까지만 놀고 와" />
          <Choice label="안 돼. 오늘 학원 가는 날이잖아" />
          <Choice label="누구랑 가는데? 숙제는 다 했어?" />
          <Choice label="아이 이야기를 들어야 열려요" disabled />
        </Panel>
        <Panel style={{ padding: 18, paddingTop: 26, marginTop: 14 }}>
          <Plate label="결과" />
          <Text style={{ fontFamily: fonts.body, fontSize: 15, color: colors.ink }}>
            Plate는 패널 위쪽 모서리에 걸린다.
          </Text>
        </Panel>
      </Section>

      <Section title="게이지">
        <Panel style={{ padding: 18 }}>
          {traits.map((t) => {
            const tone = traitTones[t.from];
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
          <Gauge value={70} color="#FFB58C" height={9} style={{ marginTop: 10 }} />
          <Gauge value={38} color="#86C4F7" height={14} style={{ marginTop: 10 }} />
        </Panel>
      </Section>

      <Section title="홈 캐릭터 (나이·기분·자세)">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 6 }}>
          {(
            [
              [0, 'happy', 'stand'],
              [3, 'normal', 'stepA'],
              [8, 'happy', 'stand'], // 책가방
              [11, 'normal', 'stand'], // 휴대폰
              [14, 'normal', 'shy'], // 이어폰, 움츠림
              [16, 'normal', 'cross'], // 팔짱
              [17, 'normal', 'sleep'],
            ] as const
          ).map(([age, mood, pose]) => (
            <Kid
              key={`${age}-${pose}`}
              age={age}
              mood={mood}
              pose={pose}
              height={120}
              look={
                age % 2
                  ? { skin: '#EFC29C', hair: '#24191A', shirt: '#7FCDB4', longHair: true }
                  : undefined
              }
            />
          ))}
        </View>
      </Section>

      <Section title="사진이 없는 곳 (크레용 그림)">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['office', 'campus', 'studio', 'books', 'toys'] as const).map((k) => (
            <Scene key={k} place={k} phase="day" dark={false} width={112} height={130} />
          ))}
        </View>
      </Section>

      <Section title="아이 얼굴">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <ChildAvatar initial="하" size={92} />
          <ChildAvatar initial="하" size={68} />
          <ChildAvatar initial="하" size={36} shape="circle" border={false} />
        </View>
      </Section>
    </ScrollView>
  );
}
