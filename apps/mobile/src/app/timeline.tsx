import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { api, type Timeline } from '@/api';
import { koDate } from '@/components/home-screen';
import { Backdrop, Stage } from '@/components/screen';
import { IconButton, OutlineTitle, Panel } from '@/components/ui';
import { interiorImages } from '@/data';
import { colors, fonts } from '@/theme';

// 성장 타임라인 (기획서 화면 8): 지나온 이정표와 기억 카드. 기억 카드는 18살 회고의 재료가 된다
const h2 = { marginTop: 22, fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk } as const;
const small = { fontFamily: fonts.body, fontSize: 12, color: colors.ink2 } as const;

export default function TimelineScreen() {
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .me()
      .then((me) => (me.childId ? api.timeline(me.childId).then(setData) : router.replace('/')))
      .catch(() => setError('기록을 불러오지 못했어요.'));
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

        <Text accessibilityRole="header" style={h2}>
          이정표
        </Text>
        {data.milestones.length === 0 && (
          <Text style={[small, { marginTop: 8 }]}>아직 지나온 이정표가 없어요.</Text>
        )}
        {data.milestones.map((m) => (
          <Panel key={m.date + m.childLine} style={{ marginTop: 10, padding: 14 }}>
            <Text style={small}>
              {koDate(m.date)} · {m.ageYears}살
            </Text>
            <Text
              style={{
                marginTop: 4,
                fontFamily: fonts.hand,
                fontSize: 20,
                lineHeight: 26,
                color: colors.pinkInk,
              }}
            >
              {m.childLine}
            </Text>
            {m.answers.length === 0 ? (
              <Text style={[small, { marginTop: 6 }]}>아직 답하지 않았어요.</Text>
            ) : (
              m.answers.map((a, i) => (
                <Text
                  key={i}
                  style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 14, color: colors.ink }}
                >
                  <Text style={{ fontFamily: fonts.title, color: colors.ink2 }}>{a.label}</Text>{' '}
                  {a.said}
                </Text>
              ))
            )}
          </Panel>
        ))}

        <Text accessibilityRole="header" style={h2}>
          기억 카드
        </Text>
        <Text style={[small, { marginTop: 4 }]}>아이가 오래 기억할 순간들이에요.</Text>
        {data.memories.length === 0 && (
          <Text style={[small, { marginTop: 8 }]}>아직 기억 카드가 없어요.</Text>
        )}
        {data.memories.map((c, i) => (
          <Panel key={i} style={{ marginTop: 10, padding: 14 }}>
            {c.childSaid !== null ? (
              <>
                {c.date && <Text style={small}>{koDate(c.date)}</Text>}
                <Text
                  style={{
                    marginTop: 4,
                    fontFamily: fonts.hand,
                    fontSize: 18,
                    lineHeight: 24,
                    color: colors.pinkInk,
                  }}
                >
                  {c.childSaid}
                </Text>
                <Text
                  style={{ marginTop: 4, fontFamily: fonts.body, fontSize: 14, color: colors.ink }}
                >
                  {c.parentSaid}
                </Text>
              </>
            ) : (
              <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.ink }}>
                {c.text}
              </Text>
            )}
          </Panel>
        ))}
      </ScrollView>
    </Stage>
  );
}
