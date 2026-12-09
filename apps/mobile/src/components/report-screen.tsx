import { useState, type ReactNode } from 'react';
import type { Coord, WeeklyReport } from '@/api';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Backdrop, Stage } from '@/components/screen';
import { Gauge, IconButton, OutlineTitle, Panel, Plate, Pop } from '@/components/ui';
import { interiorImages } from '@/data';
import { colors, fonts, shadow } from '@/theme';

// Report.dc.html (주간 결산). 데이터는 서버 GET /children/{id}/report (데모는 demo-report.tsx의 예시)
const W = 306;
const H = 166;
const px = (v: number) => Math.round(10 + ((W - 20) * v) / 100);
const py = (v: number) => Math.round(10 + (H - 20) * (1 - v / 100));

const dayNames = ['월', '화', '수', '목', '금', '토', '일'];
const tilts = [-10, 0, 8, 0, -6, 10, -8];
const meterColors = [colors.rose, colors.leaf, colors.sky]; // 반반 지표 색 (애착 rose 등)
// 역할별 색 (엄마·아빠)
const roleStyle = {
  mom: {
    head: colors.mom,
    edge: '#963512',
    bar: colors.pink,
    dot: colors.pinkInk,
    ink: colors.momInk2,
  },
  dad: { head: colors.dad, edge: '#1F4468', bar: colors.sky, dot: colors.sky, ink: colors.dadInk },
} as const;
const roleOf = (label: string) => (label === '아빠' ? roleStyle.dad : roleStyle.mom);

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

function StyleMap({ data, couple }: { data: WeeklyReport; couple: boolean }) {
  const at = (c: Coord) => ({ x: px(c.warmth), y: py(c.rules) });
  const last = data.lastCoord ? at(data.lastCoord) : null;
  const now = data.coord ? at(data.coord) : null;
  const corner = (text: string, pos: object, strong?: boolean) => (
    <Text
      style={[
        {
          position: 'absolute',
          fontFamily: fonts.title,
          fontSize: strong ? 13 : 12,
          color: strong ? colors.pinkInk : colors.ink3,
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
        boxShadow: shadow.paper,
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
            backgroundColor: colors.paperSunken,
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
              borderColor: '#E5DAC8',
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
              borderColor: '#E5DAC8',
            }}
          />
          {corner('권위주의형', { left: 10, top: 8 })}
          {corner('권위 있는 형', { right: 10, top: 8 }, true)}
          {corner('방임형', { left: 10, bottom: 8 })}
          {corner('허용형', { right: 10, bottom: 8 })}
          {couple ? (
            <>
              {data.couple?.parents.map(
                (p) =>
                  p.coord && (
                    <Dot
                      key={p.role}
                      {...at(p.coord)}
                      fill={roleOf(p.label).head}
                      edge={roleOf(p.label).dot}
                      label={p.label}
                      ink={roleOf(p.label).ink}
                      below={at(p.coord).y < H - 36} // 맨 아래면 축 글씨와 겹치지 않게 위로
                    />
                  ),
              )}
            </>
          ) : (
            <>
              {last && now && (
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
              )}
              {last && (
                <>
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
                      borderColor: colors.line,
                      backgroundColor: colors.panel,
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
                </>
              )}
              {data.startCoord && (
                // 양육관 설문으로 본 '처음 생각한 나'
                <>
                  <View
                    accessibilityLabel="처음 생각한 나"
                    style={{
                      position: 'absolute',
                      left: at(data.startCoord).x - 7,
                      top: at(data.startCoord).y - 7,
                      width: 14,
                      height: 14,
                      borderRadius: 4,
                      borderWidth: 2.5,
                      borderColor: colors.mint,
                      backgroundColor: colors.panel,
                      transform: [{ rotate: '45deg' }],
                    }}
                  />
                  <Text
                    style={{
                      position: 'absolute',
                      ...(now &&
                      Math.abs(now.x - at(data.startCoord).x) < 60 &&
                      Math.abs(now.y - at(data.startCoord).y) < 40
                        ? { left: at(data.startCoord).x - 66, top: at(data.startCoord).y - 8 } // 이번 주 이름표와 겹치지 않게 왼쪽에
                        : { left: at(data.startCoord).x - 22, top: at(data.startCoord).y + 10 }),
                      fontFamily: fonts.title,
                      fontSize: 12,
                      color: colors.mintInk,
                    }}
                  >
                    처음 생각
                  </Text>
                </>
              )}
              {now && (
                <Pop style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
                  <Dot
                    x={now.x}
                    y={now.y}
                    fill={colors.pink}
                    edge={colors.pinkEdge}
                    label="이번 주"
                    ink={colors.pinkInk}
                    below={now.y < 60} // 위쪽 모서리 글씨와 겹치지 않게
                  />
                </Pop>
              )}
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
          boxShadow: shadow.paper,
        },
        style,
      ]}
    >
      {children}
    </Panel>
  );
}

