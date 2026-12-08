import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { RealChild } from '@/components/home-screen';
import { Icon, type IconName } from '@/components/icons';
import { Kid, kidAspect, type KidMood, type KidPose } from '@/components/kid';
import { Backdrop, STAGE_H, STAGE_W, Stage } from '@/components/screen';
import { feelTap, withTap } from '@/components/ui';
import { interiorImages } from '@/data';
import { callName } from '@/lib/korean';
import { fonts } from '@/theme';

// 홈: '나무 인형의 집에 사는 종이 인형 아이'. 지붕을 연 미니어처 방(실사) 한가운데에 흰 테두리로 오려 낸 종이 인형 아이가
// 스스로 돌아다닌다. 누르면 폴짝 뛰며 말을 건다.
// 먼저 건넨 말이 있으면 말풍선으로 띄우고, 누르면 대화로 간다. 밤에는 불이 꺼지고 잠든다.
// 동네 전체는 '동네' 버튼의 지도에서 본다. 여기서 보이는 말과 움직임은 화면 연출일 뿐 상태를 바꾸지 않는다

const FLOOR_Y = 600; // 아이 발이 닿는 높이 (아래 일정 칸 위, 인형의 집 바닥)

// 방 안 재료에서 고른 색: 뜨개 남색, 겨자 실, 리넨, 종이, 호두나무
const room = {
  navy: '#2D4F7C',
  navyEdge: '#1D3557',
  mustard: '#E3A82B',
  linen: '#ECE6DC',
  paper: '#FFFDF9',
  walnut: '#2B241E',
  walnut2: '#6B5E52',
  line: '#E4D9C7',
  edge: '#CDBEA6',
};
const roomDay = require('../../assets/images/room/room-day.jpg');
const roomNight = require('../../assets/images/room/room-night.jpg');
const academy = require('../../assets/images/room/academy.jpg');
const CENTER = STAGE_W / 2;

// 눌렀을 때 하는 말 (나이대·기분별). 화면 연출이라 규칙 엔진과 상관없다
const pokes: Record<'baby' | 'kid' | 'teen', Record<KidMood, string[]>> = {
  baby: {
    happy: ['까르르!', '헤헤…', '바바바!', '꺄아!'],
    normal: ['우?', '바바…', '헤에…'],
    sad: ['으앙…', '흐엥…', '우우…'],
  },
  kid: {
    happy: ['간지러워!', '헤헤, 왜 불러?', '나 오늘 기분 좋아!', '놀자 놀자!'],
    normal: ['응? 왜?', '뭐 해?', '심심해…'],
    sad: ['나 좀 속상해…', '안아 줘…', '오늘은 별로야…'],
  },
  teen: {
    happy: ['아 왜~ 간지럽다고', '오늘 괜찮았어', '뭐야, 웃기네'],
    normal: ['…응?', '왜 불러?', '나 지금 좀 바빠'],
    sad: ['그냥 좀 혼자 있고 싶어', '…아무것도 아니야', '오늘 좀 그래'],
  },
};

function moodOf(mood: string[]): KidMood {
  if (mood.includes('기분 좋음')) return 'happy';
  if (mood.includes('속상함')) return 'sad';
  return 'normal';
}

function TestLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="시험용" onPress={onPress} hitSlop={6}>
      <Text
        style={{
          fontFamily: fonts.title,
          fontSize: 13,
          color: room.walnut2,
          textDecorationLine: 'underline',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ChildRoom({ real }: { real: RealChild }) {
  const called = callName(real.name);
  const age = real.ageYears;
  const t = Math.min(age, 17) / 17;
  // 화면 가운데를 채우는 크기 (아기는 앉아 있어 낮고, 자랄수록 크다). 너비는 그림 비율대로 대략
  const kidH = age <= 1 ? 230 : 260 + 110 * t;
  const kidW = kidH * kidAspect(age);
  const mood = moodOf(real.mood);
  const asleep = !!real.asleep;
  const reduced = useReducedMotion();
  const group = age <= 1 ? 'baby' : age >= 13 ? 'teen' : 'kid';

  const [facing, setFacing] = useState<1 | -1>(1);
  const [walking, setWalking] = useState(false);
  const [step, setStep] = useState(false);
  const [blink, setBlink] = useState(false);
  const [cheer, setCheer] = useState(false);
  const [poke, setPoke] = useState('');
  const pokeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pokeCount = useRef(0);

  const x = useSharedValue(CENTER);
  const bob = useSharedValue(0);
  const jump = useSharedValue(0);

  // 숨쉬듯 살짝 오르내린다
  useEffect(() => {
    if (reduced) return;
    bob.value = withRepeat(
      withSequence(
        withTiming(asleep ? -1.5 : -3, { duration: asleep ? 1400 : 800 }),
        withTiming(0, { duration: asleep ? 1400 : 800 }),
      ),
      -1,
    );
  }, [asleep, reduced, bob]);

  // 눈 깜빡임
  useEffect(() => {
    if (asleep) return;
    let open: ReturnType<typeof setTimeout>;
    const id = setInterval(() => {
      setBlink(true);
      open = setTimeout(() => setBlink(false), 140);
    }, 3600);
    return () => {
      clearInterval(id);
      clearTimeout(open);
    };
  }, [asleep]);

  // 말을 걸어 둔 날, 잠든 밤, 쉬는 중에는 가운데에 머문다
  const stay = asleep || !!real.say || reduced || !!real.resting;

  // 걷는 동안 다리를 번갈아 (머무는 동안에는 멈춘다)
  const moving = walking && !stay;
  useEffect(() => {
    if (!moving) return;
    const id = setInterval(() => setStep((s) => !s), 190);
    return () => clearInterval(id);
  }, [moving]);

  // 혼자 돌아다니기: 잠깐 쉬었다가 바닥 위 아무 곳으로 걸어간다.
  // 말을 걸어 둔 날과 잠든 밤에는 가운데에 머문다
  useEffect(() => {
    if (stay) {
      x.value = withTiming(CENTER, { duration: reduced ? 0 : 600 });
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const done = () => alive && setWalking(false);
    const wander = () => {
      if (!alive) return;
      // 몸이 화면 밖으로 나가지 않는 범위 (그림 너비의 가운데 절반쯤이 몸이다)
      const margin = kidW * 0.3 + 16;
      const target = margin + Math.random() * (STAGE_W - margin * 2);
      const dist = Math.abs(target - x.value);
      const ms = dist * (age <= 1 ? 26 : 14);
      setFacing(target >= x.value ? 1 : -1);
      setWalking(true);
      // 중간에 멈춰도(밤이 되거나 말을 걸면) 걷기를 끝낸 것으로 친다
      x.value = withTiming(target, { duration: ms, easing: Easing.linear }, () => {
        runOnJS(done)();
      });
      timer = setTimeout(wander, ms + 1800 + Math.random() * 3200);
    };
    timer = setTimeout(wander, 1200);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [stay, age, reduced, x, kidW]);

  const kidStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value - kidW / 2 }, { translateY: bob.value + jump.value }],
  }));
  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: Math.min(Math.max(x.value - 130, 12), STAGE_W - 272) }],
  }));

  const onPoke = () => {
    feelTap();
    if (asleep) {
      setPoke('쿨… 쿨…');
    } else {
      const lines = pokes[group][mood];
      pokeCount.current += 1;
      setPoke(lines[pokeCount.current % lines.length]); // 누를 때마다 다음 말
      setCheer(mood !== 'sad');
      jump.value = withSequence(
        withTiming(-34, { duration: 170, easing: Easing.out(Easing.quad) }),
        withSpring(0, { damping: 9, stiffness: 180 }),
      );
    }
    clearTimeout(pokeTimer.current);
    pokeTimer.current = setTimeout(() => {
      setPoke('');
      setCheer(false);
    }, 2200);
  };
  useEffect(() => () => clearTimeout(pokeTimer.current), []);

  const pose: KidPose = asleep
    ? 'sleep'
    : cheer
      ? 'cheer'
      : moving
        ? step
          ? 'stepA'
          : 'stepB'
        : 'stand';
  const [later, setLater] = useState(false); // '나중에'를 누르면 말풍선만 접는다 (대화 화면에는 남는다)
  const said = real.say !== '' && !later ? real.say : poke;
  const isSay = real.say !== '' && !later && said === real.say;
  const where = real.title.split(' · ')[0];
  const roomPlace = real.room ?? real.place;
  const photo =
    roomPlace === 'home'
      ? asleep
        ? roomNight
        : roomDay
      : roomPlace === 'academy'
        ? academy
        : interiorImages[roomPlace];
  const clock = (d: Date) =>
    `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  const inText = (m: number) =>
    m < 60 ? `${m}분 뒤` : `${Math.floor(m / 60)}시간 ${m % 60 ? `${m % 60}분 ` : ''}뒤`;

  return (
    <Stage edge={room.linen}>
      <Backdrop source={photo} label={`${where} 안`} />

      {/* 위: 이름표(종이 꼬리표)와 결산·설정 */}
      <View
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          top: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            gap: 6,
            backgroundColor: room.paper,
            borderRadius: 10,
            paddingVertical: 6,
            paddingHorizontal: 12,
            borderWidth: 1.5,
            borderColor: room.line,
            transform: [{ rotate: '-1.5deg' }],
            boxShadow: `0 3px 0 ${room.edge}`,
          }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 18, color: room.walnut }}>
            {real.name}
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: room.walnut2 }}>{age}살</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Peg icon="report" label="주간 결산" onPress={() => router.push('/report')} />
        <Peg
          icon="settings"
          label="설정: 알림 시간, 휴가"
          onPress={() => router.push('/settings')}
        />
      </View>

      {/* 할머니 댁: 방이 비어 있다 */}
      {real.away && (
        <View
          style={{
            position: 'absolute',
            left: 40,
            right: 40,
            top: FLOOR_Y - 170,
            alignItems: 'center',
          }}
        >
          <Note text={`${called}는 할머니 댁에 가 있어요`} />
        </View>
      )}

      {/* 말풍선: 아이 글씨. 먼저 건넨 말이면 [답하기][나중에] */}
      {said !== '' && !real.away && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(200)}
          style={[
            { position: 'absolute', left: 0, bottom: STAGE_H - (FLOOR_Y - kidH) + 6, width: 260 },
            bubbleStyle,
          ]}
        >
          <View
            accessibilityLiveRegion="polite"
            style={{
              alignSelf: 'center',
              maxWidth: 260,
              backgroundColor: room.paper,
              borderRadius: 18,
              borderWidth: 1.5,
              borderColor: room.line,
              paddingTop: 10,
              paddingBottom: isSay ? 10 : 8,
              paddingHorizontal: 16,
              boxShadow: `0 4px 0 ${room.edge}`,
            }}
          >
            <Text
              style={{
                fontFamily: fonts.kid,
                fontSize: 24,
                lineHeight: 28,
                color: room.walnut,
                textAlign: 'center',
              }}
            >
              {said}
            </Text>
            {isSay && (
              <View
                style={{ marginTop: 8, flexDirection: 'row', gap: 6, justifyContent: 'center' }}
              >
                <Block label="답하기" primary small onPress={() => router.push('/chat')} />
                <Block label="나중에" small onPress={() => setLater(true)} />
              </View>
            )}
            <View
              style={{
                position: 'absolute',
                bottom: -7,
                left: '50%',
                marginLeft: -7,
                width: 14,
                height: 14,
                backgroundColor: room.paper,
                borderRightWidth: 1.5,
                borderBottomWidth: 1.5,
                borderColor: room.line,
                transform: [{ rotate: '45deg' }],
              }}
            />
          </View>
        </Animated.View>
      )}

      {/* 아이: 흰 오림 테두리를 깐 종이 인형 */}
      {!real.away && (
        <Animated.View
          style={[
            { position: 'absolute', left: 0, top: FLOOR_Y - kidH, width: kidW, height: kidH },
            kidStyle,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${called} 쓰다듬기`}
            onPress={onPoke}
            style={{ transform: [{ scaleX: facing }] }}
          >
            <View
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                filter: 'drop-shadow(0px 6px 6px rgba(43,36,30,0.28))',
              }}
            >
              <Kid age={age} look={real.look} pose={pose} height={kidH} paper />
            </View>
            <View style={{ position: 'relative' }}>
              <Kid age={age} look={real.look} mood={mood} pose={pose} blink={blink} height={kidH} />
            </View>
          </Pressable>
          {asleep && (
            <Text
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: -14,
                top: kidH * 0.1,
                fontFamily: fonts.kid,
                fontSize: 26,
                color: room.paper,
              }}
            >
              쿨쿨
            </Text>
          )}
        </Animated.View>
      )}

      {/* 아래: 지금과 다음 일정(종이 쪽지), 그 아래 나무 블록 탭 */}
      <View style={{ position: 'absolute', left: 14, right: 14, bottom: 16, gap: 10 }}>
        <View
          style={{
            backgroundColor: room.paper,
            borderRadius: 16,
            borderWidth: 1.5,
            borderColor: room.line,
            paddingVertical: 12,
            paddingHorizontal: 14,
            boxShadow: `0 4px 0 ${room.edge}`,
            gap: 8,
          }}
        >
          <Text
            style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: room.walnut }}
          >
            {real.text}
          </Text>
          {real.next && !real.away && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                borderTopWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: room.line,
                paddingTop: 8,
              }}
            >
              <Text
                style={{ fontFamily: fonts.title, fontSize: 30, lineHeight: 34, color: room.navy }}
              >
                {clock(real.next.at)}
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.title, fontSize: 16, color: room.walnut }}>
                  {real.next.where}
                </Text>
                <Text style={{ fontFamily: fonts.body, fontSize: 12, color: room.walnut2 }}>
                  {inText(real.next.inMin)} · {real.next.doing}
                </Text>
              </View>
            </View>
          )}
          {(real.onNextDay || real.onGrow) && (
            // 시험용: 하루 넘기기, 다음 생일로
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }}>
              {real.onNextDay && <TestLink label="하루 넘기기" onPress={real.onNextDay} />}
              {real.onGrow && <TestLink label="한 살 올리기" onPress={real.onGrow} />}
            </View>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tab icon="map" label="동네" tilt={-1.2} onPress={() => router.push('/town')} />
          <Tab
            icon="people"
            label="친구네"
            tilt={0.8}
            dot={real.friendAlert}
            onPress={() => router.push('/friends')}
          />
          <Tab
            icon="chat"
            label="대화"
            tilt={-0.6}
            dot={real.unanswered}
            onPress={() => router.push('/chat')}
          />
          <Tab icon="log" label="기록" tilt={1.1} onPress={() => router.push('/timeline')} />
        </View>
      </View>
    </Stage>
  );
}

