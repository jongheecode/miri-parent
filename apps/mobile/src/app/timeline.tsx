import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { useRetry } from '@/lib/use-retry';
import { api, type Timeline } from '@/api';
import { Backdrop, LoadState, Stage } from '@/components/screen';
import { AiPhoto, Gauge, IconButton, OutlineTitle, Panel } from '@/components/ui';
import { interiorImages } from '@/data';
import { josa } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// 성장 기록 (기획서 화면 8). 이정표는 세로 줄 위의 날짜 도장(결산의 칭찬 도장과 같은 결),
// 기억 카드는 살짝 기운 손글씨 메모(결산의 팁 카드와 같은 결)로 아기 앨범처럼 보이게 한다
const tilts = [-1.6, 1.2, -0.8, 1.6];

type Graduation = Timeline['graduations'][number];

// 구간 졸업 (2·6·12살): 이정표 줄 사이에 끼우는 앨범 한 장. 숫자 대신 막대 두 줄(연한 줄이 구간 첫날)
function GraduationCard({ g }: { g: Graduation }) {
  return (
    <View
      style={{
        marginBottom: 16,
        marginLeft: 4,
        backgroundColor: '#FFFFFF',
        borderRadius: 22,
        borderWidth: 3,
        borderColor: '#E5DAC8',
        boxShadow: `0 5px 0 #D9CCB7, 0 14px 26px rgba(200,90,120,0.14)`,
        paddingVertical: 16,
        paddingHorizontal: 16,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {g.photo && (
          // 졸업 앨범: 그 나이 얼굴 사진
          <AiPhoto uri={g.photo} width={78} tilt={-3} label={`${g.ageYears}살 얼굴 사진`} />
        )}
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 22, color: colors.pinkInk }}>
            {`${g.fromAge}~${g.ageYears}살 졸업`}
          </Text>
          <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>
            {md(g.date).m}월 {md(g.date).d}일
          </Text>
        </View>
      </View>
      {g.stats.map((st) => (
        <View key={st.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ width: 66, fontFamily: fonts.title, fontSize: 13, color: colors.ink }}>
            {st.label}
          </Text>
          <View style={{ flex: 1, gap: 3 }}>
            <Gauge value={st.from} color="#E3D3E0" height={6} />
            <Gauge value={st.to} color={colors.pink} height={9} />
          </View>
        </View>
      ))}
      {g.stats.length > 0 && (
        <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.ink3 }}>
          연한 줄은 {g.fromAge}살 때, 분홍 줄은 {g.ageYears}살이 된 날이에요.
        </Text>
      )}
      {g.milestones > 0 && (
        <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink2 }}>
          이정표 {g.milestones}개를 함께 지났어요.
        </Text>
      )}
      <Text style={{ fontFamily: fonts.hand, fontSize: 19, lineHeight: 25, color: colors.ink }}>
        {g.next}
      </Text>
    </View>
  );
}

function md(iso: string) {
  const [, m, d] = iso.split('-').map(Number);
  return { m, d };
}

