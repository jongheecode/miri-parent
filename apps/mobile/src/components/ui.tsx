import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colors, fonts } from '@/theme';
import { Icon, type IconName } from './icons';

type Style = StyleProp<ViewStyle>;

export function Panel({ children, style }: { children: ReactNode; style?: Style }) {
  return <View style={[s.panel, style]}>{children}</View>;
}

type ButtonProps = {
  label: string;
  onPress?: () => void;
  height?: number;
  fontSize?: number;
  disabled?: boolean;
  style?: Style;
};

export function PrimaryButton({
  label,
  onPress,
  height = 48,
  fontSize = 17,
  disabled,
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn,
        { height },
        pressed && s.btnPressed,
        disabled && s.disabled,
        style,
      ]}
    >
      <Text style={[s.btnText, { fontSize }]}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  height = 48,
  fontSize = 17,
  disabled,
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn2,
        { height },
        pressed && s.btn2Pressed,
        disabled && s.disabled,
        style,
      ]}
    >
      <Text style={[s.btn2Text, { fontSize }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  style,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  style?: Style;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[s.icon, style]}
    >
      <Icon name={icon} size={icon === 'back' ? 22 : 20} />
    </Pressable>
  );
}

export function Chip({ children, style }: { children: ReactNode; style?: Style }) {
  return (
    <View style={[s.chip, style]}>
      {typeof children === 'string' ? <Text style={s.chipText}>{children}</Text> : children}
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
      onPress={onPress}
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
};

// Panel 안에 넣으면 위쪽 모서리에 걸린다
export function Plate({ label, tone = 'pink' }: { label: string; tone?: keyof typeof plateTones }) {
  const t = plateTones[tone];
  return (
    <View style={[s.plate, { backgroundColor: t.bg, boxShadow: `0 3px 0 ${t.edge}` }]}>
      <Text style={[s.plateText, { color: t.ink }]}>{label}</Text>
    </View>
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

// 지금은 이니셜. 나중에 AI 실사 얼굴 이미지로 바꾼다
export function ChildAvatar({
  initial,
  size = 68,
  shape = 'rounded',
  border = true,
}: {
  initial: string;
  size?: number;
  shape?: 'rounded' | 'circle';
  border?: boolean;
}) {
  const radius = shape === 'circle' ? size / 2 : Math.round(size * 0.34);
  const bw = border ? 4 : 0;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        borderWidth: bw,
        borderColor: '#FFFFFF',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: border ? '0 5px 0 #F2D5DF, 0 10px 18px rgba(110,60,90,0.2)' : undefined,
      }}
    >
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          {/* CSS linear-gradient(160deg, #FFE3CF, #F7C3A0) */}
          <LinearGradient id="avatar" x1="0.33" y1="0" x2="0.67" y2="1">
            <Stop offset="0" stopColor="#FFE3CF" />
            <Stop offset="1" stopColor="#F7C3A0" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#avatar)" />
      </Svg>
      <Text
        style={{ fontFamily: fonts.title, fontSize: Math.round(size * 0.45), color: '#B86A45' }}
      >
        {initial}
      </Text>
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