/** 위쪽 둥근 나무 못 같은 아이콘 버튼 */
function Peg({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={withTap(onPress)}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: room.paper,
        borderWidth: 1.5,
        borderColor: room.line,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: pressed ? `0 1px 0 ${room.edge}` : `0 3px 0 ${room.edge}`,
        transform: [{ translateY: pressed ? 2 : 0 }],
      })}
    >
      <Icon name={icon} size={22} color={room.walnut} />
    </Pressable>
  );
}

/** 아래 탭: 살짝씩 다르게 기운 나무 블록. 누르면 쏙 들어간다 */
function Tab({
  icon,
  label,
  tilt,
  dot,
  onPress,
}: {
  icon: IconName;
  label: string;
  tilt: number;
  dot?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dot ? `${label}, 새 소식 있음` : label}
      onPress={withTap(onPress)}
      style={({ pressed }) => ({
        flex: 1,
        height: 64,
        borderRadius: 12,
        backgroundColor: room.paper,
        borderWidth: 1.5,
        borderColor: room.line,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        boxShadow: pressed ? `0 1px 0 ${room.edge}` : `0 5px 0 ${room.edge}`,
        transform: [{ translateY: pressed ? 4 : 0 }, { rotate: `${tilt}deg` }],
      })}
    >
      <Icon name={icon} size={22} color={room.navy} />
      <Text style={{ fontFamily: fonts.title, fontSize: 14, color: room.walnut }}>{label}</Text>
      {dot && (
        <View
          style={{
            position: 'absolute',
            top: 7,
            right: 9,
            width: 9,
            height: 9,
            borderRadius: 5,
            backgroundColor: room.mustard,
            borderWidth: 1.5,
            borderColor: room.paper,
          }}
        />
      )}
    </Pressable>
  );
}