export default function TimelineScreen() {
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState('');

  const [attempt, retry] = useRetry(() => setError(''));

  useEffect(() => {
    api
      .me()
      .then((me) => (me.childId ? api.timeline(me.childId).then(setData) : router.replace('/')))
      .catch(() => setError('기록을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.'));
  }, [attempt]);

  if (!data) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.blush,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <LoadState error={error} onRetry={retry} />
      </View>
    );
  }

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
          onPress={() => router.dismissTo('/home')}
          style={{ alignSelf: 'flex-start' }}
        />
        <OutlineTitle size={40} style={{ marginTop: 4, alignSelf: 'center' }}>
          성장 기록
        </OutlineTitle>

        {!!data.chronicle?.length && (
          <Panel style={{ marginTop: 14, padding: 14, gap: 6 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 17, color: colors.ink }}>
              가족 연대기
            </Text>
            {data.chronicle.map((g) => (
              <Text
                key={`${g.generation}-${g.name}`}
                style={{
                  fontFamily: g.current ? fonts.title : fonts.body,
                  fontSize: 15,
                  lineHeight: 22,
                  color: g.current ? colors.pinkInk : colors.ink2,
                }}
              >
                {`${g.generation}대 ${g.name}`}
                {g.parents.length === 2
                  ? ` (${josa(g.parents[0], '과', '와')} ${g.parents[1]}의 아이)`
                  : ''}
              </Text>
            ))}
          </Panel>
        )}

        {data.milestones.length === 0 ? (
          <Text
            style={{
              marginTop: 24,
              textAlign: 'center',
              fontFamily: fonts.body,
              fontSize: 14,
              color: colors.ink2,
            }}
          >
            첫 이정표가 오면 여기에 하나씩 쌓여요.
          </Text>
        ) : (
          <View style={{ marginTop: 22 }}>
            {/* 세로 줄: 이정표는 시간 순서라 줄로 잇는다 */}
            <View
              style={{
                position: 'absolute',
                left: 27,
                top: 20,
                bottom: 20,
                borderLeftWidth: 3,
                borderStyle: 'dashed',
                borderColor: '#D9CCB7',
              }}
            />
            {[
              ...data.graduations.map((g) => ({ key: g.date + '0', g })),
              ...data.milestones.map((m) => ({ key: m.date + '1', m })),
            ]
              .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
              .map((item) => {
                if ('g' in item) return <GraduationCard key={item.key} g={item.g} />;
                const m = item.m;
                const { m: month, d } = md(m.date);
                return (
                  <View
                    key={m.date + m.childLine}
                    style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}
                  >
                    <View
                      accessibilityLabel={`${month}월 ${d}일`}
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 28,
                        backgroundColor: colors.pink,
                        borderWidth: 3,
                        borderColor: '#FFFFFF',
                        boxShadow: `0 3px 0 ${colors.pinkEdge}`,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: fonts.title,
                          fontSize: 12,
                          lineHeight: 13,
                          color: '#FFFFFF',
                        }}
                      >
                        {month}월
                      </Text>
                      <Text
                        style={{
                          fontFamily: fonts.title,
                          fontSize: 20,
                          lineHeight: 22,
                          color: '#FFFFFF',
                        }}
                      >
                        {d}
                      </Text>
                    </View>
                    <Panel style={{ flex: 1, padding: 14 }}>
                      <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>
                        {m.ageYears}살 때
                      </Text>
                      <Text
                        style={{
                          marginTop: 2,
                          fontFamily: fonts.hand,
                          fontSize: 21,
                          lineHeight: 27,
                          color: colors.pinkInk,
                        }}
                      >
                        {m.childLine}
                      </Text>
                      {m.answers.length === 0 ? (
                        <Text
                          style={{
                            marginTop: 6,
                            fontFamily: fonts.body,
                            fontSize: 13,
                            color: colors.ink2,
                          }}
                        >
                          아직 답하지 않았어요
                        </Text>
                      ) : (
                        m.answers.map((a, i) => (
                          <Text
                            key={i}
                            style={{
                              marginTop: 6,
                              fontFamily: fonts.body,
                              fontSize: 14,
                              lineHeight: 20,
                              color: colors.ink,
                            }}
                          >
                            <Text style={{ fontFamily: fonts.title, color: colors.ink2 }}>
                              {a.label}
                            </Text>{' '}
                            {a.said}
                          </Text>
                        ))
                      )}
                    </Panel>
                  </View>
                );
              })}
          </View>
        )}

        <Text
          accessibilityRole="header"
          style={{ marginTop: 26, fontFamily: fonts.title, fontSize: 21, color: colors.ink }}
        >
          {data.memories.length > 0 ? '아이가 기억하는 순간' : '아직 아이가 기억하는 순간이 없어요'}
        </Text>
        {data.memories.length === 0 && (
          <Text
            style={{
              marginTop: 6,
              fontFamily: fonts.body,
              fontSize: 13,
              lineHeight: 19,
              color: colors.ink2,
            }}
          >
            아이가 건넨 말에 답하면, 아이 마음에 남은 말이 여기에 한 장씩 쌓여요.
          </Text>
        )}
        {data.memories.map((c, i) => (
          <View
            key={i}
            style={{
              marginTop: 14,
              marginHorizontal: 6,
              backgroundColor: '#FFFDF8',
              borderRadius: 18,
              boxShadow: '0 5px 0 #E5DAC8, 0 12px 22px rgba(150,110,30,0.12)',
              paddingVertical: 14,
              paddingHorizontal: 16,
              transform: [{ rotate: `${tilts[i % tilts.length]}deg` }],
            }}
          >
            {c.childSaid !== null ? (
              <>
                <Text
                  style={{
                    fontFamily: fonts.hand,
                    fontSize: 19,
                    lineHeight: 25,
                    color: colors.ink,
                  }}
                >
                  “{c.childSaid}”
                </Text>
                <Text
                  style={{
                    marginTop: 6,
                    fontFamily: fonts.body,
                    fontSize: 13,
                    lineHeight: 19,
                    color: colors.ink2,
                  }}
                >
                  그때 들은 말: {c.parentSaid}
                </Text>
                {c.date && (
                  <Text
                    style={{
                      marginTop: 4,
                      fontFamily: fonts.title,
                      fontSize: 12,
                      color: colors.ink3,
                    }}
                  >
                    {md(c.date).m}월 {md(c.date).d}일
                  </Text>
                )}
              </>
            ) : (
              <Text
                style={{ fontFamily: fonts.hand, fontSize: 18, lineHeight: 24, color: colors.ink }}
              >
                {c.text}
              </Text>
            )}
          </View>
        ))}
      </ScrollView>
    </Stage>
  );
}
