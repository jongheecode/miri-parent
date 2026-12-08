import * as Haptics from 'expo-haptics';
import { useId, type ReactNode } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colors, fonts } from '@/theme';
import { Icon, type IconName } from './icons';

type Style = StyleProp<ViewStyle>;

/** 폰이 살짝 톡 (실기기만). 선택지는 더 가벼운 선택 진동 */
export function feelTap(kind: 'light' | 'select' = 'light') {
  if (Platform.OS === 'web') return;
  const feel =
    kind === 'select'
      ? Haptics.selectionAsync()
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  feel.catch(() => {}); // 진동이 없는 기기여도 버튼은 그대로
}

/** 누르면 폰이 살짝 톡 하고 onPress */
export function withTap(onPress?: () => void, kind: 'light' | 'select' = 'light') {
  if (!onPress) return undefined;
  return () => {
    feelTap(kind);
    onPress();
  };
}

export function Panel({
  children,
  style,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: Style;
  accessibilityLabel?: string;
}) {
  return (
    <View accessibilityLabel={accessibilityLabel} style={[s.panel, style]}>
      {children}
    </View>
  );
}

type ButtonProps = {
  label: string;
  onPress?: () => void;
  height?: number;
  fontSize?: number;
  disabled?: boolean;
  icon?: IconName;
  textColor?: string;
  style?: Style;
};

