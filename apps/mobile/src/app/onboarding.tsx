import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Backdrop, Stage } from '@/components/screen';
import { Gradient, OutlineTitle, Panel, PrimaryButton } from '@/components/ui';
import { balconyImage } from '@/data';
import { colors, fonts } from '@/theme';

// 온보딩 (기획서 화면 1): 서비스 소개 3장. 마지막 장에 "실제 유전 예측 아님" 고지를 둔다
const slides = [
  {
    title: '두 사람을 닮은 아이',
    text: '두 사람이 각자 성향 설문에 답하면, 그 성향을 섞은 아이가 태어나요. 혼자 시작할 수도 있어요.',
  },
  {
    title: '아이가 먼저 말을 걸어요',
    text: '아침마다 아이가 먼저 말을 걸어요. 어떻게 답하느냐에 따라 아이가 조금씩 자라요.',
  },
  {
    title: '우리의 양육관을 미리 만나요',
    text: '주마다 두 사람의 답을 나란히 보여 드려요. 정답을 가리는 게 아니라, 차이를 같이 이야기해 보는 시간이에요.',
  },
];

export default function Onboarding() {
  const [i, setI] = useState(0);
  const last = i === slides.length - 1;
  const s = slides[i];
  return (
    <Stage>
      <Backdrop source={balconyImage}>
        <Gradient
          colors={['rgba(251,246,236,0.55)', 'rgba(251,246,236,0)', 'rgba(251,246,236,0.8)']}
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
        style={{ position: 'absolute', left: 18, right: 18, bottom: 40, padding: 20, gap: 12 }}
      >
        <Text
          accessibilityLabel={`${slides.length}장 중 ${i + 1}장`}
          style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink3 }}
        >
          {i + 1} / {slides.length}
        </Text>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: fonts.title, fontSize: 24, color: colors.pinkInk }}
        >
          {s.title}
        </Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 24, color: colors.ink }}>
          {s.text}
        </Text>
        {last && (
          <Text
            style={{ fontFamily: fonts.hand, fontSize: 22, lineHeight: 28, color: colors.pinkInk }}
          >
            곧 만나러 갈게. 나 어떤 아이일 것 같아?
          </Text>
        )}
        {last && (
          <Text
            style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 20, color: colors.ink2 }}
          >
            아이의 성향은 실제 유전 예측이 아니에요. 두 분이 답한 성향 설문을 섞어 만든 게임 속
            모습이고, 아이의 말은 AI가 만들어요. 실제 아이의 발달을 예측하지 않아요.
          </Text>
        )}
        <PrimaryButton
          label={last ? '시작하기' : '다음'}
          onPress={() => (last ? router.replace('/login') : setI(i + 1))}
        />
        {!last && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/login')}
            style={{ alignSelf: 'center', padding: 4 }}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink3 }}>
              건너뛰기
            </Text>
          </Pressable>
        )}
      </Panel>
    </Stage>
  );
}
