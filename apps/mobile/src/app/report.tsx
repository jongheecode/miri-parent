import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Backdrop, Stage } from '@/components/screen';
import { Gauge, IconButton, OutlineTitle, Panel, Plate, Pop, PrimaryButton } from '@/components/ui';
import { interiorImages } from '@/data';
import { colors, fonts } from '@/theme';

// Report.dc.html (주간 결산 목업)
const W = 306;
const H = 166;
const px = (v: number) => Math.round(10 + ((W - 20) * v) / 100);
const py = (v: number) => Math.round(10 + (H - 20) * (1 - v / 100));

const stats = [
  { label: '따뜻함', v: 62, color: '#FFB58C', delta: '그대로', ink: colors.ink3 },
  { label: '규칙과 설명', v: 72, color: '#7FD8BE', delta: '+14', ink: colors.up },
  { label: '하린이 신뢰', v: 68, color: '#86C4F7', delta: '+5', ink: colors.up },
];
const dayNames = ['월', '화', '수', '목', '금', '토', '일'];
const missedDays = new Set([1, 3]);
const tilts = [-10, 0, 8, 0, -6, 10, -8];
const missed = [
  {
    day: '화',
    title: '숙제 미룰 때 “당장 해”',
    text: '예민한 편인 하린이에게는 이유 없는 지시가 스트레스로 쌓였어요.',
  },
  {
    day: '목',
    title: '친구 고민에 “응응, 그래”',
    text: '다정한 하린이는 엄마가 대충 들었다고 느꼈어요.',
  },
];
const parents = [
  {
    who: '엄마',
    head: colors.mom,
    edge: '#F7D2BC',
    bar: '#FFB58C',
    style: '먼저 들어 주는 편',
    warmth: 70,
    rules: 64,
  },
  {
    who: '아빠',
    head: colors.dad,
    edge: '#C9E3F8',
    bar: '#86C4F7',
    style: '먼저 정해 주는 편',
    warmth: 38,
    rules: 74,
  },
];
const splits = [
  {
    title: 'PC방 허락',
    mom: '6시까지 허락',
    dad: '숙제부터',
    quote: '“아빠는 안 된다는데 엄마는 된다고 했잖아”',
  },
  { title: '점심시간 다툼', mom: '하린이 이야기부터', dad: '사과부터' },
];

const h2 = { fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk } as const;
const body = { fontFamily: fonts.body, color: colors.ink } as const;

function Dot({
  x,
  y,
  fill,
  edge,
  label,
  ink,
  below,
}: {
  x: number;
  y: number;
  fill: string;
  edge: string;
  label: string;
  ink: string;
  below?: boolean;
}) {
  return (
    <>
      <View
        style={{
          position: 'absolute',
          left: x - 12,
          top: y - 12,
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: fill,
          borderWidth: 4,
          borderColor: '#FFFFFF',
          boxShadow: `0 3px 0 ${edge}`,
        }}
      />
      <Text
        style={{
          position: 'absolute',
          left: x - (below ? 13 : 22),
          top: below ? y + 13 : y - 34,
          fontFamily: fonts.title,
          fontSize: 14,
          color: ink,
        }}
      >
        {label}
      </Text>
    </>
  );
}