/** 말풍선 안 작은 블록 버튼 (주 버튼은 남색, 나머지는 종이) */
function Block({
  label,
  primary,
  small,
  onPress,
}: {
  label: string;
  primary?: boolean;
  small?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={withTap(onPress)}
      style={({ pressed }) => ({
        height: small ? 36 : 52,
        paddingHorizontal: small ? 14 : 20,
        borderRadius: 10,
        backgroundColor: primary ? room.navy : room.paper,
        borderWidth: primary ? 0 : 1.5,
        borderColor: room.line,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: pressed ? 'none' : `0 3px 0 ${primary ? room.navyEdge : room.edge}`,
        transform: [{ translateY: pressed ? 3 : 0 }],
      })}
    >
      <Text
        style={{ fontFamily: fonts.title, fontSize: 15, color: primary ? '#FFFFFF' : room.walnut }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** 빈 방에 놓인 손글씨 쪽지 */
function Note({ text }: { text: string }) {
  return (
    <Text
      style={{
        textAlign: 'center',
        fontFamily: fonts.kid,
        fontSize: 24,
        lineHeight: 30,
        color: room.walnut,
        backgroundColor: room.paper,
        borderRadius: 6,
        overflow: 'hidden',
        paddingVertical: 12,
        paddingHorizontal: 18,
        transform: [{ rotate: '-2deg' }],
        boxShadow: `0 4px 0 ${room.edge}`,
      }}
    >
      {text}
    </Text>
  );
}
