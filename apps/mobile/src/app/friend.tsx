import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Backdrop, Stage } from '@/components/screen';
import {
  ChildAvatar,
  Chip,
  Choice,
  Gauge,
  Gradient,
  IconButton,
  Panel,
  Plate,
  Pop,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { coopOurs, coopOutcome, coopStats, coopTheirs, interiorImages, parentMsgs } from '@/data';
import { colors, fonts } from '@/theme';

// Friend.dc.html (V2 기능의 화면 목업)
const body = { fontFamily: fonts.body, color: colors.ink } as const;
const panelShadow = `0 6px 0 ${colors.panelEdge}, 0 16px 30px rgba(110,60,90,0.16)`;

function WaitDot({ delay }: { delay: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(
      delay,
      withRepeat(
        withSequence(withTiming(-3, { duration: 275 }), withTiming(0, { duration: 275 })),
        -1,
      ),
    );
  }, [y, delay]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View
      style={[{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.mintInk }, style]}
    />
  );
}

function BondBar({ value }: { value: number }) {
  const w = useSharedValue(value);
  useEffect(() => {
    w.value = withTiming(value, { duration: 600 });
  }, [value, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View
      style={{
        flex: 1,
        height: 14,
        borderRadius: 7,
        backgroundColor: '#FFFFFF',
        borderWidth: 2,
        borderColor: '#FFE0EA',
        overflow: 'hidden',
      }}
    >
      <Animated.View style={[{ height: '100%', borderRadius: 7, overflow: 'hidden' }, style]}>
        <Gradient colors={['#FF9EB7', '#7FD8BE']} angle={90} />
      </Animated.View>
    </View>
  );
}

type Step = 'choose' | 'wait' | 'reveal';

export default function Friend() {
  const [step, setStep] = useState<Step>('choose');
  const [ours, setOurs] = useState(-1);
  const [theirs, setTheirs] = useState(0);
  const [invite, setInvite] = useState<'open' | 'yes' | 'no'>('open');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const out = step === 'reveal' && ours >= 0 ? coopOutcome(ours, theirs) : null;
  const bond = out ? out.bond : 58;

  const reset = () => {
    clearTimeout(timer.current);
    setStep('choose');
    setOurs(-1);
    setTheirs(0);
    setInvite('open');
  };

  return (
    <Stage>
      <Backdrop source={interiorImages.park} blur={5}>
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(255,236,242,0.62)',
          }}
        />
      </Backdrop>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 44 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <IconButton
            icon="back"
            label="동네 지도로 돌아가기"
            onPress={() => router.dismissTo('/home')}
          />
          <Chip>도윤이네와 함께</Chip>
          <Chip style={{ marginLeft: 'auto', paddingHorizontal: 13 }} textStyle={{ fontSize: 14 }}>
            4학년 2반 같은 반
          </Chip>
        </View>

        <View
          style={{
            marginTop: 20,
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'center',
            gap: 12,
          }}
        >
          {(
            [
              ['하', '하린이네', '우리 집', 'child'],
              null,
              ['도', '도윤이네', '친구 집', 'friend'],
            ] as const
          ).map((f, i) =>
            f ? (
              <View key={f[1]} style={{ width: 104, alignItems: 'center' }}>
                <ChildAvatar initial={f[0]} size={68} tone={f[3]} style={{ borderRadius: 24 }} />
                <Text
                  style={{ marginTop: 8, fontFamily: fonts.title, fontSize: 17, color: colors.ink }}
                >
                  {f[1]}
                </Text>
                <Text style={[body, { fontSize: 12, color: colors.ink2 }]}>{f[2]}</Text>
              </View>
            ) : (
              <View key={i} style={{ marginTop: 20, alignItems: 'center', gap: 6 }}>
                <Text
                  style={{
                    fontFamily: fonts.title,
                    fontSize: 14,
                    color: '#FFFFFF',
                    backgroundColor: colors.pink,
                    borderRadius: 999,
                    overflow: 'hidden',
                    paddingVertical: 3,
                    paddingHorizontal: 12,
                    boxShadow: `0 3px 0 ${colors.pinkEdge}`,
                  }}
                >
                  우정 {bond >= 70 ? 4 : 3}단계
                </Text>
                <View
                  style={{
                    width: 84,
                    borderTopWidth: 3,
                    borderStyle: 'dashed',
                    borderColor: '#FFC2D2',
                  }}
                />
              </View>
            ),
          )}
        </View>
        <View
          style={{
            marginTop: 14,
            marginHorizontal: 8,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink2 }}>
            단짝까지
          </Text>
          <BondBar value={bond} />
          <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}>
            {bond >= 70 ? '1칸 남음' : '2칸 남음'}
          </Text>
        </View>

        <Panel
          style={{
            marginTop: 30,
            paddingTop: 24,
            paddingHorizontal: 16,
            paddingBottom: 18,
            boxShadow: panelShadow,
          }}
        >
          <Plate label="두 집 공동 사건" tone="butter" />
          <Text
            accessibilityRole="header"
            style={{ fontFamily: fonts.title, fontSize: 22, color: colors.ink }}
          >
            점심시간 다툼, 그 다음 이야기
          </Text>
          <Text
            style={[body, { marginTop: 6, fontSize: 14, lineHeight: 21.7, color: colors.ink2 }]}
          >
            두 집이 각자 아이와 이야기한 뒤 하나씩 골라요. 두 집의 선택을 합쳐서 아이들 사이가
            정해져요.
          </Text>

          {step === 'choose' && (
            <>
              <Text
                style={{
                  marginTop: 16,
                  marginBottom: 8,
                  marginLeft: 2,
                  fontFamily: fonts.title,
                  fontSize: 17,
                  color: colors.pinkInk,
                }}
              >
                우리 집은 어떻게 할까요?
              </Text>
              <View style={{ gap: 8 }}>
                {coopOurs.map((o, i) => (
                  <Choice
                    key={o.label}
                    label={o.label}
                    onPress={() => {
                      setOurs(i);
                      setStep('wait');
                      clearTimeout(timer.current);
                      timer.current = setTimeout(() => setStep('reveal'), 1600);
                    }}
                  />
                ))}
              </View>
            </>
          )}

          {step === 'wait' && (
            <Pop style={{ marginTop: 16 }}>
              <View
                style={{
                  borderRadius: 18,
                  backgroundColor: '#FFF0F4',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                }}
              >
                <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}>
                  우리 집 선택
                </Text>
                <Text style={[body, { marginTop: 2, fontSize: 15, lineHeight: 21.75 }]}>
                  {coopOurs[ours].label}
                </Text>
              </View>
            </Pop>
          )}

          {step !== 'reveal' && (
            <View
              accessibilityLiveRegion="polite"
              style={{
                marginTop: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderRadius: 18,
                backgroundColor: '#EFFAF5',
                paddingVertical: 10,
                paddingHorizontal: 14,
              }}
            >
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: '#BFEBDB',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.mintInk }}>
                  도
                </Text>
              </View>
              <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.mintInk }}>
                도윤이네가 고르는 중
              </Text>
              <View style={{ flexDirection: 'row', gap: 4, marginLeft: 2 }}>
                <WaitDot delay={0} />
                <WaitDot delay={150} />
                <WaitDot delay={300} />
              </View>
            </View>
          )}

          {step === 'reveal' && (
            <>
              <View style={{ marginTop: 16, flexDirection: 'row', gap: 10 }}>
                <Pop style={{ flex: 1 }}>
                  <View style={{ borderRadius: 18, backgroundColor: '#FFF0F4', padding: 12 }}>
                    <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}>
                      우리 집
                    </Text>
                    <Text style={[body, { marginTop: 3, fontSize: 14, lineHeight: 20.3 }]}>
                      {coopOurs[ours].short}
                    </Text>
                  </View>
                </Pop>
                <Pop delay={150} style={{ flex: 1 }}>
                  <View style={{ borderRadius: 18, backgroundColor: '#EFFAF5', padding: 12 }}>
                    <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.mintInk }}>
                      도윤이네
                    </Text>
                    <Text style={[body, { marginTop: 3, fontSize: 14, lineHeight: 20.3 }]}>
                      {coopTheirs[theirs].short}
                    </Text>
                  </View>
                </Pop>
              </View>
              <View
                style={{
                  marginTop: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                <Text style={[body, { fontSize: 12, color: colors.ink3 }]}>
                  데모: 도윤이네 선택 바꿔 보기
                </Text>
                {coopTheirs.map((t, i) => {
                  const on = i === theirs;
                  return (
                    <Pressable
                      key={t.label}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => setTheirs(i)}
                      style={{
                        height: 28,
                        paddingHorizontal: 11,
                        borderRadius: 999,
                        backgroundColor: on ? colors.mint : '#FFFFFF',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: fonts.title,
                          fontSize: 13,
                          color: on ? '#FFFFFF' : colors.mintInk,
                        }}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
        </Panel>

        {out && (
          <>
            <Pop style={{ marginTop: 30 }}>
              <Panel
                style={{
                  paddingTop: 24,
                  paddingHorizontal: 16,
                  paddingBottom: 18,
                  boxShadow: panelShadow,
                }}
              >
                <Plate label="결과" />
                <Text
                  accessibilityRole="header"
                  style={{ fontFamily: fonts.title, fontSize: 21, color: colors.pinkInk }}
                >
                  {out.title}
                </Text>
                <Text style={[body, { marginTop: 6, fontSize: 14, lineHeight: 22.4 }]}>
                  {out.text}
                </Text>
                <View style={{ marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {out.chips.map((r) => (
                    <View
                      key={r.stat}
                      style={{
                        flexDirection: 'row',
                        gap: 5,
                        borderRadius: 999,
                        paddingVertical: 4,
                        paddingHorizontal: 13,
                        backgroundColor: r.up === null ? '#F7F3F6' : r.up ? '#EFFAF5' : '#FFF0F2',
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: fonts.title,
                          fontSize: 15,
                          color: r.up === null ? colors.ink3 : r.up ? colors.up : colors.down,
                        }}
                      >
                        {r.delta}
                      </Text>
                      <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
                        {r.stat}
                      </Text>
                    </View>
                  ))}
                </View>
                {out.kids && (
                  <View
                    style={{
                      marginTop: 16,
                      borderRadius: 18,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 2,
                      borderColor: '#FFE0EA',
                      overflow: 'hidden',
                      paddingTop: 8,
                      paddingHorizontal: 12,
                      paddingBottom: 6,
                    }}
                  >
                    {[0, 1, 2].map((i) => (
                      <View
                        key={i}
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          top: 25 + i * 28,
                          height: 1,
                          backgroundColor: '#FFE0EA',
                        }}
                      />
                    ))}
                    <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink3 }}>
                      아이들 대화 엿보기
                    </Text>
                    {(
                      [
                        ['도윤', colors.mintInk, out.kids[0]],
                        ['하린', colors.pinkInk, out.kids[1]],
                      ] as const
                    ).map(([who, ink, line]) => (
                      <Text
                        key={who}
                        style={{
                          fontFamily: fonts.hand,
                          fontSize: 18,
                          lineHeight: 28,
                          color: colors.ink,
                        }}
                      >
                        <Text style={{ color: ink }}>{who}</Text> {line}
                      </Text>
                    ))}
                  </View>
                )}
              </Panel>
            </Pop>

            <Panel style={{ marginTop: 20, padding: 16, boxShadow: panelShadow }}>
              <Text
                accessibilityRole="header"
                style={{ fontFamily: fonts.title, fontSize: 17, color: colors.ink }}
              >
                다른 부모들은 이렇게 골랐어요
              </Text>
              <View style={{ marginTop: 10, gap: 9 }}>
                {coopOurs.map((o, i) => (
                  <View key={o.short}>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[body, { fontSize: 13 }]}>{o.short}</Text>
                        {i === ours && (
                          <Text
                            style={{
                              fontFamily: fonts.title,
                              fontSize: 12,
                              color: '#FFFFFF',
                              backgroundColor: colors.pink,
                              borderRadius: 999,
                              overflow: 'hidden',
                              paddingHorizontal: 8,
                            }}
                          >
                            우리 선택
                          </Text>
                        )}
                      </View>
                      <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink }}>
                        {coopStats[i]}%
                      </Text>
                    </View>
                    <Gauge
                      value={coopStats[i]}
                      color={i === ours ? colors.pink : '#E9DCE5'}
                      height={10}
                      style={{ marginTop: 4 }}
                    />
                  </View>
                ))}
              </View>
              <Text style={[body, { marginTop: 10, fontSize: 12, color: colors.ink3 }]}>
                이번 주 이 사건을 받은 부모 1,284명 기준
              </Text>
            </Panel>

            <Panel
              style={{ marginTop: 20, padding: 16, paddingBottom: 18, boxShadow: panelShadow }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: '#D9F3EA',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.mintInk }}>
                    도
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
                    도윤 엄마
                  </Text>
                  <Text style={[body, { fontSize: 12, color: colors.ink2 }]}>친구 집 부모</Text>
                </View>
                <Text style={[body, { fontSize: 12, color: colors.ink3 }]}>오후 7:12</Text>
              </View>
              <Text
                style={[
                  body,
                  {
                    marginTop: 10,
                    borderTopLeftRadius: 6,
                    borderTopRightRadius: 18,
                    borderBottomRightRadius: 18,
                    borderBottomLeftRadius: 18,
                    overflow: 'hidden',
                    backgroundColor: '#EFFAF5',
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    fontSize: 14,
                    lineHeight: 21.7,
                  },
                ]}
              >
                {parentMsgs[theirs]}
              </Text>
              {invite === 'open' && (
                <View style={{ marginTop: 12, flexDirection: 'row', gap: 8 }}>
                  <SecondaryButton
                    label="이번 주는 쉴게요"
                    height={46}
                    fontSize={16}
                    onPress={() => setInvite('no')}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    label="좋아요, 같이 가요"
                    height={46}
                    fontSize={16}
                    onPress={() => setInvite('yes')}
                    style={{ flex: 1 }}
                  />
                </View>
              )}
              {invite === 'no' && (
                <Pop>
                  <Text
                    style={{
                      marginTop: 12,
                      fontFamily: fonts.title,
                      fontSize: 15,
                      color: colors.ink3,
                    }}
                  >
                    다음 주에 다시 놀자고 답했어요
                  </Text>
                </Pop>
              )}
            </Panel>

            {invite === 'yes' && (
              <Pop style={{ marginTop: 20 }}>
                <View
                  style={{
                    height: 200,
                    borderRadius: 26,
                    overflow: 'hidden',
                    boxShadow: '0 6px 0 #CDEFE2, 0 16px 30px rgba(60,120,100,0.2)',
                  }}
                >
                  <Image
                    source={interiorImages.park}
                    accessibilityLabel="토요일에 두 아이가 만날 아파트 놀이터"
                    style={{ position: 'absolute', left: 0, top: -360, width: 358, height: 627 }}
                  />
                  <Gradient
                    colors={['rgba(255,255,255,0)', 'rgba(90,74,94,0.55)']}
                    positions={[0.35, 1]}
                  />
                  <Text
                    style={{
                      position: 'absolute',
                      left: 14,
                      top: 14,
                      fontFamily: fonts.title,
                      fontSize: 14,
                      color: '#FFFFFF',
                      backgroundColor: colors.mint,
                      borderRadius: 999,
                      overflow: 'hidden',
                      paddingVertical: 3,
                      paddingHorizontal: 12,
                      boxShadow: '0 3px 0 #5BBE9F',
                    }}
                  >
                    공동 이벤트 열림
                  </Text>
                  <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14 }}>
                    <Text style={{ fontFamily: fonts.title, fontSize: 21, color: '#FFFFFF' }}>
                      토요일 오후 2시, 놀이터 약속
                    </Text>
                    <Text style={[body, { marginTop: 2, fontSize: 13, color: '#FFFFFF' }]}>
                      끝나면 두 아이가 함께 나온 우정 사진이 만들어져요
                    </Text>
                  </View>
                </View>
              </Pop>
            )}

            <View style={{ marginTop: 22, flexDirection: 'row', gap: 8 }}>
              <SecondaryButton
                label="처음부터 다시"
                fontSize={16}
                onPress={reset}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="동네로 돌아가기"
                fontSize={16}
                onPress={() => router.dismissTo('/home')}
                style={{ flex: 1 }}
              />
            </View>
          </>
        )}
      </ScrollView>
    </Stage>
  );
}
