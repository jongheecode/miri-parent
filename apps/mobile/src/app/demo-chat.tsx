import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Backdrop, Stage } from '@/components/screen';
import {
  ChildAvatar,
  Chip,
  Choice,
  Gradient,
  IconButton,
  Panel,
  Plate,
  Pop,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { deltaChips, events, interiorImages } from '@/data';
import { colors, fonts } from '@/theme';

// Chat.dc.html + data/sample-events.json의 chat_pc_permission
const ev = events.chat_pc_permission;
const todayLog = [
  { who: '하린', time: '오전 8:31', text: '엄마 나 체육복 안 챙겼어ㅠㅠ' },
  {
    who: '엄마',
    time: '오전 8:35',
    text: '선생님께 말씀드리고 오늘은 그냥 해. 다음엔 전날 밤에 챙기자',
  },
  { who: '하린', time: '오후 1:40', text: ev.childLine },
];

type Step = 'choose' | 'said' | 'reply';

function Blink({ children }: { children: string }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withTiming(0.35, { duration: 600 }), -1, true);
  }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.Text
      style={[{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }, style]}
    >
      {children}
    </Animated.Text>
  );
}

export default function Chat() {
  const [picked, setPicked] = useState(-1);
  const [stage, setStage] = useState<Step>('choose');
  const [logOpen, setLogOpen] = useState(false);
  const cur = picked >= 0 ? ev.choices[picked] : null;
  const said = stage === 'said';
  const line = stage === 'choose' ? ev.childLine : said ? cur!.label : cur!.childReply;

  return (
    <Stage>
      <Backdrop
        source={interiorImages.academy}
        label="하린이가 수업 중인 학원 강의실. 긴 책상과 화이트보드가 있다"
      >
        <Gradient
          colors={[
            'rgba(255,236,242,0.35)',
            'rgba(255,236,242,0)',
            'rgba(255,236,242,0)',
            'rgba(255,228,238,0.65)',
          ]}
          positions={[0, 0.2, 0.5, 1]}
        />
      </Backdrop>

      <View
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          top: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <IconButton
          icon="back"
          label="동네 지도로 돌아가기"
          onPress={() => router.dismissTo('/demo')}
        />
        <Chip>더높은학원</Chip>
        <Chip>오후 1:40</Chip>
        <IconButton
          icon="log"
          label="오늘 대화 기록 보기"
          onPress={() => setLogOpen(true)}
          style={{ marginLeft: 'auto' }}
        />
      </View>

      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/teacher')}
        style={{ position: 'absolute', left: 14, top: 72 }}
      >
        <Chip>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF6F86' }} />
          <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink }}>
            담임 선생님 문자가 와 있어요
          </Text>
        </Chip>
      </Pressable>

      {stage === 'choose' && (
        <Pop style={{ position: 'absolute', left: 16, right: 16, top: 248 }}>
          <Panel style={{ padding: 16, paddingHorizontal: 14 }}>
            <Text
              accessibilityRole="header"
              style={{
                marginLeft: 4,
                marginBottom: 10,
                fontFamily: fonts.title,
                fontSize: 19,
                color: colors.pinkInk,
              }}
            >
              어떻게 답할까요?
            </Text>
            <View style={{ gap: 8 }}>
              {ev.choices.map((c, i) => (
                <Choice
                  key={c.label}
                  label={c.label}
                  onPress={() => {
                    setPicked(i);
                    setStage('said');
                  }}
                />
              ))}
            </View>
          </Panel>
        </Pop>
      )}

      {stage === 'reply' && cur && (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 160,
            alignItems: 'center',
            gap: 8,
          }}
        >
          {deltaChips(cur.delta).map((r, i) => (
            <Pop key={r.stat} delay={i * 180}>
              <View
                style={{
                  flexDirection: 'row',
                  gap: 6,
                  backgroundColor: '#FFFFFF',
                  borderRadius: 999,
                  boxShadow: '0 4px 0 #EBD7E1, 0 8px 16px rgba(110,60,90,0.18)',
                  paddingVertical: 5,
                  paddingHorizontal: 16,
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.title,
                    fontSize: 18,
                    color: r.up ? colors.up : colors.down,
                  }}
                >
                  {r.delta}
                </Text>
                <Text style={{ fontFamily: fonts.title, fontSize: 18, color: colors.ink }}>
                  {r.stat}
                </Text>
              </View>
            </Pop>
          ))}
          <Pop delay={360} style={{ marginTop: 4, transform: [{ rotate: '-2deg' }] }}>
            <Text
              style={{
                backgroundColor: colors.butter,
                borderRadius: 14,
                overflow: 'hidden',
                boxShadow: `0 4px 0 ${colors.butterEdge}`,
                paddingVertical: 6,
                paddingHorizontal: 14,
                fontFamily: fonts.title,
                fontSize: 16,
                color: colors.butterInk,
              }}
            >
              기억했어요: {cur.memory}
            </Text>
          </Pop>
        </View>
      )}

      <Panel
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          top: 612,
          height: 200,
          paddingTop: 30,
          paddingHorizontal: 18,
          paddingBottom: 16,
        }}
      >
        <Plate
          label={said ? '엄마' : '하린'}
          tone={said ? 'mom' : 'pink'}
          style={{ left: 116, paddingHorizontal: 16 }}
          textStyle={{ fontSize: 17 }}
        />
        {stage === 'choose' && (
          <Text
            style={{
              position: 'absolute',
              right: 16,
              top: 10,
              fontFamily: fonts.title,
              fontSize: 13,
              color: colors.pinkInk,
            }}
          >
            먼저 말을 걸었어요
          </Text>
        )}
        <Text
          accessibilityLiveRegion="polite"
          style={{ fontFamily: fonts.body, fontSize: 17, lineHeight: 17 * 1.6, color: colors.ink }}
        >
          {line}
        </Text>
        {said && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다음 대사 보기"
            onPress={() => setStage('reply')}
            style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 26 }}
          >
            <View style={{ position: 'absolute', right: 18, bottom: 14 }}>
              <Blink>눌러서 계속</Blink>
            </View>
          </Pressable>
        )}
        {stage === 'reply' && (
          <View
            style={{
              position: 'absolute',
              left: 18,
              right: 18,
              bottom: 18,
              flexDirection: 'row',
              gap: 8,
            }}
          >
            <SecondaryButton
              label="다시 고르기"
              height={46}
              onPress={() => {
                setPicked(-1);
                setStage('choose');
              }}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="동네로 돌아가기"
              height={46}
              onPress={() => router.dismissTo('/demo')}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </Panel>

      <ChildAvatar
        initial="하"
        size={92}
        style={{
          position: 'absolute',
          left: 22,
          top: 518,
          borderRadius: 30,
          opacity: said ? 0.55 : 1,
          boxShadow: '0 5px 0 #F2D5DF, 0 10px 20px rgba(110,60,90,0.25)',
        }}
      />

      {logOpen && (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(90,74,94,0.45)',
          }}
        >
          <Pop style={{ position: 'absolute', left: 16, right: 16, top: 110 }}>
            <Panel style={{ padding: 18, paddingBottom: 20 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text
                  accessibilityRole="header"
                  style={{ fontFamily: fonts.title, fontSize: 20, color: colors.pinkInk }}
                >
                  오늘 대화 기록
                </Text>
                <IconButton icon="close" label="닫기" size={38} onPress={() => setLogOpen(false)} />
              </View>
              <View style={{ marginTop: 14, gap: 12 }}>
                {todayLog.map((m) => (
                  <View key={m.time}>
                    <Text
                      style={{
                        fontFamily: fonts.title,
                        fontSize: 14,
                        color: m.who === '엄마' ? colors.momInk2 : colors.pinkInk,
                      }}
                    >
                      {m.who} <Text style={{ color: colors.ink3 }}>{m.time}</Text>
                    </Text>
                    <Text
                      style={{
                        marginTop: 2,
                        fontFamily: fonts.body,
                        fontSize: 15,
                        lineHeight: 22,
                        color: colors.ink,
                      }}
                    >
                      {m.text}
                    </Text>
                  </View>
                ))}
              </View>
            </Panel>
          </Pop>
        </View>
      )}
    </Stage>
  );
}
