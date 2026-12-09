import { Image, type ImageProps } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/theme';

export const STAGE_W = 390;
export const STAGE_H = 844;

// 디자인 원본(390×844) 좌표를 그대로 쓰고, 기기 화면에 맞게 통째로 줄이거나 늘린다.
// ponytail: 비율이 다른 화면에서는 위아래(또는 좌우)에 연분홍 여백이 생긴다. 화면별 반응형 배치는 실제 기기 피드백 후에.
export function Stage({
  children,
  edge = colors.blush,
  bg = colors.blush,
}: {
  children: ReactNode;
  edge?: string;
  bg?: string; // 화면 바탕 (밤 테마 등)
}) {
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState({ w: win.width, h: win.height - insets.top - insets.bottom });
  const scale = Math.min(box.w / STAGE_W, box.h / STAGE_H);
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: edge,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        <View
          style={{
            width: STAGE_W,
            height: STAGE_H,
            overflow: 'hidden',
            backgroundColor: bg,
            transform: [{ scale }],
          }}
        >
          {children}
        </View>
      </View>
    </View>
  );
}

// 배경 사진 (미드저니로 만든 AI 생성 이미지). 디자인 원본처럼 482×844로 깔고 왼쪽 46px를 잘라 낸다
export function Backdrop({
  source,
  blur,
  label,
  children,
}: {
  source: ImageProps['source'];
  blur?: number;
  label?: string;
  children?: ReactNode;
}) {
  // 사진이 주인공인 첫 화면(소개·로그인·커플·탄생)은 사진을 깔고,
  // 글과 카드가 많은 화면(blur를 주는 결산·기록·설정·친구네)은 사진 대신 종이 바탕 (반반)
  if (blur !== undefined) {
    return (
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: STAGE_W,
          height: STAGE_H,
          backgroundColor: colors.paper,
        }}
      />
    );
  }
  return (
    <>
      <Image
        source={source}
        accessibilityLabel={label}
        accessible={!!label}
        style={{ position: 'absolute', left: -46, top: 0, width: 482, height: STAGE_H }}
      />
      {children}
    </>
  );
}

// ponytail: 배경 사진의 'AI 생성' 표시는 시험 단계라 뺐다 (사용자 결정). 정식 출시 전에 AI 기본법 표시를 다시 정한다

/** 불러오는 중이면 동그라미, 실패하면 무엇이 안 됐는지와 '다시 불러오기' (오류는 막다른 길이 아니게) */
export function LoadState({ error, onRetry }: { error: string; onRetry: () => void }) {
  if (!error) return <ActivityIndicator color={colors.pink} />;
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingHorizontal: 32 }}>
      <Text
        accessibilityLiveRegion="polite"
        style={{
          textAlign: 'center',
          fontFamily: fonts.body,
          fontSize: 15,
          lineHeight: 22,
          color: colors.ink,
        }}
      >
        {error}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => ({
          height: 44,
          paddingHorizontal: 22,
          borderRadius: 999,
          backgroundColor: colors.panel,
          borderWidth: 1.5,
          borderColor: colors.lineStrong,
          boxShadow: `0 ${pressed ? 0 : 3}px 0 #D9CCB7`,
          transform: [{ translateY: pressed ? 3 : 0 }],
          justifyContent: 'center',
        })}
      >
        <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
          다시 불러오기
        </Text>
      </Pressable>
    </View>
  );
}