function StyleMap({ couple }: { couple: boolean }) {
  const last = { x: px(54), y: py(58) };
  const now = { x: px(66), y: py(72) };
  const corner = (text: string, pos: object, strong?: boolean) => (
    <Text
      style={[
        {
          position: 'absolute',
          fontFamily: fonts.title,
          fontSize: strong ? 13 : 12,
          color: strong ? colors.pinkInk : '#B9AABC',
        },
        pos,
      ]}
    >
      {text}
    </Text>
  );
  return (
    <Panel
      style={{
        marginTop: 20,
        padding: 16,
        paddingBottom: 12,
        boxShadow: `0 6px 0 ${colors.panelEdge}, 0 16px 30px rgba(110,60,90,0.16)`,
      }}
    >
      <Text accessibilityRole="header" style={h2}>
        {couple ? '두 사람의 성향 지도' : '양육 성향 지도'}
      </Text>
      <View style={{ marginTop: 10, height: 190 }}>
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 14,
            height: 166,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              width: 40,
              textAlign: 'center',
              transform: [{ rotate: '-90deg' }],
              fontFamily: fonts.title,
              fontSize: 13,
              color: colors.ink3,
            }}
          >
            규칙
          </Text>
        </View>
        <View
          style={{
            position: 'absolute',
            left: 20,
            right: 0,
            top: 0,
            height: H,
            borderRadius: 18,
            backgroundColor: '#FFF6F9',
          }}
        >
          <View
            style={{
              position: 'absolute',
              left: '50%',
              top: 8,
              bottom: 8,
              borderLeftWidth: 2,
              borderStyle: 'dashed',
              borderColor: '#F6DCE6',
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: '50%',
              left: 8,
              right: 8,
              borderTopWidth: 2,
              borderStyle: 'dashed',
              borderColor: '#F6DCE6',
            }}
          />
          {corner('권위주의형', { left: 10, top: 8 })}
          {corner('권위 있는 형', { right: 10, top: 8 }, true)}
          {corner('방임형', { left: 10, bottom: 8 })}
          {corner('허용형', { right: 10, bottom: 8 })}
          {couple ? (
            <>
              <Dot
                x={px(70)}
                y={py(64)}
                fill={colors.mom}
                edge="#E88A57"
                label="엄마"
                ink={colors.momInk2}
                below
              />
              <Dot
                x={px(38)}
                y={py(74)}
                fill={colors.dad}
                edge="#4A97D6"
                label="아빠"
                ink={colors.dadInk}
                below
              />
            </>
          ) : (
            <>
              <Svg width={W} height={H} style={{ position: 'absolute', left: 0, top: 0 }}>
                <Line
                  x1={last.x}
                  y1={last.y}
                  x2={now.x}
                  y2={now.y}
                  stroke={colors.pink}
                  strokeWidth={2.5}
                  strokeDasharray="5 5"
                  strokeLinecap="round"
                />
              </Svg>
              <View
                style={{
                  position: 'absolute',
                  left: last.x - 8,
                  top: last.y - 8,
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  borderWidth: 2.5,
                  borderStyle: 'dashed',
                  borderColor: '#D7C6D6',
                  backgroundColor: '#FFFFFF',
                }}
              />
              <Text
                style={{
                  position: 'absolute',
                  left: last.x - 16,
                  top: last.y + 11,
                  fontFamily: fonts.title,
                  fontSize: 12,
                  color: colors.ink3,
                }}
              >
                지난주
              </Text>
              <Pop style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
                <Dot
                  x={now.x}
                  y={now.y}
                  fill={colors.pink}
                  edge={colors.pinkEdge}
                  label="이번 주"
                  ink={colors.pinkInk}
                />
              </Pop>
            </>
          )}
        </View>
        <Text
          style={{
            position: 'absolute',
            left: 20,
            right: 0,
            top: 170,
            textAlign: 'center',
            fontFamily: fonts.title,
            fontSize: 13,
            color: colors.ink3,
          }}
        >
          따뜻함
        </Text>
      </View>
    </Panel>
  );
}

function Card({ children, style }: { children: ReactNode; style?: object }) {
  return (
    <Panel
      style={[
        {
          marginTop: 20,
          padding: 16,
          paddingBottom: 18,
          boxShadow: `0 6px 0 ${colors.panelEdge}, 0 16px 30px rgba(110,60,90,0.16)`,
        },
        style,
      ]}
    >
      {children}
    </Panel>
  );
}