function MeView({ data }: { data: WeeklyReport }) {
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
          {data.title}
        </Text>
        <Text style={[body, { marginTop: 5, fontSize: 14, lineHeight: 21 }]}>{data.titleText}</Text>
      </Panel>

      <StyleMap data={data} couple={false} />

      <Card>
        <Text accessibilityRole="header" style={h2}>
          능력치 변화
        </Text>
        <View style={{ marginTop: 12, gap: 12 }}>
          {data.meters.map((m, i) => {
            const s = {
              label: m.label,
              v: m.value,
              color: meterColors[i % meterColors.length],
              delta:
                m.delta === null
                  ? ''
                  : m.delta === 0
                    ? '그대로'
                    : m.delta > 0
                      ? `+${m.delta}`
                      : `${m.delta}`,
              ink: !m.delta ? colors.ink3 : m.delta > 0 ? colors.up : colors.down,
            };
            return (
              <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text
                  style={{ width: 80, fontFamily: fonts.title, fontSize: 15, color: colors.ink }}
                >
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
            );
          })}
        </View>
      </Card>

      <Card>
        <Text accessibilityRole="header" style={h2}>
          칭찬 도장판
        </Text>
        <View style={{ marginTop: 12, flexDirection: 'row', gap: 4 }}>
          {dayNames.map((d, i) => {
            const mark = data.stamps[i];
            const miss = mark === 'miss';
            const none = mark === 'none';
            return (
              <View key={d} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
                <View
                  accessibilityLabel={
                    none ? `${d}요일 기록 없음` : miss ? `${d}요일 놓친 순간` : `${d}요일 칭찬 도장`
                  }
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: miss || none ? '#FFFFFF' : colors.pink,
                    borderWidth: miss || none ? 2 : 3,
                    borderStyle: miss ? 'dashed' : 'solid',
                    borderColor: none ? '#E5DAC8' : miss ? '#D9CCB7' : '#FFFFFF',
                    boxShadow: miss || none ? undefined : `0 3px 0 ${colors.pinkEdge}`,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: [{ rotate: `${miss || none ? 0 : tilts[i]}deg` }],
                  }}
                >
                  {!miss && !none && (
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
        {data.missed.length > 0 && (
          <Text style={{ marginTop: 16, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
            놓친 순간 {data.missed.length}번
          </Text>
        )}
        <View style={{ marginTop: 8, gap: 10 }}>
          {data.missed.map((m, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: colors.paperSunken,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink }}>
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

      {data.personality && (
        <Card>
          <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
            요즘 모습
          </Text>
          <Text style={[body, { marginTop: 6, fontSize: 15, lineHeight: 22 }]}>
            {data.personality}
          </Text>
        </Card>
      )}
      {data.schedule && (
        <Card>
          <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>일과표</Text>
          <Text style={[body, { marginTop: 6, fontSize: 15, lineHeight: 22 }]}>
            {data.schedule}
          </Text>
        </Card>
      )}
      {data.shopping && (
        <Card>
          <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
            같이 장 보기
          </Text>
          <Text style={[body, { marginTop: 6, fontSize: 15, lineHeight: 22 }]}>
            {data.shopping}
          </Text>
        </Card>
      )}

      <View
        style={{
          marginTop: 32,
          marginHorizontal: 6,
          backgroundColor: colors.panel,
          borderRadius: 22,
          boxShadow: shadow.paper,
          paddingTop: 24,
          paddingHorizontal: 18,
          paddingBottom: 16,
          transform: [{ rotate: '-1.2deg' }],
        }}
      >
        <Plate label="팁 카드 획득" tone="mint" textStyle={{ fontSize: 16 }} />
        <Text style={{ fontFamily: fonts.title, fontSize: 21, color: colors.mintInk }}>
          {data.tip.title}
        </Text>
        <Text style={[body, { marginTop: 6, fontSize: 14, lineHeight: 22.4 }]}>
          {data.tip.text}
        </Text>
        <Text style={[body, { marginTop: 8, fontSize: 12, color: colors.ink2 }]}>
          출처는 전문가 감수를 거쳐 넣을 예정이에요
        </Text>
      </View>
    </>
  );
}

function CoupleView({
  data,
  onTalked,
}: {
  data: WeeklyReport;
  onTalked?: (talked: boolean) => void;
}) {
  const couple = data.couple!;
  const harmony = couple.harmony;
  return (
    <>
      <StyleMap data={data} couple />
      <View style={{ marginTop: 20, flexDirection: 'row', gap: 12 }}>
        {couple.parents.map((parent) => {
          const p = {
            ...roleOf(parent.label),
            who: parent.label,
            style: parent.style ?? '이번 주는 답이 없어요',
            warmth: parent.coord?.warmth ?? 0,
            rules: parent.coord?.rules ?? 0,
          };
          return (
            <Panel
              key={parent.role}
              style={{
                flex: 1,
                overflow: 'hidden',
                boxShadow: `0 3px 0 ${p.edge}`,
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
                {parent.coord && (
                  // 이번 주 답이 없으면 0점처럼 보이지 않게 막대를 그리지 않는다
                  <>
                    <Text style={[body, { marginTop: 8, fontSize: 12, color: colors.ink2 }]}>
                      따뜻함 {p.warmth}
                    </Text>
                    <Gauge value={p.warmth} color={p.bar} height={9} style={{ marginTop: 3 }} />
                    <Text style={[body, { marginTop: 6, fontSize: 12, color: colors.ink2 }]}>
                      규칙 {p.rules}
                    </Text>
                    <Gauge value={p.rules} color={p.bar} height={9} style={{ marginTop: 3 }} />
                  </>
                )}
                <Text style={[body, { marginTop: 8, fontSize: 12, color: colors.ink2 }]}>
                  이번 주 {parent.answers}번 답했어요
                </Text>
              </View>
            </Panel>
          );
        })}
      </View>

      <Card style={{ paddingBottom: 16 }}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}
        >
          <Text accessibilityRole="header" style={h2}>
            부부 호흡
          </Text>
          <Text style={{ fontFamily: fonts.title, fontSize: 28, color: colors.ink }}>
            {harmony === null ? (
              <Text style={{ fontSize: 15, color: colors.ink3 }}>아직 없어요</Text>
            ) : (
              <>
                {harmony}
                <Text style={{ fontSize: 15, color: colors.ink3 }}>점</Text>
              </>
            )}
          </Text>
        </View>
        <Gauge value={harmony ?? 0} color={colors.mint} height={14} style={{ marginTop: 6 }} />
        <Text style={{ marginTop: 16, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
          {couple.splits.length > 0
            ? `의견이 갈린 일 ${couple.splits.length}번`
            : '아직 의견이 갈린 일이 없어요'}
        </Text>
        {couple.splits.map((sp, i) => (
          <View
            key={i}
            style={{
              marginTop: i === 0 ? 8 : 0,
              paddingTop: 10,
              paddingBottom: i === 0 ? 10 : 0,
              borderTopWidth: 2,
              borderStyle: 'dashed',
              borderColor: '#E5DAC8',
            }}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
              {sp.title}
            </Text>
            <View style={{ marginTop: 4, flexDirection: 'row', gap: 8 }}>
              {sp.answers.map((a, j) => (
                <Text key={j} style={[body, { flex: 1, fontSize: 13, lineHeight: 19.5 }]}>
                  <Text style={{ fontFamily: fonts.title, color: roleOf(a.label).ink }}>
                    {a.label}
                  </Text>{' '}
                  {a.said}
                </Text>
              ))}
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
          backgroundColor: colors.butterSoft,
          borderRadius: 22,
          boxShadow: shadow.paper,
          paddingTop: 24,
          paddingHorizontal: 18,
          paddingBottom: 18,
        }}
      >
        <Plate label="이번 주 함께 할 미션" tone="butter" textStyle={{ fontSize: 16 }} />
        <Text
          style={{ fontFamily: fonts.title, fontSize: 21, lineHeight: 29.4, color: colors.ink }}
        >
          {couple.question}
        </Text>
        <Text style={[body, { marginTop: 6, fontSize: 13, color: colors.ink2 }]}>
          두 사람이 같이 이야기해 보세요
        </Text>
        {onTalked && (
          // 기획서 핵심 효과 지표: 커플 리포트 후 "실제로 대화했다" 응답
          <View style={{ marginTop: 16 }}>
            <Text style={[body, { fontSize: 14 }]}>이 질문으로 실제로 이야기해 봤나요?</Text>
            <View
              accessibilityRole="radiogroup"
              style={{ marginTop: 8, flexDirection: 'row', gap: 8 }}
            >
              {(
                [
                  [true, '이야기했어요'],
                  [false, '아직이요'],
                ] as const
              ).map(([value, label]) => {
                const on = data.talked === value;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => onTalked(value)}
                    style={{
                      flex: 1,
                      height: 40,
                      borderRadius: 999,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: on ? colors.butterInk : '#FFFFFF',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.title,
                        fontSize: 15,
                        color: on ? '#FFFFFF' : colors.ink,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </>
  );
}

function WeekLink({ label, onPress }: { label: string; onPress?: () => void }) {
  if (!onPress) return <View />; // 자리만 차지하고 화면 읽기에는 안 걸린다
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} 결산 보기`}
      onPress={onPress}
      hitSlop={10}
    >
      <Text
        style={{
          fontFamily: fonts.title,
          fontSize: 15,
          color: colors.pinkInk,
          textDecorationLine: 'underline',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ReportScreen({
  data,
  heading,
  subtitle,
  back,
  onTalked,
  prev,
  next,
}: {
  data: WeeklyReport;
  heading: string;
  subtitle: string;
  back: () => void;
  onTalked?: (talked: boolean) => void;
  prev?: () => void; // 지난주 결산으로
  next?: () => void; // 다음 주 결산으로 (이번 주면 없음)
}) {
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
            backgroundColor: 'rgba(251,246,236,0.62)',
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
          onPress={back}
          style={{ alignSelf: 'flex-start' }}
        />
        <OutlineTitle size={42} style={{ marginTop: 4, alignSelf: 'center' }}>
          {heading}
        </OutlineTitle>
        <Text
          style={{
            marginTop: 8,
            textAlign: 'center',
            fontFamily: fonts.title,
            fontSize: 16,
            color: colors.ink2,
          }}
        >
          {subtitle}
        </Text>
        {(prev || next) && (
          // 지난 결산 다시 보기: 제목 아래 양옆으로 작은 글자 버튼
          <View
            style={{
              marginTop: 6,
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingHorizontal: 18,
            }}
          >
            <WeekLink label="지난주" onPress={prev} />
            <WeekLink label="다음 주" onPress={next} />
          </View>
        )}
        {data.couple && (
          <View
            accessibilityRole="tablist"
            accessibilityLabel="결산 보기"
            style={{
              marginTop: 16,
              alignSelf: 'center',
              width: 250,
              flexDirection: 'row',
              gap: 4,
              backgroundColor: colors.panel,
              borderRadius: 999,
              padding: 4,
              boxShadow: shadow.pressNeutral,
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
        )}
        {view === 'couple' && data.couple ? (
          <CoupleView data={data} onTalked={onTalked} />
        ) : (
          <MeView data={data} />
        )}
      </ScrollView>
    </Stage>
  );
}
