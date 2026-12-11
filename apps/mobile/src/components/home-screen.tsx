import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { STAGE_H, STAGE_W, Stage } from '@/components/screen';
import { AnchorBottom, ChildPin, PlaceSpot } from '@/components/town-map';
import {
  ChildAvatar,
  Gradient,
  IconButton,
  Panel,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import {
  MAP_H,
  MAP_SCROLL0 as S0,
  MAP_W,
  coverSign,
  demoAges,
  interiorImages,
  mapImage,
  pinFor,
  placeById,
  placeEntries,
  places,
  routeAcademyToPc,
  type PlaceId,
  ZOOM,
  clamp,
  zoomFor,
} from '@/data';
import { callName, josa } from '@/lib/korean';
import { nextRoutine, routine } from '@/lib/routine';
import { colors, fonts } from '@/theme';
import type { ChildView, PlanNow, Romance } from '@/api';
import type { ExtraKind } from '@/components/scene';
import type { Look } from '@/components/kid';

// Main.dc.html: 홈 동네 지도
const ease = Easing.bezier(0.4, 0, 0.2, 1);
export const lightShadow = '0 4px 0 #D9CCB7, 0 8px 16px rgba(80,56,30,0.18)';

type Sim = 'now' | 'moving' | 'arrived';

export function StatusPill({ dot, text }: { dot: string; text: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFFDF8',
        borderRadius: 999,
        paddingVertical: 2,
        paddingHorizontal: 9,
      }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} />
      <Text style={{ fontFamily: fonts.title, fontSize: 13, color: '#7A6A7E' }}>{text}</Text>
    </View>
  );
}

function TitleRow({ dot, ring, text }: { dot: string; ring: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: dot,
          borderWidth: 2,
          borderColor: ring,
        }}
      />
      <Text style={{ fontFamily: fonts.title, fontSize: 20, color: colors.ink }}>{text}</Text>
    </View>
  );
}

const subByStage: Record<ChildView['stage'], string> = {
  INFANT: '아기예요',
  TODDLER: '유아기예요',
  SCHOOL: '초등학생',
  TEEN: '청소년',
  COLLEGE: '대학생',
  ADULT: '청년',
};