function MeView() {
  return (
    <>
      <Panel
        style={{
          marginTop: 24,
          padding: 18,
          paddingLeft: 112,
          minHeight: 86,
          justifyContent: 'center',
        }}
      >
        <Pop delay={200} style={{ position: 'absolute', left: 18, top: '50%', marginTop: -40 }}>
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              backgroundColor: colors.butter,
              boxShadow: `0 5px 0 ${colors.butterEdge}`,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.butterInk }}>
              이번 주
            </Text>
            <Text
              style={{
                fontFamily: fonts.title,
                fontSize: 22,
                lineHeight: 24,
                color: colors.butterInk,
              }}
            >
              칭호
            </Text>
          </View>
        </Pop>
        <Text
          style={{ fontFamily: fonts.title, fontSize: 26, lineHeight: 31, color: colors.pinkInk }}
        >
          다정한 규칙쟁이
        </Text>
        <Text style={[body, { marginTop: 5, fontSize: 14, lineHeight: 21 }]}>
          규칙을 정할 때 이유를 설명해 주는 일이 늘었어요.
        </Text>
      </Panel>

      <StyleMap couple={false} />

      <Card>
        <Text accessibilityRole="header" style={h2}>
          능력치 변화
        </Text>
        <View style={{ marginTop: 12, gap: 12 }}>
          {stats.map((s) => (
            <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ width: 80, fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
                {s.label}
              </Text>
              <Gauge value={s.v} color={s.color} height={14} style={{ flex: 1 }} />
              <Text
                style={{
                  width: 24,
                  textAlign: 'right',
                  fontFamily: fonts.title,
                  fontSize: 16,
                  color: colors.ink,
                }}
              >
                {s.v}
              </Text>
              <Text
                style={{
                  width: 48,
                  textAlign: 'right',
                  fontFamily: fonts.title,
                  fontSize: 14,
                  color: s.ink,
                }}
              >
                {s.delta}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <Text accessibilityRole="header" style={h2}>
          칭찬 도장판
        </Text>
        <View style={{ marginTop: 12, flexDirection: 'row', gap: 4 }}>
          {dayNames.map((d, i) => {
            const miss = missedDays.has(i);
            return (
              <View key={d} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
                <View
                  accessibilityLabel={miss ? `${d}요일 놓친 순간` : `${d}요일 칭찬 도장`}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: miss ? '#FFFFFF' : colors.pink,
                    borderWidth: miss ? 2 : 3,
                    borderStyle: miss ? 'dashed' : 'solid',
                    borderColor: miss ? '#F3B8C6' : '#FFFFFF',
                    boxShadow: miss ? undefined : `0 3px 0 ${colors.pinkEdge}`,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: [{ rotate: `${miss ? 0 : tilts[i]}deg` }],
                  }}
                >
                  {!miss && (
                    <Text
                      style={{
                        fontFamily: fonts.title,
                        fontSize: 10,
                        lineHeight: 10.5,
                        textAlign: 'center',
                        color: '#FFFFFF',
                      }}
                    >
                      {'참 잘\n했어요'}
                    </Text>
                  )}
                </View>
                <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>
                  {d}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={{ marginTop: 16, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
          놓친 순간 2번
        </Text>
        <View style={{ marginTop: 8, gap: 10 }}>
          {missed.map((m) => (
            <View key={m.day} style={{ flexDirection: 'row', gap: 10 }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: '#FFE6EA',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: fonts.title, fontSize: 14, color: '#E05A6C' }}>
                  {m.day}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
                  {m.title}
                </Text>
                <Text
                  style={[
                    body,
                    { marginTop: 2, fontSize: 13, lineHeight: 19.5, color: colors.ink2 },
                  ]}
                >
                  {m.text}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </Card>

      <View
        style={{
          marginTop: 32,
          marginHorizontal: 6,
          backgroundColor: '#FFFFFF',
          borderRadius: 22,
          boxShadow: '0 6px 0 #CDEFE2, 0 14px 26px rgba(60,120,100,0.16)',
          paddingTop: 24,
          paddingHorizontal: 18,
          paddingBottom: 16,
          transform: [{ rotate: '-1.2deg' }],
        }}
      >
        <Plate label="팁 카드 획득" tone="mint" textStyle={{ fontSize: 16 }} />
        <Text style={{ fontFamily: fonts.title, fontSize: 21, color: colors.mintInk }}>
          감정 먼저, 규칙은 그다음
        </Text>
        <Text style={[body, { marginTop: 6, fontSize: 14, lineHeight: 22.4 }]}>
          아이의 감정을 먼저 말로 인정해 주면, 뒤따르는 규칙을 덜 반발하며 받아들이는 경우가 많아요.
        </Text>
        <Text style={[body, { marginTop: 8, fontSize: 12, color: colors.ink2 }]}>
          출처는 전문가 감수를 거쳐 넣을 예정이에요
        </Text>
      </View>
    </>
  );
}

function CoupleView() {
  const [mission, setMission] = useState(false);
  return (
    <>
      <StyleMap couple />
      <View style={{ marginTop: 20, flexDirection: 'row', gap: 12 }}>
        {parents.map((p) => (
          <Panel
            key={p.who}
            style={{
              flex: 1,
              overflow: 'hidden',
              boxShadow: `0 6px 0 ${p.edge}, 0 14px 26px rgba(110,60,90,0.14)`,
            }}
          >
            <View style={{ backgroundColor: p.head, paddingVertical: 8, paddingHorizontal: 14 }}>
              <Text style={{ fontFamily: fonts.title, fontSize: 21, color: '#FFFFFF' }}>
                {p.who}
              </Text>
            </View>
            <View style={{ paddingTop: 10, paddingHorizontal: 14, paddingBottom: 14 }}>
              <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
                {p.style}
              </Text>
              <Text style={[body, { marginTop: 8, fontSize: 12, color: colors.ink2 }]}>
                따뜻함 {p.warmth}
              </Text>
              <Gauge value={p.warmth} color={p.bar} height={9} style={{ marginTop: 3 }} />
              <Text style={[body, { marginTop: 6, fontSize: 12, color: colors.ink2 }]}>
                규칙 {p.rules}
              </Text>
              <Gauge value={p.rules} color={p.bar} height={9} style={{ marginTop: 3 }} />
            </View>
          </Panel>
        ))}
      </View>

      <Card style={{ paddingBottom: 16 }}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}
        >
          <Text accessibilityRole="header" style={h2}>
            부부 호흡
          </Text>
          <Text style={{ fontFamily: fonts.title, fontSize: 28, color: colors.ink }}>
            68<Text style={{ fontSize: 15, color: colors.ink3 }}>점</Text>
          </Text>
        </View>
        <Gauge value={68} color={colors.mint} height={14} style={{ marginTop: 6 }} />
        <Text style={{ marginTop: 16, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
          의견이 갈린 일 2번
        </Text>
        {splits.map((sp, i) => (
          <View
            key={sp.title}
            style={{
              marginTop: i === 0 ? 8 : 0,
              paddingTop: 10,
              paddingBottom: i === 0 ? 10 : 0,
              borderTopWidth: 2,
              borderStyle: 'dashed',
              borderColor: '#F6DCE6',
            }}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
              {sp.title}
            </Text>
            <View style={{ marginTop: 4, flexDirection: 'row', gap: 8 }}>
              <Text style={[body, { flex: 1, fontSize: 13, lineHeight: 19.5 }]}>
                <Text style={{ fontFamily: fonts.title, color: colors.momInk2 }}>엄마</Text>{' '}
                {sp.mom}
              </Text>
              <Text style={[body, { flex: 1, fontSize: 13, lineHeight: 19.5 }]}>
                <Text style={{ fontFamily: fonts.title, color: colors.dadInk }}>아빠</Text> {sp.dad}
              </Text>
            </View>
            {sp.quote && (
              <Text
                style={{
                  marginTop: 8,
                  fontFamily: fonts.hand,
                  fontSize: 20,
                  lineHeight: 26,
                  color: colors.pinkInk,
                }}
              >
                {sp.quote}
              </Text>
            )}
          </View>
        ))}
      </Card>

      <View
        style={{
          marginTop: 32,
          marginHorizontal: 6,
          backgroundColor: '#FFF3C7',
          borderRadius: 22,
          boxShadow: '0 6px 0 #F0D78A, 0 14px 26px rgba(150,110,30,0.16)',
          paddingTop: 24,
          paddingHorizontal: 18,
          paddingBottom: 18,
        }}
      >
        <Plate label="이번 주 함께 할 미션" tone="butter" textStyle={{ fontSize: 16 }} />
        <Text
          style={{ fontFamily: fonts.title, fontSize: 21, lineHeight: 29.4, color: colors.ink }}
        >
          아이가 친구와 다퉜을 때, 우리 집은 무엇부터 물어볼까요?
        </Text>
        <Text style={[body, { marginTop: 6, fontSize: 13, color: colors.ink2 }]}>
          둘이 같은 답을 정하면 부부 호흡 +5
        </Text>
        <PrimaryButton
          label={mission ? '미션을 받았어요' : '미션 받기'}
          height={50}
          fontSize={18}
          onPress={() => setMission(!mission)}
          style={[
            { marginTop: 14 },
            mission && { backgroundColor: '#FFFFFF', boxShadow: '0 5px 0 #EBD7E1' },
          ]}
          textColor={mission ? colors.pinkInk : undefined}
        />
      </View>
    </>
  );
}

export default function Report() {
  const [view, setView] = useState<'me' | 'couple'>('me');
  return (
    <Stage>
      <Backdrop source={interiorImages.home} blur={4}>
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
        <IconButton
          icon="back"
          label="동네 지도로 돌아가기"
          onPress={() => router.dismissTo('/home')}
          style={{ alignSelf: 'flex-start' }}
        />
        <OutlineTitle size={42} style={{ marginTop: 4, alignSelf: 'center' }}>
          1주차 결산
        </OutlineTitle>
        <Text
          style={{
            marginTop: 8,
            textAlign: 'center',
            fontFamily: fonts.title,
            fontSize: 16,
            color: '#7A6A7E',
          }}
        >
          하린이가 10살 2개월이 됐어요
        </Text>
        <View
          accessibilityRole="tablist"
          accessibilityLabel="결산 보기"
          style={{
            marginTop: 16,
            alignSelf: 'center',
            width: 250,
            flexDirection: 'row',
            gap: 4,
            backgroundColor: '#FFFFFF',
            borderRadius: 999,
            padding: 4,
            boxShadow: '0 4px 0 #EBD7E1',
          }}
        >
          {(
            [
              ['me', '나'],
              ['couple', '우리 두 사람'],
            ] as const
          ).map(([key, label]) => {
            const on = view === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setView(key)}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: 999,
                  backgroundColor: on ? colors.pink : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.title,
                    fontSize: 17,
                    color: on ? '#FFFFFF' : colors.ink2,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {view === 'me' ? <MeView /> : <CoupleView />}
      </ScrollView>
    </Stage>
  );
}
