import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { api, type Match, type MatchCard } from '@/api';
import { Kid } from '@/components/kid';
import { LoadState, Stage } from '@/components/screen';
import { IconButton, Panel, PrimaryButton, SecondaryButton, withTap } from '@/components/ui';
import { colors, fonts } from '@/theme';

// 커뮤니티 소개팅 주선 (PRD-v2 3-3): 성인 아이를 키우는 가족끼리 신청·수락하면 두 아이의 연애가 시작된다.
// 모르는 가족에게는 일러스트 아바타, 이름 첫 글자, 나이, 성격 한 줄만 보인다. 차단·신고가 있다
const body = { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink2 } as const;
const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

function Card({
  c,
  children,
  onBlock,
}: {
  c: MatchCard;
  children: React.ReactNode;
  onBlock: (report: boolean) => void;
}) {
  return (
    <Panel style={{ padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 56, height: 96, alignItems: 'center', justifyContent: 'flex-end' }}>
          <Kid age={c.age} look={c.look} height={92} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.title, fontSize: 18, color: colors.ink }}>
            {c.age}살
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink3 }}>
            이름 첫 글자 {c.initial}
          </Text>
          <Text style={body}>{c.about ?? '아직 성격 이야기가 없어요.'}</Text>
        </View>
      </View>
      {children}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 14 }}>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={withTap(() => onBlock(false))}>
          <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>차단</Text>
        </Pressable>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={withTap(() => onBlock(true))}>
          <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>신고</Text>
        </Pressable>
      </View>
    </Panel>
  );
}

export default function MatchScreen() {
  const [m, setM] = useState<Match | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .match()
      .then(setM)
      .catch(() => setError('불러오지 못했어요.'));
  }, []);
  useEffect(load, [load]);

  const run = async (f: () => Promise<Match>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setM(await f());
    } catch {
      setError('지금은 할 수 없어요. 둘 중 누군가 이미 만나는 사람이 있을 수 있어요.');
    } finally {
      setBusy(false);
    }
  };

  if (!m) {
    return (
      <Stage>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <LoadState
            error={error}
            onRetry={() => {
              setError('');
              load();
            }}
          />
        </View>
      </Stage>
    );
  }
  const block = (childId: number) => (report: boolean) =>
    run(() => api.matchBlock(childId, report));

  return (
    <Stage>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 44, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconButton icon="back" label="돌아가기" onPress={back} />
          <Text style={{ flex: 1, fontFamily: fonts.title, fontSize: 24, color: colors.ink }}>
            소개팅 주선
          </Text>
        </View>
        <Text style={body}>
          성인 아이를 키우는 다른 가족과 아이들 소개팅을 주선해요. 상대 가족에게는 아이 그림, 이름
          첫 글자, 나이, 성격 한 줄만 보여요. 얼굴 사진, 부모 정보, 사는 곳은 보이지 않아요.
        </Text>

        {!m.eligible ? (
          <Panel style={{ padding: 16 }}>
            <Text style={body}>19살이 넘고 만나는 사람이 없을 때 주선할 수 있어요.</Text>
          </Panel>
        ) : !m.listed ? (
          <PrimaryButton
            label="우리 아이 소개팅 주선에 올리기"
            onPress={() => run(() => api.matchList(true))}
          />
        ) : (
          <SecondaryButton
            label="주선 목록에서 내리기"
            height={44}
            fontSize={15}
            onPress={() => run(() => api.matchList(false))}
          />
        )}

        {m.incoming.length > 0 && (
          <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
            받은 신청
          </Text>
        )}
        {m.incoming.map((r) => (
          <Card key={r.id} c={r.from} onBlock={block(r.from.childId)}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton
                label="수락하기"
                height={44}
                style={{ flex: 1 }}
                disabled={busy}
                onPress={() => run(() => api.matchAnswer(r.id, true))}
              />
              <SecondaryButton
                label="거절하기"
                height={44}
                style={{ flex: 1 }}
                disabled={busy}
                onPress={() => run(() => api.matchAnswer(r.id, false))}
              />
            </View>
          </Card>
        ))}

        {m.listed && (
          <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
            주선을 기다리는 아이들
          </Text>
        )}
        {m.listed && m.candidates.length === 0 && (
          <Text style={body}>아직 주선을 기다리는 아이가 없어요. 조금 뒤에 다시 와 보세요.</Text>
        )}
        {m.candidates.map((c) => (
          <Card key={c.childId} c={c} onBlock={block(c.childId)}>
            {m.sent.includes(c.childId) ? (
              <Text style={[body, { color: colors.pinkInk }]}>
                신청했어요. 상대 가족의 답을 기다려요.
              </Text>
            ) : (
              <PrimaryButton
                label="소개팅 신청하기"
                height={44}
                disabled={busy}
                onPress={() => run(() => api.matchAsk(c.childId))}
              />
            )}
          </Card>
        ))}
        {error !== '' && <Text style={[body, { color: colors.down }]}>{error}</Text>}
      </ScrollView>
    </Stage>
  );
}
