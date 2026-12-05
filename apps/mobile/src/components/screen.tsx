import { Image, type ImageProps } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/theme';

export const STAGE_W = 390;
export const STAGE_H = 844;

// 디자인 원본(390×844) 좌표를 그대로 쓰고, 기기 화면에 맞게 통째로 줄이거나 늘린다.
// ponytail: 비율이 다른 화면에서는 위아래(또는 좌우)에 연분홍 여백이 생긴다. 화면별 반응형 배치는 실제 기기 피드백 후에.
export function Stage({ children, edge = colors.blush }: { children: ReactNode; edge?: string }) {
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
            backgroundColor: colors.blush,
            transform: [{ scale }],
          }}
        >
          {children}
          <AiMark />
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
  return (
    <>
      <Image
        source={source}
        blurRadius={blur}
        accessibilityLabel={label}
        accessible={!!label}
        style={{ position: 'absolute', left: -46, top: 0, width: 482, height: STAGE_H }}
      />
      {children}
    </>
  );
}

// 기획서 원칙: AI 생성 이미지(배경 사진)에는 오른쪽 아래에 표시를 붙인다. 모든 화면이 배경 사진을 쓰므로 Stage가 맨 위에 그린다
function AiMark() {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        right: 8,
        bottom: 2,
        paddingHorizontal: 5,
        borderRadius: 4,
        backgroundColor: 'rgba(0,0,0,0.22)',
      }}
    >
      <Text style={{ fontSize: 9, lineHeight: 13, color: 'rgba(255,255,255,0.9)' }}>
        미리부모 · AI 생성
      </Text>
    </View>
  );
}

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
          backgroundColor: '#FFFFFF',
          boxShadow: `0 ${pressed ? 1 : 4}px 0 #EBD7E1`,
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