/** 2026-12-04 → 12월 4일 */
export function koDate(iso?: string | null): string {
  if (!iso) return '';
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/** 저녁 하루 요약 (기획서 일일 루프 4): 오늘 달라진 지표의 방향만 말로 */
const dayMood: Record<string, string> = {
  '기분 좋음': '기분 좋은 하루였어요.',
  '기분 보통': '무난한 하루였어요.',
  속상함: '조금 속상한 하루였어요.',
};

/** 저녁 하루 요약 (기획서 일일 루프 4): 오늘 기분과, 달라진 지표의 방향만 말로 */
function eveningSummary(c: ChildView): string {
  const mood = dayMood[c.mood[0]] ?? '';
  const diff = c.todayDiff ?? [];
  if (diff.length === 0) return `${mood} 큰 변화 없이 지나갔어요.`.trim();
  const parts = diff.map((d) => `${josa(d.stat, '이', '가')} ${d.up ? '올랐' : '내려갔'}`);
  return `${mood} ${parts.join('고 ')}어요.`.trim();
}

export function toRealChild(
  c: ChildView,
  onNextDay?: () => void,
  friendAlert = false,
  now: Date = new Date(),
): RealChild {
  const called = callName(c.name);
  const unanswered = !!c.today && !c.today.answered && c.status !== 'stopped';
  // 기획서 부재 처리: 하루 놓치면 "어제 바빴어?", 사흘 넘으면 조부모 돌봄
  const missedYesterday = c.daysAway === 2 && unanswered && !c.grandparentCare;
  const waitingFor = c.today?.waitingFor;
  const openSet = new Set(Object.keys(c.places).filter((k) => c.places[k] === 'OPEN'));
  const day = routine(c.ageYears, openSet, now);
  // 먼저 말을 걸었으면 그 일이 일어난 곳에, 아니면 하루 일과대로
  const eventPlace = (c.place in placeById ? c.place : 'home') as PlaceId;
  const resting = !!c.pausedUntil || c.status === 'stopped'; // 휴가 중이거나 성장이 멈춘 아이는 돌아다니지 않는다
  const place: PlaceId =
    c.grandparentCare || resting ? 'home' : unanswered ? eventPlace : day.place;
  const where = c.grandparentCare
    ? '할머니 댁'
    : resting
      ? '집'
      : unanswered
        ? placeById[eventPlace].short
        : day.where;
  const evening = now.getHours() >= 18;
  // 지도에 없는 곳: 어린이집·유치원은 교실, 대학교도 교실 사진, 회사는 책상이 있는 학원 사진을 빌린다
  const daycare = ['어린이집', '유치원', '대학교', '회사'].includes(day.where);
  const offRoom: PlaceId = day.where === '회사' ? 'academy' : 'school';
  return {
    name: c.name,
    look: c.look,
    temperament: c.temperament,
    daysOld: c.daysOld,
    personality: c.personality,
    path: c.path,
    placeNames: c.placeNames,
    elder: c.elder,
    asleep: !unanswered && !c.grandparentCare && !!day.asleep,
    away: c.grandparentCare,
    resting,
    // 지도에 없는 곳: 어린이집·유치원은 일과가 집 핀에 두는 시간이라 '집'과 구분한다
    offMap: c.grandparentCare || (!resting && !unanswered && daycare),
    room: !resting && !unanswered && !c.grandparentCare && daycare ? offRoom : place,
    scene:
      resting || unanswered || c.grandparentCare
        ? undefined
        : day.where === '회사'
          ? 'office'
          : day.where === '대학교'
            ? 'campus'
            : day.where === '자취방' || day.where === '자기 집'
              ? 'studio'
              : undefined,
    next: resting || c.grandparentCare ? null : nextRoutine(c.ageYears, openSet, now),
    doing: c.grandparentCare ? '할머니 댁에 있어요' : resting ? '쉬고 있어요' : day.doing,
    face: c.face ?? null,
    ageYears: c.ageYears,
    sub: subByStage[c.stage],
    place,
    title: `${where} · 태어난 지 ${c.daysOld + 1}일째`,
    text:
      c.status === 'stopped'
        ? `커플 연결이 해제돼 ${called}의 성장이 멈췄어요. ${koDate(c.deleteOn)}까지 기록을 볼 수 있어요.`
        : c.pausedUntil
          ? `휴가 중이에요. ${koDate(c.pausedUntil)}까지 ${called}도 쉬어요.`
          : c.grandparentCare
            ? `며칠 답이 없어서 ${called}는 할머니 댁에서 지내요. 다시 답하면 함께 자라요.`
            : missedYesterday
              ? `어제는 이야기를 못 했어요. ${called}가 먼저 말을 걸었으니 답해 주세요.`
              : unanswered
                ? `${called}가 먼저 말을 걸었어요. 답해 주세요.`
                : waitingFor
                  ? `${waitingFor} 답을 기다리는 중이에요. ${called}는 지금 ${day.doing}`
                  : evening
                    ? eveningSummary(c)
                    : `${called}는 지금 ${day.doing}`,
    say: missedYesterday ? '어제 바빴어?' : unanswered ? c.today!.childLine : '',
    mood: c.mood,
    unanswered,
    onNextDay,
    friendAlert,
  };
}

/** 서버에서 온 실제 아이. 없으면 디자인 데모(나이 전환·빨리 감기)로 동작한다 */
export type RealChild = {
  id?: number;
  name: string;
  look?: Look; // 홈 캐릭터 생김새
  asleep?: boolean; // 지금 자는 중 (홈 캐릭터가 잠든다)
  away?: boolean; // 할머니 댁에 가 있어 방에 없다 (조부모 돌봄)
  awayText?: string; // 방이 비었을 때 문구 (기본: 할머니 댁)
  resting?: boolean; // 휴가 중이거나 성장이 멈춰 돌아다니지 않는다
  offMap?: boolean; // 지도에 없는 곳(어린이집·유치원·할머니 댁)에 있어 지도에 핀이 없다
  scene?: ExtraKind; // 사진이 아직 없는 곳은 크레용 그림으로 (회사·대학교·자취방)
  room?: PlaceId; // 아이 방(홈)에 깔 실내 사진: 아이가 지금 있는 곳. 어린이집·유치원은 교실(school)
  next?: { where: string; doing: string; at: Date; inMin: number } | null; // 다음 일정 (일과 기준)
  doing?: string; // 지금 하는 일 (일과 기준, 홈의 '지금' 칸)
  plan?: PlanNow | null; // 일과표: 지금 다룰 일정 (알림 카드)
  romance?: Romance | null; // 성인 아이의 연애·결혼 소식
  onRomance?: (r: Romance | null) => void;
  onPlan?: (p: PlanNow | null) => void;
  temperament?: Record<string, number>; // 프로필: 기질 5축
  daysOld?: number;
  personality?: string | null; // 요즘 모습 한 줄
  path?: string | null; // 성격 경로 id (서 있는 자세에만 쓴다. 이름은 보이지 않는다)
  placeNames?: Record<string, string>; // 우리 동네 실제 장소 이름
  elder?: string | null; // 지난 판 아이의 한마디 (다음 판에서)
  onBack?: () => void; // 동네 지도를 아이 방에서 열었으면 돌아가기
  face?: string | null; // 지금 나이 얼굴 사진 (없으면 이니셜)
  ageYears: number;
  sub: string;
  place: PlaceId;
  title: string;
  text: string;
  say: string; // 오늘 아이가 먼저 한 말. 없으면 ''
  mood: string[];
  unanswered: boolean;
  onNextDay?: () => void; // 시험용: 하루 넘기기
  onGrow?: () => void; // 시험용: 다음 생일로
  friendAlert?: boolean; // 친구네와 같이 정할 공동 사건이 기다리고 있다
  walking?: { to: PlaceId; text: string }; // 일과표로 보내서 가는 중 (PRD-v2 4-3): 지도에서 집과 그곳 사이에 핀
};

function realCfg(r: RealChild) {
  const now = new Date();
  const h = now.getHours();
  return {
    age: r.ageYears,
    at: r.place,
    // 가는 중이면 집과 가는 곳의 가운데쯤에 핀을 둔다
    pt: r.walking
      ? {
          x: (pinFor('home').x + pinFor(r.walking.to).x) / 2,
          y: (pinFor('home').y + pinFor(r.walking.to).y) / 2,
        }
      : pinFor(r.place),
    say: r.say,
    title: r.walking ? r.walking.text : r.title,
    text: r.walking ? r.walking.text : r.text,
    sub: r.sub,
    time: `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`,
  };
}

export function HomeScreen({ real }: { real?: RealChild }) {
  const [demoAge, setAge] = useState(10);
  const age = real?.ageYears ?? demoAge;
  const name = real?.name ?? '하린';
  const face = real?.face ?? null;
  const called = callName(name);
  const [inside, setInside] = useState<PlaceId | null>(null);
  const [shown, setShown] = useState<PlaceId | null>(null); // 실내가 사라지는 동안에도 사진을 남긴다
  const [sim, setSim] = useState<Sim>('now');
  const [step, setStep] = useState(0);
  const [toast, setToast] = useState('');
  const mapRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const cfg = real ? realCfg(real) : demoAges.find((d) => d.age === age)!;
  const pt = sim === 'now' ? cfg.pt : routeAcademyToPc[step];
  const here: PlaceId | '' = sim === 'now' ? cfg.at : sim === 'arrived' ? 'pc' : '';
  const childHere = !!inside && inside === cfg.at && sim === 'now' && !real?.offMap;

  // 지도 확대와 실내 전환
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sc = useSharedValue(1);
  const inOpacity = useSharedValue(0);
  const inScale = useSharedValue(1.06);
  useEffect(() => {
    if (inside) {
      const z = zoomFor(placeById[inside].zoom);
      tx.value = withTiming(z.x, { duration: 550, easing: ease });
      ty.value = withTiming(z.y, { duration: 550, easing: ease });
      sc.value = withTiming(ZOOM, { duration: 550, easing: ease });
      inOpacity.value = withDelay(300, withTiming(1, { duration: 450 }));
      inScale.value = withDelay(
        300,
        withTiming(1, { duration: 900, easing: Easing.bezier(0.2, 0.7, 0.2, 1) }),
      );
    } else {
      tx.value = withTiming(0, { duration: 550, easing: ease });
      ty.value = withTiming(0, { duration: 550, easing: ease });
      sc.value = withTiming(1, { duration: 550, easing: ease });
      inOpacity.value = withTiming(0, { duration: 250 });
      inScale.value = withTiming(1.06, { duration: 250 });
    }
  }, [inside, tx, ty, sc, inOpacity, inScale]);
  const zoomStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: sc.value }],
  }));
  const interiorStyle = useAnimatedStyle(() => ({
    opacity: inOpacity.value,
    transform: [{ scale: inScale.value }],
  }));

  useEffect(
    () => () => {
      clearInterval(timer.current);
      clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = (msg: string) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(''), 1800);
  };
  const tap = (id: PlaceId) => {
    if (sim !== 'now') return;
    const p = placeById[id];
    // 편의점은 3살부터 부모와 같이 장 보러 간다 (혼자 가는 건 7살부터, PRD-v2 8-1)
    if (real && id === 'store' && age >= 3) return router.push('/shop');
    if (age < p.unlockAge) return showToast(`${p.short} · ${p.unlockAge}살부터 열려요`);
    // 아이가 있는 곳은 아이 방(홈) 그 자체다: 같은 화면으로 돌아가 아이가 돌아다니는 모습을 본다
    if (real?.onBack && !real.offMap && id === real.place) return real.onBack();
    mapRef.current?.scrollTo({ x: S0, animated: false });
    setShown(id);
    setInside(id);
  };
  const exitPlace = () => setInside(null);
  const pickAge = (a: number) => {
    clearInterval(timer.current);
    setAge(a);
    setInside(null);
    setSim('now');
    setStep(0);
  };
  const fastForward = () => {
    if (sim !== 'now' || age !== 10) return;
    setSim('moving');
    setStep(0);
    setInside(null);
    let s = 0;
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      s += 1;
      if (s >= routeAcademyToPc.length - 1) {
        clearInterval(timer.current);
        setStep(routeAcademyToPc.length - 1);
        setSim('arrived');
      } else setStep(s);
    }, 650);
  };
  const backToNow = () => pickAge(age);

  const bubbleLeft = clamp(pt.x - 85, S0 + 8, S0 + STAGE_W - 8 - 170);
  const room = shown ? placeById[shown].frame : null;

  return (
    <Stage>
      {/* 지도: 좌우로 끌어 보기 */}
      <ScrollView
        ref={mapRef}
        horizontal
        scrollEnabled={!inside}
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onLayout={() => mapRef.current?.scrollTo({ x: S0, animated: false })}
        style={{ position: 'absolute', left: 0, top: 0, width: STAGE_W, height: STAGE_H }}
      >
        <View style={{ width: MAP_W, height: MAP_H, overflow: 'hidden' }}>
          <Animated.View
            style={[{ width: MAP_W, height: MAP_H, transformOrigin: 'left top' }, zoomStyle]}
          >
            <Image
              source={mapImage}
              accessibilityLabel={`${called}네 동네 지도: 푸른마을 아파트, 햇살초등학교와 운동장, 더높은학원, 편의점, PC방, 노래방, 놀이터`}
              style={{ position: 'absolute', left: 0, top: 0, width: MAP_W, height: MAP_H }}
            />
            {/* 이미지 속 실제 편의점 상표를 가리는 가상 간판 */}
            <View
              style={{
                position: 'absolute',
                left: coverSign.x,
                top: coverSign.y,
                width: coverSign.w,
                height: coverSign.h,
                backgroundColor: '#1F6B47',
                borderRadius: 2,
                boxShadow: '0 1px 2px rgba(0,0,0,0.35)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{ fontSize: 10, fontWeight: '700', color: '#F4FFF8', letterSpacing: 0.6 }}
              >
                {coverSign.label}
              </Text>
            </View>

            {!inside && (
              <>
                {places.map((p) => (
                  <PlaceSpot
                    key={p.id}
                    place={p}
                    locked={age < p.unlockAge}
                    showLabel={age >= p.unlockAge && here !== p.id}
                    labelText={
                      p.id === 'pc' && age === 10 && sim === 'now'
                        ? 'PC방 · 16:00 약속'
                        : (real?.placeNames?.[p.id] ?? p.short)
                    }
                    onPress={() => tap(p.id)}
                  />
                ))}
                {sim === 'arrived' && (
                  <Animated.View
                    entering={FadeInDown.duration(350)}
                    style={{ position: 'absolute', left: 388, top: 440 }}
                  >
                    <ChildAvatar
                      initial="민"
                      size={34}
                      shape="circle"
                      borderWidth={2.5}
                      tone="pinFriend"
                    />
                  </Animated.View>
                )}
                {!real?.offMap && (
                  <ChildPin
                    initial={name[0]}
                    uri={face}
                    pt={pt}
                    waiting={sim === 'now'}
                    walking={sim === 'moving'}
                  />
                )}
                {sim === 'now' && cfg.say !== '' && (
                  <View
                    style={{
                      position: 'absolute',
                      left: bubbleLeft,
                      top: pt.y - 80 - 300,
                      width: 170,
                      height: 300,
                      justifyContent: 'flex-end',
                    }}
                    pointerEvents="box-none"
                  >
                    <Animated.View
                      entering={FadeInDown.duration(350)}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: 16,
                        boxShadow: '0 4px 0 #D9CCB7, 0 8px 18px rgba(80,56,30,0.24)',
                        paddingTop: 6,
                        paddingHorizontal: 10,
                        paddingBottom: 8,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}
                        >
                          {name}
                        </Text>
                        <Pressable
                          accessibilityRole="link"
                          onPress={() => router.push(real ? '/chat' : '/demo-chat')}
                        >
                          <Text
                            style={{
                              fontFamily: fonts.title,
                              fontSize: 13,
                              color: '#FFFFFF',
                              backgroundColor: colors.pink,
                              borderRadius: 999,
                              overflow: 'hidden',
                              paddingVertical: 1,
                              paddingHorizontal: 9,
                            }}
                          >
                            답하기
                          </Text>
                        </Pressable>
                      </View>
                      <Text
                        style={{
                          marginTop: 3,
                          fontFamily: fonts.title,
                          fontSize: 14,
                          lineHeight: 19.6,
                          color: colors.ink,
                        }}
                      >
                        {cfg.say}
                      </Text>
                      <View
                        style={{
                          position: 'absolute',
                          left: pt.x - bubbleLeft - 5,
                          bottom: -5,
                          width: 11,
                          height: 11,
                          backgroundColor: '#FFFFFF',
                          transform: [{ rotate: '45deg' }],
                        }}
                      />
                    </Animated.View>
                  </View>
                )}
              </>
            )}
          </Animated.View>
        </View>
      </ScrollView>

      {/* 장소 실내 */}
      <Animated.View
        pointerEvents={inside ? 'auto' : 'none'}
        accessibilityElementsHidden={!inside}
        style={[
          {
            position: 'absolute',
            left: 0,
            top: 0,
            width: STAGE_W,
            height: STAGE_H,
            overflow: 'hidden',
            backgroundColor: '#2B2118',
          },
          interiorStyle,
        ]}
      >
        {shown && room && (
          <Image
            source={interiorImages[shown]}
            accessibilityLabel={`${placeById[shown].name} 실내`}
            style={{
              position: 'absolute',
              left: room.l,
              top: room.t,
              width: room.w,
              height: room.h,
            }}
          />
        )}
        <Gradient
          colors={['rgba(20,12,4,0.38)', 'rgba(20,12,4,0)', 'rgba(20,12,4,0)', 'rgba(20,12,4,0.3)']}
          positions={[0, 0.2, 0.62, 1]}
        />
        {childHere && room && (
          <AnchorBottom x={room.mx} y={room.my} width={240}>
            <Animated.View
              entering={FadeInDown.delay(300).duration(350)}
              style={{ alignItems: 'center' }}
            >
              <Text
                style={{
                  maxWidth: 220,
                  backgroundColor: '#FFFFFF',
                  borderRadius: 16,
                  overflow: 'hidden',
                  boxShadow: '0 4px 0 #D9CCB7, 0 8px 18px rgba(80,56,30,0.24)',
                  paddingVertical: 7,
                  paddingHorizontal: 13,
                  fontFamily: fonts.title,
                  fontSize: 14,
                  lineHeight: 19.6,
                  textAlign: 'center',
                  color: colors.ink,
                }}
              >
                {cfg.say}
              </Text>
              <ChildAvatar
                initial={name[0]}
                uri={face}
                size={60}
                shape="circle"
                borderWidth={3}
                tone="pin"
                style={{ marginTop: 8, boxShadow: '0 8px 18px rgba(20,12,4,0.5)' }}
              />
              <View
                style={{
                  marginTop: 2,
                  width: 10,
                  height: 10,
                  backgroundColor: '#FFFFFF',
                  transform: [{ translateY: -8 }, { rotate: '45deg' }],
                }}
              />
              <View
                style={{
                  marginTop: -2,
                  width: 36,
                  height: 10,
                  borderRadius: 18,
                  backgroundColor: 'rgba(20,12,4,0.35)',
                }}
              />
            </Animated.View>
          </AnchorBottom>
        )}
      </Animated.View>

      {/* 위쪽 머리 */}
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
        {real?.onBack && <IconButton icon="back" label="아이 방으로" onPress={real.onBack} />}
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
          <ChildAvatar initial={name[0]} uri={face} size={36} shape="circle" border={false} />
          <View style={{ minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text
                style={{ fontFamily: fonts.title, fontSize: 18, lineHeight: 20, color: colors.ink }}
              >
                {name}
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
              {cfg.sub}
            </Text>
          </View>
        </View>
        <Text
          style={{
            fontFamily: fonts.title,
            fontSize: 16,
            color: colors.ink,
            backgroundColor: '#FFFFFF',
            boxShadow: lightShadow,
            borderRadius: 999,
            overflow: 'hidden',
            paddingVertical: 10,
            paddingHorizontal: 12,
          }}
        >
          {sim === 'now' ? cfg.time : sim === 'moving' ? '오후 4:01' : '오후 4:05'}
        </Text>
        {real?.onBack ? null : real ? (
          <>
            <IconButton icon="log" label="성장 기록" onPress={() => router.push('/timeline')} />
            <IconButton
              icon="settings"
              label="설정: 알림 시간, 휴가"
              onPress={() => router.push('/settings')}
            />
          </>
        ) : (
          <IconButton
            icon="bell"
            label="알림 1개, 담임 선생님 문자"
            badge="1"
            onPress={() => router.push('/teacher')}
          />
        )}
        {!real?.onBack && (
          // 아이 방에서 들어온 지도에는 기록·설정·결산이 이미 아이 방에 있다
          <IconButton
            icon="report"
            label="1주차 결산"
            onPress={() => router.push(real ? '/report' : '/demo-report')}
          />
        )}
      </View>

      {inside && (
        <Animated.View
          entering={FadeInDown.duration(350)}
          style={{
            position: 'absolute',
            left: 12,
            top: 70,
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <SecondaryButton
            label="동네로"
            icon="back"
            height={40}
            fontSize={16}
            onPress={exitPlace}
            style={{ paddingLeft: 8, paddingRight: 12, gap: 2 }}
          />
          <Text
            style={{
              fontFamily: fonts.title,
              fontSize: 17,
              color: '#FFFFFF',
              backgroundColor: colors.pink,
              borderRadius: 999,
              overflow: 'hidden',
              boxShadow: `0 4px 0 ${colors.pinkEdge}`,
              paddingVertical: 7,
              paddingHorizontal: 15,
            }}
          >
            {placeById[inside].name}
          </Text>
        </Animated.View>
      )}

      {toast !== '' && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: 570, alignItems: 'center' }}
        >
          <Animated.Text
            entering={FadeInDown.duration(350)}
            accessibilityLiveRegion="polite"
            style={{
              fontFamily: fonts.title,
              fontSize: 16,
              color: colors.ink,
              backgroundColor: '#FFFFFF',
              boxShadow: '0 4px 0 #D9CCB7, 0 8px 16px rgba(80,56,30,0.2)',
              borderRadius: 999,
              overflow: 'hidden',
              paddingVertical: 8,
              paddingHorizontal: 18,
            }}
          >
            {toast}
          </Animated.Text>
        </View>
      )}

      {/* 아래 정보 패널 */}
      <Panel
        accessibilityLabel={`${called} 정보`}
        style={{
          position: 'absolute',
          left: 10,
          right: 10,
          top: 626,
          bottom: 16,
          paddingTop: 12,
          paddingHorizontal: 14,
          paddingBottom: 14,
          boxShadow: `0 6px 0 ${colors.panelEdge}, 0 16px 30px rgba(80,56,30,0.22)`,
        }}
      >
        {!inside && sim === 'now' && (
          <>
            {!real && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>
                  데모 나이
                </Text>
                <View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    gap: 3,
                    backgroundColor: '#F2EADB',
                    borderRadius: 999,
                    padding: 3,
                  }}
                >
                  {demoAges.map((d) => {
                    const on = d.age === age;
                    return (
                      <Pressable
                        key={d.age}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => pickAge(d.age)}
                        style={{
                          flex: 1,
                          height: 28,
                          borderRadius: 999,
                          backgroundColor: on ? colors.pink : 'transparent',
                          boxShadow: on ? `0 2px 0 ${colors.pinkEdge}` : undefined,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: fonts.title,
                            fontSize: 14,
                            color: on ? '#FFFFFF' : colors.ink3,
                          }}
                        >
                          {d.age}살
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
            <View
              style={{
                marginTop: real ? 0 : 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <TitleRow dot={colors.pink} ring="#E5DAC8" text={cfg.title} />
              {real?.onNextDay && (
                // 개발용 하루 넘기기: 본 버튼 줄을 차지하지 않게 작은 글자 버튼으로
                <Pressable accessibilityRole="button" onPress={real.onNextDay} hitSlop={8}>
                  <Text
                    style={{
                      fontFamily: fonts.title,
                      fontSize: 12,
                      color: colors.ink3,
                      textDecorationLine: 'underline',
                    }}
                  >
                    다음 날로 (개발)
                  </Text>
                </Pressable>
              )}
            </View>
            <Text
              style={{
                marginTop: 3,
                fontFamily: fonts.body,
                fontSize: 13,
                lineHeight: 18.85,
                color: colors.ink2,
              }}
            >
              {cfg.text}
            </Text>
            <View style={{ marginTop: 5, flexDirection: 'row', gap: 6 }}>
              {(real?.mood ?? ['기분 좋음', '애착 안정', '스트레스 낮음']).map((m, i) => (
                <StatusPill key={m} dot={['#FFB58C', colors.pink, colors.mint][i]} text={m} />
              ))}
            </View>
            <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 8 }}>
              {real && (
                <SecondaryButton
                  label={real.friendAlert ? '친구네 사건' : '친구네'}
                  height={44}
                  fontSize={16}
                  onPress={() => router.push('/friends')}
                  style={[{ flex: 1 }, real.friendAlert && { backgroundColor: colors.butter }]}
                />
              )}
              {!real && age === 10 && (
                <SecondaryButton
                  label="16:00으로 빨리 감기"
                  height={44}
                  fontSize={16}
                  onPress={fastForward}
                  style={{ flex: 1 }}
                />
              )}
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push(real ? '/chat' : '/demo-chat')}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    height: 44,
                    borderRadius: 999,
                    backgroundColor: colors.pink,
                    boxShadow: `0 ${pressed ? 2 : 5}px 0 ${colors.pinkEdge}`,
                    transform: [{ translateY: pressed ? 3 : 0 }],
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  },
                ]}
              >
                <Text style={{ fontFamily: fonts.title, fontSize: 18, color: '#FFFFFF' }}>
                  대화하기
                </Text>
                {(!real || real.unanswered) && (
                  <View
                    style={{
                      minWidth: 20,
                      height: 20,
                      borderRadius: 10,
                      backgroundColor: '#FFFFFF',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontFamily: fonts.title, fontSize: 13, color: '#C2491D' }}>
                      1
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
          </>
        )}

        {inside && (
          <Animated.View entering={FadeInDown.duration(350)} style={{ flex: 1 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Text style={{ fontFamily: fonts.title, fontSize: 20, color: colors.ink }}>
                {placeById[inside].name}
              </Text>
              <Text
                style={{
                  fontFamily: fonts.title,
                  fontSize: 13,
                  color: childHere ? '#FFFFFF' : colors.ink3,
                  backgroundColor: childHere ? colors.pink : '#F2EADB',
                  borderRadius: 999,
                  overflow: 'hidden',
                  paddingVertical: 2,
                  paddingHorizontal: 10,
                }}
              >
                {childHere ? `${called} 여기 있어요` : '지금은 여기 없어요'}
              </Text>
            </View>
            <View style={{ marginTop: 8, gap: 3 }}>
              {(real
                ? [inside === cfg.at ? cfg.text : '오늘은 아직 기록이 없어요']
                : placeEntries(
                    inside,
                    demoAges.find((d) => d.age === age)!,
                  )
              ).map((t) => (
                <Text
                  key={t}
                  style={{
                    fontFamily: fonts.body,
                    fontSize: 13,
                    lineHeight: 19.5,
                    color: colors.ink2,
                  }}
                >
                  {t}
                </Text>
              ))}
            </View>
            <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 8 }}>
              <SecondaryButton
                label="동네로 나가기"
                height={44}
                fontSize={16}
                onPress={exitPlace}
                style={{ flex: 1 }}
              />
              {childHere && (
                <PrimaryButton
                  label={`${called}에게 말 걸기`}
                  height={44}
                  onPress={() => router.push(real ? '/chat' : '/demo-chat')}
                  style={{ flex: 1 }}
                />
              )}
            </View>
          </Animated.View>
        )}

        {sim === 'moving' && (
          <>
            <TitleRow dot={colors.mom} ring="#FFE8DA" text="이동 중: 학원에서 PC방으로" />
            <Text
              style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 13, color: colors.ink2 }}
            >
              수업 끝! 횡단보도를 건너 민준이를 만나러 가고 있어요.
            </Text>
          </>
        )}

        {sim === 'arrived' && (
          <>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <TitleRow dot={colors.mom} ring="#FFE8DA" text="PC방 도착" />
              <Text
                style={{
                  fontFamily: fonts.title,
                  fontSize: 13,
                  color: colors.butterInk,
                  backgroundColor: colors.butter,
                  borderRadius: 999,
                  overflow: 'hidden',
                  paddingVertical: 2,
                  paddingHorizontal: 10,
                }}
              >
                6시까지 약속
              </Text>
            </View>
            <Text
              style={{
                marginTop: 4,
                fontFamily: fonts.body,
                fontSize: 13,
                lineHeight: 18.85,
                color: colors.ink2,
              }}
            >
              16:05 민준이랑 게임을 시작했어요. 6시까지 들어올지는 하린이의 끈기와 엄마와의 약속에
              달려 있어요.
            </Text>
            <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 8 }}>
              <SecondaryButton
                label="지금으로 돌아가기"
                height={44}
                fontSize={16}
                onPress={backToNow}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="대화하기"
                height={44}
                fontSize={18}
                onPress={() => router.push(real ? '/chat' : '/demo-chat')}
                style={{ flex: 1 }}
              />
            </View>
          </>
        )}
      </Panel>
    </Stage>
  );
}
