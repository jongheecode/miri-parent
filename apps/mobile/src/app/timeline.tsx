import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { api, type Timeline } from '@/api';
import { Backdrop, Stage } from '@/components/screen';
import { IconButton, OutlineTitle, Panel } from '@/components/ui';
import { interiorImages } from '@/data';
import { colors, fonts } from '@/theme';

// 성장 기록 (기획서 화면 8). 이정표는 세로 줄 위의 날짜 도장(결산의 칭찬 도장과 같은 결),
// 기억 카드는 살짝 기운 손글씨 메모(결산의 팁 카드와 같은 결)로 아기 앨범처럼 보이게 한다
const tilts = [-1.6, 1.2, -0.8, 1.6];

function md(iso: string) {
  const [, m, d] = iso.split('-').map(Number);
  return { m, d };
}

export default function TimelineScreen() {
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .me()
      .then((me) => (me.childId ? api.timeline(me.childId).then(setData) : router.replace('/')))
      .catch(() => setError('기록을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.'));
  }, []);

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
        {error ? (
          <Text style={{ fontFamily: fonts.body, color: colors.ink }}>{error}</Text>
        ) : (
          <ActivityIndicator color={colors.pink} />
        )}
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
        <OutlineTitle size={40} style={{ marginTop: 4, alignSelf: 'center' }}>
          성장 기록
        </OutlineTitle>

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
                borderColor: '#F3B8C6',
              }}
            />
            {data.milestones.map((m) => {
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
        {data.memories.map((c, i) => (
          <View
            key={i}
            style={{
              marginTop: 14,
              marginHorizontal: 6,
              backgroundColor: '#FFFDF4',
              borderRadius: 18,
              boxShadow: '0 5px 0 #F0E3B4, 0 12px 22px rgba(150,110,30,0.12)',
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
