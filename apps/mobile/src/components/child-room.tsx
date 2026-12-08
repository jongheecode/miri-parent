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

import { lightShadow, StatusPill, type RealChild } from '@/components/home-screen';
import { Kid, kidAspect, type KidMood, type KidPose } from '@/components/kid';
import { Backdrop, STAGE_H, STAGE_W, Stage } from '@/components/screen';
import {
  ChildAvatar,
  IconButton,
  Panel,
  PrimaryButton,
  SecondaryButton,
  feelTap,
  withTap,
} from '@/components/ui';
import { interiorImages } from '@/data';
import { callName } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// 홈: 아이가 지금 있는 곳(실내 사진) 한가운데에서 스스로 돌아다닌다. 누르면 폴짝 뛰며 말을 건다.
// 먼저 건넨 말이 있으면 말풍선으로 띄우고, 누르면 대화로 간다. 밤에는 불이 꺼지고 잠든다.
// 동네 전체는 '동네' 버튼의 지도에서 본다. 여기서 보이는 말과 움직임은 화면 연출일 뿐 상태를 바꾸지 않는다

const FLOOR_Y = 612; // 아이 발이 닿는 높이 (패널 위)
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
          color: colors.ink3,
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
  const said = real.say !== '' ? real.say : poke;
  const now = new Date();
  const h = now.getHours();
  const time = `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`;

  return (
    <Stage>
      <Backdrop
        source={interiorImages[real.room ?? real.place]}
        label={`${real.title.split(' · ')[0]} 안`}
      >
        {/* 밤에는 불을 끈 방, 낮에는 글씨가 읽히게 위아래만 살짝 */}
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: asleep ? 'rgba(28,30,72,0.5)' : 'rgba(255,236,242,0.08)',
          }}
        />
      </Backdrop>

      {/* 위: 이름과 시계, 기록·결산·설정 */}
      <View
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          top: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <View
          style={{
            flex: 1,
            minWidth: 0,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: '#FFFFFF',
            borderRadius: 999,
            boxShadow: lightShadow,
            paddingVertical: 3,
            paddingLeft: 3,
            paddingRight: 12,
          }}
        >
          <ChildAvatar
            initial={real.name[0]}
            uri={real.face}
            size={36}
            shape="circle"
            border={false}
          />
          <View style={{ minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text
                style={{ fontFamily: fonts.title, fontSize: 18, lineHeight: 20, color: colors.ink }}
              >
                {real.name}
              </Text>
              <Text
                style={{
                  fontFamily: fonts.title,
                  fontSize: 13,
                  backgroundColor: colors.pink,
                  color: '#FFFFFF',
                  borderRadius: 999,
                  overflow: 'hidden',
                  paddingVertical: 1,
                  paddingHorizontal: 8,
                }}
              >
                {age}살
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.body, fontSize: 11, color: colors.ink2 }}
            >
              {time}
            </Text>
          </View>
        </View>
        <IconButton icon="log" label="성장 기록" onPress={() => router.push('/timeline')} />
        <IconButton icon="report" label="주간 결산" onPress={() => router.push('/report')} />
        <IconButton
          icon="settings"
          label="설정: 알림 시간, 휴가"
          onPress={() => router.push('/settings')}
        />
      </View>

      {/* 지금 있는 곳 */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 72, alignItems: 'center' }}>
        <Text
          style={{
            fontFamily: fonts.title,
            fontSize: 15,
            color: colors.ink,
            backgroundColor: 'rgba(255,255,255,0.92)',
            borderRadius: 999,
            overflow: 'hidden',
            paddingVertical: 5,
            paddingHorizontal: 14,
            boxShadow: lightShadow,
          }}
        >
          {real.title}
        </Text>
      </View>

      {/* 말풍선: 먼저 건넨 말은 누르면 대화로, 눌렀을 때 한 말은 잠깐 */}
      {said !== '' && !real.away && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(200)}
          style={[
            {
              position: 'absolute',
              left: 0,
              bottom: STAGE_H - (FLOOR_Y - kidH) + 6, // 말이 길어지면 위로 자란다
              width: 260,
            },
            bubbleStyle,
          ]}
        >
          <Pressable
            accessibilityRole={real.say ? 'button' : 'text'}
            accessibilityLabel={real.say ? `${called}가 한 말: ${real.say}. 눌러서 답하기` : said}
            onPress={real.say ? withTap(() => router.push('/chat')) : undefined}
            style={{
              alignSelf: 'center',
              maxWidth: 260,
              backgroundColor: '#FFFFFF',
              borderRadius: 22,
              paddingVertical: 10,
              paddingHorizontal: 16,
              boxShadow: '0 5px 0 #F2D5DF, 0 12px 22px rgba(110,60,90,0.2)',
            }}
          >
            <Text
              style={{
                fontFamily: fonts.hand,
                fontSize: 21,
                lineHeight: 26,
                color: colors.ink,
                textAlign: 'center',
              }}
            >
              {said}
            </Text>
            {real.say !== '' && (
              <Text
                style={{
                  marginTop: 4,
                  alignSelf: 'center',
                  fontFamily: fonts.title,
                  fontSize: 13,
                  color: '#FFFFFF',
                  backgroundColor: colors.pink,
                  borderRadius: 999,
                  overflow: 'hidden',
                  paddingVertical: 2,
                  paddingHorizontal: 10,
                }}
              >
                답하기
              </Text>
            )}
            {/* 꼬리 */}
            <View
              style={{
                position: 'absolute',
                bottom: -8,
                left: '50%',
                marginLeft: -8,
                width: 16,
                height: 16,
                backgroundColor: '#FFFFFF',
                transform: [{ rotate: '45deg' }],
              }}
            />
          </Pressable>
        </Animated.View>
      )}

      {real.away && (
        // 조부모 돌봄: 아이는 할머니 댁에 가 있어 방이 비어 있다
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
              fontFamily: fonts.hand,
              fontSize: 22,
              lineHeight: 28,
              color: colors.ink,
              backgroundColor: 'rgba(255,255,255,0.9)',
              borderRadius: 20,
              overflow: 'hidden',
              paddingVertical: 12,
              paddingHorizontal: 18,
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
            <Kid age={age} look={real.look} mood={mood} pose={pose} blink={blink} height={kidH} />
          </Pressable>
          {asleep && (
            <Text
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: -18,
                top: kidH * 0.12,
                fontFamily: fonts.hand,
                fontSize: 26,
                color: '#FFFFFF',
              }}
            >
              쿨쿨
            </Text>
          )}
        </Animated.View>
      )}

      {/* 아래: 오늘 이야기와 갈 곳 */}
      <Panel
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 14,
          paddingTop: 14,
          paddingHorizontal: 16,
          paddingBottom: 14,
          gap: 8,
        }}
      >
        <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink }}>
          {real.text}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {real.mood.map((m, i) => (
            <StatusPill key={m} dot={['#FFB58C', colors.pink, colors.mint][i]} text={m} />
          ))}
          {(real.onNextDay || real.onGrow) && (
            // 시험용: 하루 넘기기, 다음 생일로
            <View style={{ marginLeft: 'auto', flexDirection: 'row', gap: 10 }}>
              {real.onNextDay && <TestLink label="하루 넘기기" onPress={real.onNextDay} />}
              {real.onGrow && <TestLink label="한 살 올리기" onPress={real.onGrow} />}
            </View>
          )}
        </View>
        <View style={{ marginTop: 4, flexDirection: 'row', gap: 8 }}>
          <SecondaryButton
            label="동네"
            height={48}
            fontSize={16}
            onPress={() => router.push('/town')}
            style={{ flex: 1 }}
          />
          <SecondaryButton
            label={real.friendAlert ? '친구네 사건' : '친구네'}
            height={48}
            fontSize={16}
            onPress={() => router.push('/friends')}
            style={[{ flex: 1.2 }, real.friendAlert && { backgroundColor: colors.butter }]}
          />
          <PrimaryButton
            label={real.unanswered ? '답하기' : '대화하기'}
            height={48}
            fontSize={18}
            onPress={() => router.push('/chat')}
            style={{ flex: 1.4 }}
          />
        </View>
      </Panel>
    </Stage>
  );
}
