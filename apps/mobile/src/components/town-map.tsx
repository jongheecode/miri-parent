import { useEffect, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { ChildAvatar } from '@/components/ui';
import type { Place, Pt } from '@/data';
import { colors, fonts } from '@/theme';

// 지도 위 장소 이름표 (.g-dark 알약 + 줄 + 점). 아래 끝이 (x, y)에 닿는다
export function PlaceLabel({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x - 80,
        top: y - 80,
        width: 160,
        height: 80,
        alignItems: 'center',
        justifyContent: 'flex-end',
      }}
    >
      <Text
        style={[
          darkPill,
          {
            fontSize: 13,
            color: colors.ink,
            borderRadius: 12,
            paddingVertical: 3,
            paddingHorizontal: 10,
          },
        ]}
      >
        {text}
      </Text>
      <View style={{ width: 1.5, height: 12, backgroundColor: 'rgba(255,255,255,0.85)' }} />
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: '#FFFFFF',
          boxShadow: '0 1px 3px rgba(0,0,0,0.5)',
        }}
      />
    </View>
  );
}

export const darkPill = {
  fontFamily: fonts.title,
  backgroundColor: 'rgba(255,255,255,0.95)',
  boxShadow: '0 3px 0 rgba(110,60,90,0.16), 0 4px 10px rgba(110,60,90,0.18)',
  overflow: 'hidden',
} as const;

// 잠긴 장소를 덮는 안개. 원본은 backdrop-filter(흐림·흑백)인데 RN에 없어서 크림색 방사형 베일로 대신한다.
// ponytail: 진짜 흐림이 필요하면 expo-blur의 BlurView + 마스크로 바꾼다
function Fog({ w, h }: { w: number; h: number }) {
  const x = useSharedValue(-3);
  useEffect(() => {
    x.value = withRepeat(
      withTiming(3, { duration: 6000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: -8, top: -8, width: w + 16, height: h + 16 }, style]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="fog" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#F3EEE6" stopOpacity="0.82" />
            <Stop offset="0.52" stopColor="#F3EEE6" stopOpacity="0.78" />
            <Stop offset="0.78" stopColor="#F3EEE6" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill="url(#fog)" />
      </Svg>
    </Animated.View>
  );
}

export function PlaceSpot({
  place,
  locked,
  showLabel,
  labelText,
  onPress,
}: {
  place: Place;
  locked: boolean;
  showLabel: boolean;
  labelText: string;
  onPress: () => void;
}) {
  const { box, label, lockTag } = place;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={place.short}
        onPress={onPress}
        style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h }}
      >
        {locked && <Fog w={box.w} h={box.h} />}
      </Pressable>
      {showLabel && <PlaceLabel x={label.x} y={label.y} text={labelText} />}
      {locked && lockTag && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: box.x + lockTag.x - 50,
            top: box.y + lockTag.y - 15,
            width: 100,
            height: 30,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={[
              darkPill,
              {
                fontSize: 12,
                color: '#E0668A',
                borderRadius: 12,
                paddingVertical: 3,
                paddingHorizontal: 9,
              },
            ]}
          >
            {lockTag.text}
          </Text>
        </View>
      )}
    </>
  );
}

// 아이 위치 핀: 바닥 그림자, 기다리는 중이면 퍼지는 고리, 걷는 중이면 통통 튐
export function ChildPin({
  initial,
  uri,
  pt,
  waiting,
  walking,
}: {
  initial: string;
  uri?: string | null;
  pt: Pt;
  waiting: boolean;
  walking: boolean;
}) {
  const left = useSharedValue(pt.x - 30);
  const top = useSharedValue(pt.y - 76);
  const ring = useSharedValue(0);
  const hop = useSharedValue(0);

  useEffect(() => {
    left.value = withTiming(pt.x - 30, { duration: 600, easing: Easing.linear });
    top.value = withTiming(pt.y - 76, { duration: 600, easing: Easing.linear });
  }, [pt.x, pt.y, left, top]);
  useEffect(() => {
    ring.value = 0;
    if (waiting)
      ring.value = withRepeat(
        withTiming(1, { duration: 1800, easing: Easing.out(Easing.ease) }),
        -1,
      );
  }, [waiting, ring]);
  useEffect(() => {
    hop.value = walking
      ? withRepeat(
          withSequence(withTiming(-5, { duration: 160 }), withTiming(0, { duration: 160 })),
          -1,
        )
      : withTiming(0);
  }, [walking, hop]);

  const pos = useAnimatedStyle(() => ({ left: left.value, top: top.value }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.9 * (1 - ring.value),
    transform: [{ scale: 0.6 + 1.2 * ring.value }],
  }));
  const hopStyle = useAnimatedStyle(() => ({ transform: [{ translateY: hop.value }] }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: 60, height: 80 }, pos]}
    >
      <View
        style={{
          position: 'absolute',
          left: 16,
          top: 70,
          width: 28,
          height: 9,
          borderRadius: 14,
          backgroundColor: 'rgba(20,12,4,0.32)',
        }}
      />
      {waiting && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: 6,
              top: 66,
              width: 48,
              height: 16,
              borderRadius: 24,
              borderWidth: 2,
              borderColor: 'rgba(255,255,255,0.95)',
            },
            ringStyle,
          ]}
        />
      )}
      <Animated.View
        style={[{ position: 'absolute', left: 7, top: 6, width: 46, height: 58 }, hopStyle]}
      >
        <View
          style={{
            position: 'absolute',
            left: 18,
            top: 42,
            width: 10,
            height: 10,
            backgroundColor: '#FFFFFF',
            transform: [{ rotate: '45deg' }],
            boxShadow: '2px 2px 4px rgba(20,12,4,0.25)',
          }}
        />
        <ChildAvatar
          initial={initial}
          uri={uri}
          size={46}
          shape="circle"
          borderWidth={3}
          tone="pin"
        />
      </Animated.View>
    </Animated.View>
  );
}

// 아래 끝 가운데가 (x, y)에 닿게 놓는 상자 (CSS translate(-50%, -100%) 대신)
export function AnchorBottom({
  x,
  y,
  width,
  children,
}: {
  x: number;
  y: number;
  width: number;
  children: ReactNode;
}) {
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: x - width / 2,
        top: y - 400,
        width,
        height: 400,
        alignItems: 'center',
        justifyContent: 'flex-end',
      }}
    >
      {children}
    </View>
  );
}