export function PrimaryButton({
  label,
  onPress,
  height = 48,
  fontSize = 17,
  disabled,
  icon,
  textColor = '#FFFFFF',
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={withTap(onPress)}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn,
        { height },
        pressed && s.btnPressed,
        disabled && s.disabled,
        style,
      ]}
    >
      {icon && <Icon name={icon} size={18} strokeWidth={3} color={textColor} />}
      <Text style={[s.btnText, { fontSize, color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  height = 48,
  fontSize = 17,
  disabled,
  icon,
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={withTap(onPress)}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn2,
        { height },
        pressed && s.btn2Pressed,
        disabled && s.disabled,
        style,
      ]}
    >
      {icon && <Icon name={icon} size={18} strokeWidth={3} color={colors.ink} />}
      <Text style={[s.btn2Text, { fontSize }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  badge,
  size = 44,
  style,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  badge?: string;
  size?: number;
  style?: Style;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={withTap(onPress)}
      style={[s.icon, { width: size, height: size, borderRadius: size / 2 }, style]}
    >
      <Icon
        name={icon}
        size={icon === 'back' ? 22 : icon === 'close' ? 16 : 20}
        strokeWidth={icon === 'back' ? 2.8 : icon === 'close' ? 3 : 2.5}
      />
      {badge && (
        <View style={s.badge}>
          <Text style={s.badgeText}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Chip({
  children,
  style,
  textStyle,
}: {
  children: ReactNode;
  style?: Style;
  textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={[s.chip, style]}>
      {typeof children === 'string' ? (
        <Text style={[s.chipText, textStyle]}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

export function Choice({
  label,
  onPress,
  disabled,
  style,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: Style;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={withTap(onPress, 'select')}
      disabled={disabled}
      style={({ pressed, hovered }) => [
        s.choice,
        (pressed || hovered) && s.choiceActive,
        disabled && s.choiceDisabled,
        style,
      ]}
    >
      <Text style={[s.choiceText, disabled && { color: '#B3A6B6' }]}>{label}</Text>
    </Pressable>
  );
}

const plateTones = {
  pink: { bg: colors.pink, ink: '#FFFFFF', edge: colors.pinkEdge },
  butter: { bg: colors.butter, ink: colors.butterInk, edge: colors.butterEdge },
  mom: { bg: colors.mom, ink: '#FFFFFF', edge: '#E88A57' },
  mint: { bg: colors.mint, ink: '#FFFFFF', edge: '#5BBE9F' },
};

// Panel 안에 넣으면 위쪽 모서리에 걸린다
export function Plate({
  label,
  tone = 'pink',
  style,
  textStyle,
}: {
  label: string;
  tone?: keyof typeof plateTones;
  style?: Style;
  textStyle?: StyleProp<TextStyle>;
}) {
  const t = plateTones[tone];
  return (
    <View style={[s.plate, { backgroundColor: t.bg, boxShadow: `0 3px 0 ${t.edge}` }, style]}>
      <Text style={[s.plateText, { color: t.ink }, textStyle]}>{label}</Text>
    </View>
  );
}

// CSS linear-gradient(각도, 색들)을 SVG로. 부모 크기에 꽉 찬다
export function Gradient({
  colors: stops,
  angle = 180,
  positions,
  style,
}: {
  colors: string[];
  angle?: number;
  positions?: number[];
  style?: Style;
}) {
  const id = useId().replace(/:/g, '');
  const rad = (angle * Math.PI) / 180;
  const dx = Math.sin(rad) / 2;
  const dy = -Math.cos(rad) / 2;
  return (
    <Svg width="100%" height="100%" style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy}>
          {stops.map((c, i) => (
            <Stop
              key={i}
              offset={positions ? positions[i] : i / Math.max(1, stops.length - 1)}
              stopColor={c}
            />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

// 흰 글자에 분홍 외곽선과 아래 그림자 (.c-title). RN은 text-shadow를 하나만 그려서 겹쳐 그린다
const outline = [
  [2, 0],
  [-2, 0],
  [0, 2],
  [0, -2],
  [2, 2],
  [-2, 2],
  [2, -2],
  [-2, -2],
];
export function OutlineTitle({
  children,
  size,
  drop = 5,
  style,
}: {
  children: string;
  size: number;
  drop?: number;
  style?: Style;
}) {
  const base: TextStyle = { fontFamily: fonts.title, fontSize: size, lineHeight: size * 1.2 };
  return (
    <View style={style} accessibilityRole="header">
      <Text
        aria-hidden
        style={[base, { color: colors.pinkEdge, transform: [{ translateY: drop }] }]}
      >
        {children}
      </Text>
      {outline.map(([x, y]) => (
        <Text
          key={`${x},${y}`}
          aria-hidden
          style={[
            base,
            StyleSheet.absoluteFill,
            { color: '#FF7FA0', transform: [{ translateX: x }, { translateY: y }] },
          ]}
        >
          {children}
        </Text>
      ))}
      <Text style={[base, StyleSheet.absoluteFill, { color: '#FFFFFF' }]}>{children}</Text>
    </View>
  );
}

// 누른 것에 대한 반응으로 튀어나오는 등장 (.c-pop). 움직임 줄이기 설정이면 Reanimated가 끈다
export function Pop({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode;
  delay?: number;
  style?: Style;
}) {
  return (
    <Animated.View entering={ZoomIn.duration(350).delay(delay).springify()} style={style}>
      {children}
    </Animated.View>
  );
}

// value 0~100. mom/dad를 주면 막대 위에 엄마·아빠 위치 점을 찍는다 (아이 탄생 화면)
export function Gauge({
  value,
  color,
  height = 12,
  mom,
  dad,
  style,
}: {
  value: number;
  color: string;
  height?: number;
  mom?: number;
  dad?: number;
  style?: Style;
}) {
  const dots = mom !== undefined || dad !== undefined;
  const pct = `${Math.max(0, Math.min(100, value))}%` as const;
  return (
    <View style={[dots && { height: 26, justifyContent: 'flex-end', paddingBottom: 2 }, style]}>
      {mom !== undefined && (
        <View style={[s.dot, { left: `${mom}%`, backgroundColor: colors.mom }]} />
      )}
      {dad !== undefined && (
        <View style={[s.dot, { left: `${dad}%`, backgroundColor: colors.dad }]} />
      )}
      <View style={[s.track, { height, borderRadius: height / 2 }]}>
        <View
          style={{ width: pct, height: '100%', borderRadius: height / 2, backgroundColor: color }}
        />
      </View>
    </View>
  );
}

// 얼굴 사진(uri)이 있으면 사진, 없으면 이니셜 (부모가 사진을 안 올렸거나 사진 사용을 거둔 경우)
const avatarTones = {
  child: { colors: ['#FFE3CF', '#F7C3A0'], ink: '#B86A45', edge: '#F2D5DF', angle: 160 },
  friend: { colors: ['#D8F6EA', '#9FE0C8'], ink: '#2E8F6E', edge: '#CDEFE2', angle: 160 },
  // 지도·실내 위 아이 핀 (사진 위라 진한 색)
  pin: { colors: ['#F6DDBF', '#DDAF84'], ink: '#6A4223', edge: '', angle: 150 },
  pinFriend: { colors: ['#D8E2EC', '#A9B9CA'], ink: '#344558', edge: '', angle: 150 },
};

export function ChildAvatar({
  initial,
  size = 68,
  shape = 'rounded',
  border = true,
  borderWidth = 4,
  tone = 'child',
  uri,
  style,
}: {
  initial: string;
  uri?: string | null;
  size?: number;
  shape?: 'rounded' | 'circle';
  border?: boolean;
  borderWidth?: number;
  tone?: keyof typeof avatarTones;
  style?: Style;
}) {
  const t = avatarTones[tone];
  const radius = shape === 'circle' ? size / 2 : Math.round(size * 0.34);
  const pin = tone === 'pin' || tone === 'pinFriend';
  const shadow = !border
    ? undefined
    : pin
      ? '0 6px 14px rgba(20,12,4,0.45)'
      : `0 5px 0 ${t.edge}, 0 10px 18px rgba(110,60,90,0.2)`;
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth: border ? borderWidth : 0,
          borderColor: '#FFFFFF',
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: shadow,
        },
        style,
      ]}
    >
      <Gradient colors={t.colors} angle={t.angle} />
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }}
        />
      ) : null}
      <Text
        style={
          pin
            ? { fontSize: Math.round(size * 0.37), fontWeight: '700', color: t.ink }
            : { fontFamily: fonts.title, fontSize: Math.round(size * 0.45), color: t.ink }
        }
      >
        {uri ? '' : initial}
      </Text>
      {uri ? (
        // AI가 만든 얼굴에는 작게라도 표시를 붙인다 (기획서 'AI 생성 표시')
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: Math.max(1, Math.round(size * 0.04)),
            paddingHorizontal: 3,
            borderRadius: 3,
            backgroundColor: 'rgba(0,0,0,0.32)',
          }}
        >
          <Text
            style={{
              fontSize: Math.max(6, Math.round(size * 0.13)),
              lineHeight: Math.max(8, Math.round(size * 0.17)),
              color: 'rgba(255,255,255,0.92)',
            }}
          >
            AI
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// AI가 만든 아이 사진 (기획서: 오른쪽 아래에 '에이아기 · AI 생성'). 살짝 기운 하얀 테두리 사진
export function AiPhoto({
  uri,
  width,
  height = width,
  tilt = 0,
  label,
  style,
}: {
  uri: string;
  width: number;
  height?: number;
  tilt?: number;
  label: string;
  style?: Style;
}) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[
        {
          width,
          height,
          borderRadius: 18,
          borderWidth: 5,
          borderColor: '#FFFFFF',
          overflow: 'hidden',
          boxShadow: '0 6px 0 #F2D5DF, 0 14px 26px rgba(110,60,90,0.22)',
          transform: [{ rotate: `${tilt}deg` }],
        },
        style,
      ]}
    >
      <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          right: 5,
          bottom: 4,
          paddingHorizontal: 4,
          borderRadius: 4,
          backgroundColor: 'rgba(0,0,0,0.28)',
        }}
      >
        <Text
          numberOfLines={1}
          style={{ fontSize: 9, lineHeight: 13, color: 'rgba(255,255,255,0.92)' }}
        >
          {/* 작은 사진은 얼굴을 가리지 않게 짧게 */}
          {width < 120 ? 'AI 생성' : '에이아기 · AI 생성'}
        </Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    backgroundColor: colors.panel,
    borderRadius: 26,
    boxShadow: `0 6px 0 ${colors.panelEdge}, 0 16px 30px rgba(110,60,90,0.2)`,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.pink,
    boxShadow: `0 5px 0 ${colors.pinkEdge}`,
  },
  btnPressed: { transform: [{ translateY: 3 }], boxShadow: `0 2px 0 ${colors.pinkEdge}` },
  btnText: { fontFamily: fonts.title, color: '#FFFFFF' },
  btn2: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: colors.btn2Border,
    boxShadow: `0 4px 0 ${colors.btn2Edge}`,
  },
  btn2Pressed: { transform: [{ translateY: 3 }], boxShadow: `0 1px 0 ${colors.btn2Edge}` },
  btn2Text: { fontFamily: fonts.title, color: colors.ink },
  disabled: { opacity: 0.5 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: `0 4px 0 ${colors.btn2Edge}, 0 8px 16px rgba(110,60,90,0.18)`,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FF6F86',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.title, fontSize: 13, color: '#FFFFFF' },
  chip: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.92)',
    boxShadow: '0 3px 0 rgba(110,60,90,0.12)',
  },
  chipText: { fontFamily: fonts.title, fontSize: 15, color: colors.ink },
  choice: {
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.choiceBorder,
    backgroundColor: colors.choiceBg,
  },
  choiceActive: { backgroundColor: colors.choicePressed, borderColor: colors.pink },
  choiceDisabled: { backgroundColor: '#FAF7F9', borderColor: '#E9DDE5', borderStyle: 'dashed' },
  choiceText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 15 * 1.45, color: colors.ink },
  plate: {
    position: 'absolute',
    left: 16,
    top: -15,
    paddingVertical: 3,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  plateText: { fontFamily: fonts.title, fontSize: 15 },
  track: { backgroundColor: colors.track, overflow: 'hidden' },
  dot: { position: 'absolute', top: 1, width: 8, height: 8, marginLeft: -4, borderRadius: 4 },
});
