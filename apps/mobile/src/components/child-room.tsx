import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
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
import { phaseOf } from '@/components/scene';
import { STAGE_H, STAGE_W, Stage } from '@/components/screen';
import { interiorImages } from '@/data';
import { feelTap, withTap } from '@/components/ui';
import { callName } from '@/lib/korean';
import { colors, fonts, night, shadow } from '@/theme';

// 홈: '나무 인형의 집에 사는 종이 인형 아이'. 지붕을 연 미니어처 방(실사) 한가운데에 흰 테두리로 오려 낸 종이 인형 아이가
// 스스로 돌아다닌다. 누르면 폴짝 뛰며 말을 건다.
// 먼저 건넨 말이 있으면 말풍선으로 띄우고, 누르면 대화로 간다. 밤에는 불이 꺼지고 잠든다.
// 동네 전체는 '동네' 버튼의 지도에서 본다. 여기서 보이는 말과 움직임은 화면 연출일 뿐 상태를 바꾸지 않는다

// 그림책 장면 카드 (반반 홈 배치): 위쪽 절반 이상을 장면이 차지하고, UI는 그 아래에 모은다
const FLOOR_Y = 620; // 아이 발이 닿는 높이 (아래 띠 위, 방 바닥)
// 지붕을 연 미니어처 방 사진을 화면 전체에 깐다 (아이가 있는 곳)
const roomDay = require('../../assets/images/room/room-day.jpg');
const roomNight = require('../../assets/images/room/room-night.jpg');
const academyRoom = require('../../assets/images/room/academy.jpg');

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
          color: colors.ink2,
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
  const kidH = age <= 1 ? 200 : 230 + 90 * t;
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
      // 몸이 장면 카드 밖으로 나가지 않는 범위 (그림 너비의 가운데 절반쯤이 몸이다)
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

  // 말풍선은 아이 머리 위를 따라간다 (화면 밖으로는 안 나간다)
  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: Math.min(Math.max(x.value - 130, 12), STAGE_W - 272) }],
  }));
  const kidStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value - kidW / 2 }, { translateY: bob.value + jump.value }],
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
  const [later, setLater] = useState(false); // '조금 있다가'를 누르면 말풍선만 접는다 (대화 화면에는 남는다)
  const asking = real.say !== '' && !later; // 아이가 먼저 말을 건 상태
  const where = real.title.split(' · ')[0];
  const now = new Date();
  void phaseOf(now); // 그림 장면(Scene)은 쓰지 않지만 시각 구분은 남겨 둔다
  const roomPlace = real.room ?? real.place;
  const photo =
    roomPlace === 'home'
      ? asleep
        ? roomNight
        : roomDay
      : roomPlace === 'academy'
        ? academyRoom
        : interiorImages[roomPlace];
  // 밤 테마: 아이가 자는 동안 화면 전체가 조용한 남색으로
  const dark = asleep;
  const ink = dark ? night.ink : colors.ink;
  const ink2 = dark ? night.ink2 : colors.ink2;
  const paperRaised = dark ? night.panel : colors.panel;
  const lineC = dark ? night.line : colors.line;
  const clock = (d: Date) =>
    `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  const inText = (m: number) =>
    m < 60 ? `${m}분 뒤` : `${Math.floor(m / 60)}시간 ${m % 60 ? `${m % 60}분 ` : ''}뒤`;
  const moodWord = { happy: '신나 보여요', normal: '편안해 보여요', sad: '조금 시무룩해요' }[mood];
  const card = {
    backgroundColor: paperRaised,
    borderWidth: 1,
    borderColor: lineC,
    borderRadius: 20,
    boxShadow: dark ? '0 1px 0 #383E55, 0 8px 20px rgba(0,0,0,0.35)' : shadow.paper,
  } as const;

  return (
    <Stage edge={dark ? night.paper : colors.paper} bg={dark ? night.paper : colors.paper}>
      {/* 배경: 아이가 있는 곳의 실내 사진을 화면 전체에 */}
      <Image
        source={photo}
        accessibilityLabel={`${called}, ${age}살. ${where}에 있어요.`}
        style={{ position: 'absolute', left: -46, top: 0, width: 482, height: STAGE_H }}
      />
      <View
        style={{
          position: 'absolute',
          left: 14,
          top: 72,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          backgroundColor: paperRaised,
          borderWidth: 1,
          borderColor: lineC,
          borderRadius: 999,
          paddingVertical: 4,
          paddingHorizontal: 11,
        }}
      >
        <Icon name={asleep ? 'moon' : 'home'} size={15} color={ink} />
        <Text style={{ fontFamily: fonts.title, fontSize: 14, color: ink }}>{where}</Text>
      </View>

      {/* 위: 이름과 결산·설정 */}
      <View
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          top: 12,
          height: 52,
          gap: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            backgroundColor: paperRaised,
            borderWidth: 1,
            borderColor: lineC,
            borderRadius: 999,
            paddingVertical: 6,
            paddingHorizontal: 14,
          }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 19, color: ink }}>{real.name}</Text>
          <Text style={{ marginLeft: 6, fontFamily: fonts.title, fontSize: 15, color: ink2 }}>
            {age}살
          </Text>
        </View>
        <View style={{ flex: 1 }} />
        <TopIcon
          icon="report"
          label="이번 주 이야기"
          color={ink}
          bg={paperRaised}
          onPress={() => router.push('/report')}
        />
        <TopIcon
          icon="settings"
          label="설정"
          color={ink}
          bg={paperRaised}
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
            top: FLOOR_Y - 150,
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              textAlign: 'center',
              fontFamily: fonts.title,
              fontSize: 18,
              color: ink,
              ...card,
              overflow: 'hidden',
              paddingVertical: 12,
              paddingHorizontal: 16,
            }}
          >
            {`${called}는 할머니 댁에 가 있어요`}
          </Text>
        </View>
      )}

      {/* 아이 */}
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
            <View style={{ position: 'absolute', left: 0, top: 0 }}>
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
                right: -16,
                top: kidH * 0.05,
                fontFamily: fonts.hand,
                fontSize: 22,
                color: night.ink,
              }}
            >
              쿨쿨
            </Text>
          )}
        </Animated.View>
      )}

      {/* 아이의 말: 장면 아래쪽에 손글씨 말풍선 (먼저 건넨 말은 버터색) */}
      {(asking || poke !== '') && !real.away && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(200)}
          accessibilityLiveRegion="polite"
          style={[
            {
              position: 'absolute',
              left: 0,
              width: 260,
              bottom: STAGE_H - (FLOOR_Y - kidH) + 8,
              backgroundColor: asking ? (dark ? night.butterSoft : colors.butterSoft) : paperRaised,
              borderWidth: 1,
              borderColor: asking ? colors.butter : lineC,
              borderRadius: 20,
              paddingVertical: 10,
              paddingHorizontal: 14,
              boxShadow: shadow.paper,
            },
            bubbleStyle,
          ]}
        >
          <Text
            style={{
              fontFamily: fonts.hand,
              fontSize: age <= 7 ? 22 : 20,
              lineHeight: 28,
              color: ink,
            }}
          >
            {asking ? real.say : poke}
          </Text>
          {asking && (
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: ink2 }}>
              방금 · {where}
            </Text>
          )}
        </Animated.View>
      )}

      {/* 장면 아래: 말을 걸었으면 답하기, 아니면 지금·기분·다음 */}
      <View
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 84, // 아래 탭 위
          gap: 10,
        }}
      >
        {asking ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              onPress={withTap(() => router.push('/chat'))}
              style={({ pressed }) => ({
                flex: 1,
                height: 52,
                borderRadius: 14,
                backgroundColor: dark ? night.pink : colors.pink,
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: pressed ? 'none' : `0 3px 0 ${dark ? night.pinkEdge : colors.pinkEdge}`,
                transform: [{ translateY: pressed ? 3 : 0 }],
              })}
            >
              <Text
                style={{
                  fontFamily: fonts.title,
                  fontSize: 18,
                  color: dark ? night.onPink : '#FFF8F1',
                }}
              >
                답하기
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLater(true)}
              hitSlop={8}
              style={{ paddingHorizontal: 12, minHeight: 48, justifyContent: 'center' }}
            >
              <Text
                style={{
                  fontFamily: fonts.title,
                  fontSize: 16,
                  color: dark ? night.pink : colors.pinkInk,
                }}
              >
                조금 있다가
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={{ ...card, flexDirection: 'row', overflow: 'hidden' }}>
          <Cell k="지금" ink={ink} ink2={ink2}>
            <Text
              numberOfLines={2}
              style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: ink }}
            >
              {real.doing ?? real.text}
            </Text>
          </Cell>
          <Cell k="기분" ink={ink} ink2={ink2} border={lineC}>
            <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: ink }}>
              {moodWord}
            </Text>
          </Cell>
          <Cell k="다음" ink={ink} ink2={ink2} border={lineC}>
            {real.next && !real.away ? (
              <>
                <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: ink }}>
                  {clock(real.next.at)} {real.next.where}
                </Text>
                <Text style={{ fontFamily: fonts.body, fontSize: 12, color: ink2 }}>
                  {inText(real.next.inMin)}
                </Text>
              </>
            ) : (
              <Text style={{ fontFamily: fonts.body, fontSize: 14, color: ink2 }}>-</Text>
            )}
          </Cell>
        </View>

        {!asking && !!real.doing && real.text !== '' && !real.text.includes(real.doing) && (
          <Text
            numberOfLines={2}
            style={{
              fontFamily: fonts.body,
              fontSize: 13,
              lineHeight: 19,
              color: ink2,
              paddingHorizontal: 10,
              paddingVertical: 6,
              backgroundColor: paperRaised,
              borderRadius: 12,
              overflow: 'hidden',
            }}
          >
            {real.text}
          </Text>
        )}
        {(real.onNextDay || real.onGrow) && (
          // 시험용: 하루 넘기기, 다음 생일로
          <View
            style={{
              flexDirection: 'row',
              alignSelf: 'flex-end',
              gap: 12,
              backgroundColor: paperRaised,
              borderRadius: 999,
              paddingVertical: 4,
              paddingHorizontal: 12,
            }}
          >
            {real.onNextDay && <TestLink label="하루 넘기기" onPress={real.onNextDay} />}
            {real.onGrow && <TestLink label="한 살 올리기" onPress={real.onGrow} />}
          </View>
        )}
      </View>

      {/* 아래 탭 (반반: 아이 · 대화 · 친구네 · 동네 · 기록) */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: 'row',
          backgroundColor: paperRaised,
          borderTopWidth: 1,
          borderTopColor: lineC,
          paddingTop: 6,
          paddingBottom: 14,
          paddingHorizontal: 6,
        }}
      >
        <Tab
          icon="home"
          label={real.name}
          on
          ink={ink}
          ink2={ink2}
          dark={dark}
          onPress={() => {}}
        />
        <Tab
          icon="chat"
          label="대화"
          dot={real.unanswered}
          ink={ink}
          ink2={ink2}
          dark={dark}
          onPress={() => router.push('/chat')}
        />
        <Tab
          icon="people"
          label="친구네"
          dot={real.friendAlert}
          ink={ink}
          ink2={ink2}
          dark={dark}
          onPress={() => router.push('/friends')}
        />
        <Tab
          icon="map"
          label="동네"
          ink={ink}
          ink2={ink2}
          dark={dark}
          onPress={() => router.push('/town')}
        />
        <Tab
          icon="book"
          label="기록"
          ink={ink}
          ink2={ink2}
          dark={dark}
          onPress={() => router.push('/timeline')}
        />
      </View>
    </Stage>
  );
}

function TopIcon({
  icon,
  label,
  color,
  bg,
  onPress,
}: {
  icon: IconName;
  label: string;
  color: string;
  bg: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={withTap(onPress)}
      style={{
        width: 46,
        height: 46,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 23,
        backgroundColor: bg,
        boxShadow: shadow.paper,
      }}
    >
      <Icon name={icon} size={22} color={color} strokeWidth={2} />
    </Pressable>
  );
}

function Cell({
  k,
  ink2,
  border,
  children,
}: {
  k: string;
  ink: string;
  ink2: string;
  border?: string;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        paddingTop: 10,
        paddingBottom: 12,
        paddingHorizontal: 12,
        gap: 2,
        borderLeftWidth: border ? 1 : 0,
        borderLeftColor: border,
      }}
    >
      <Text style={{ fontFamily: fonts.title, fontSize: 13, lineHeight: 18, color: ink2 }}>
        {k}
      </Text>
      {children}
    </View>
  );
}

/** 아래 탭: 지금 화면은 감색 알약 배경 */
function Tab({
  icon,
  label,
  on,
  dot,
  ink2,
  dark,
  onPress,
}: {
  icon: IconName;
  label: string;
  on?: boolean;
  dot?: boolean;
  ink: string;
  ink2: string;
  dark: boolean;
  onPress: () => void;
}) {
  const active = dark ? night.pink : colors.pinkInk;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={dot ? `${label}, 새 소식 있음` : label}
      onPress={on ? undefined : withTap(onPress)}
      style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      <View
        style={{
          width: 52,
          height: 28,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: on ? (dark ? '#4A2B20' : colors.persimmonSoft) : 'transparent',
        }}
      >
        <Icon name={icon} size={22} color={on ? active : ink2} strokeWidth={2} />
        {dot && (
          <View
            style={{
              position: 'absolute',
              top: 1,
              right: 10,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: colors.butter,
              borderWidth: 1.5,
              borderColor: dark ? night.panel : colors.panel,
            }}
          />
        )}
      </View>
      <Text
        numberOfLines={1}
        style={{ fontFamily: fonts.title, fontSize: 13, lineHeight: 18, color: on ? active : ink2 }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
