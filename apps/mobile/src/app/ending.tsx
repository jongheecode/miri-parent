import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { useRetry } from '@/lib/use-retry';
import { api, type Efficacy, type Ending } from '@/api';
import { Backdrop, LoadState, Stage } from '@/components/screen';
import {
  AiPhoto,
  Choice,
  Gauge,
  OutlineTitle,
  Panel,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { balconyImage } from '@/data';
import { callName } from '@/lib/korean';
import { mindItems, scaleLabels } from '@/survey';
import { colors, fonts } from '@/theme';

// 18세 엔딩. 기억에 남을 것은 하나: 다 큰 아이가 손글씨로 쓴 편지(회고 인터뷰).
// 나머지(유형, 숫자)는 조용히 둔다. 판정하지 않고, 실제 육아를 예측하지 않는다는 고지를 붙인다
export default function EndingScreen() {
  const [e, setE] = useState<Ending | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState('엄마 아빠에게');

  const [growing, setGrowing] = useState(false); // 18살 회고 뒤에도 계속 자라는 중 (30살에 끝)
  const [attempt, retry] = useRetry(() => setError(''));

  useEffect(() => {
    api
      .me()
      .then((me) => {
        if (!me.childId) return router.replace('/');
        // 편지 받는 사람: 우리 집 부모 (혼자 키웠으면 한 사람)
        const names = ['mom', 'dad'] // 누가 열어도 같은 순서로 (엄마 먼저)
          .filter((r) => r === me.role || r === me.partnerRole)
          .map((r) => (r === 'dad' ? '아빠' : '엄마'));
        if (names.length) setTo(`${names.join(' ')}에게`);
        api
          .child(me.childId)
          .then((c) => setGrowing(c.status === 'growing'))
          .catch(() => {});
        return api.ending(me.childId).then(setE);
      })
      .catch(() => setError('엔딩을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.'));
  }, [attempt]);

  if (!e) {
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
  const called = callName(e.name);
  const prev = e.previous;

  return (
    <Stage>
      <Backdrop source={balconyImage} blur={3}>
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(251,246,236,0.55)',
          }}
        />
      </Backdrop>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 36, paddingHorizontal: 16, paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
      >
        <OutlineTitle size={40} style={{ alignSelf: 'center' }}>
          {`18살 ${called}`}
        </OutlineTitle>
        {e.closing && (
          <Text
            style={{
              marginTop: 8,
              textAlign: 'center',
              fontFamily: fonts.title,
              fontSize: 17,
              lineHeight: 24,
              color: colors.pinkInk,
            }}
          >
            {e.closing}
          </Text>
        )}
        {!!e.letter30?.length && (
          <Panel style={{ marginTop: 14, padding: 16, gap: 6 }}>
            {e.letter30.map((l) => (
              <Text
                key={l}
                style={{ fontFamily: fonts.hand, fontSize: 20, lineHeight: 27, color: colors.ink }}
              >
                {l}
              </Text>
            ))}
          </Panel>
        )}
        {e.face && (
          <AiPhoto
            uri={e.face}
            width={150}
            tilt={2}
            label={`18살 ${called}의 얼굴 사진`}
            style={{ alignSelf: 'center', marginTop: 14 }}
          />
        )}

        {/* 두 유형의 조합: 이름표 두 장 */}
        <View style={{ marginTop: 18, flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          {e.profile.map((p, i) => (
            <Text
              key={p.name}
              style={{
                fontFamily: fonts.title,
                fontSize: i === 0 ? 18 : 15,
                color: i === 0 ? '#FFFFFF' : colors.pinkInk,
                backgroundColor: i === 0 ? colors.pink : '#FFFFFF',
                borderRadius: 999,
                overflow: 'hidden',
                paddingVertical: 6,
                paddingHorizontal: 14,
                boxShadow: i === 0 ? `0 4px 0 ${colors.pinkEdge}` : '0 4px 0 #D9CCB7',
                transform: [{ rotate: i === 0 ? '-2deg' : '2deg' }],
              }}
            >
              {p.name}
            </Text>
          ))}
        </View>
        <Text
          style={{
            marginTop: 12,
            textAlign: 'center',
            fontFamily: fonts.body,
            fontSize: 14,
            lineHeight: 21,
            color: colors.ink,
          }}
        >
          {e.profile[0].text}
        </Text>

        {/* 편지: 다 큰 아이의 회고 */}
        <View
          style={{
            marginTop: 26,
            marginHorizontal: 4,
            backgroundColor: '#FFFDF8',
            borderRadius: 20,
            boxShadow: '0 6px 0 #E5DAC8, 0 16px 30px rgba(150,110,30,0.14)',
            paddingVertical: 22,
            paddingHorizontal: 20,
            transform: [{ rotate: '-0.8deg' }],
            gap: 14,
          }}
        >
          <Text style={{ fontFamily: fonts.hand, fontSize: 22, color: colors.pinkInk }}>{to}</Text>
          {e.interview.map((q) => (
            <View key={q.question}>
              <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>
                {q.question}
              </Text>
              <Text
                style={{
                  marginTop: 2,
                  fontFamily: fonts.hand,
                  fontSize: 19,
                  lineHeight: 26,
                  color: colors.ink,
                }}
              >
                {q.answer}
              </Text>
            </View>
          ))}
          <Text
            style={{
              alignSelf: 'flex-end',
              fontFamily: fonts.hand,
              fontSize: 20,
              color: colors.pinkInk,
            }}
          >
            {called}가
          </Text>
        </View>

        {prev && prev.interview.length > 0 && (
          // 기획서: 평행세계 엔딩에서 두 아이의 회고를 나란히
          <View style={{ marginTop: 18, marginHorizontal: 10, gap: 8 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink2 }}>
              처음 키운 {called}의 편지
            </Text>
            {prev.interview.map((q) => (
              <Text
                key={q.question}
                style={{ fontFamily: fonts.hand, fontSize: 17, lineHeight: 23, color: colors.ink3 }}
              >
                {q.answer}
              </Text>
            ))}
          </View>
        )}

        <Panel style={{ marginTop: 24, padding: 16, gap: 10 }}>
          <Text style={{ fontFamily: fonts.title, fontSize: 18, color: colors.ink }}>
            {prev ? '두 번 키운 아이' : '18년 동안'}
          </Text>
          <Text
            style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink2 }}
          >
            {e.answers}번 답했고, 이정표 {e.milestones}개를 함께 지났어요.
            {e.coord
              ? ` 평균으로 보면 따뜻함 ${e.coord.warmth}, 규칙 ${e.coord.rules}쯤이었어요.`
              : ''}
          </Text>
          {prev && (
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink2 }}>
              처음 키운 {called}는 {prev.profile[0]}에 가까웠어요.
            </Text>
          )}
          {e.stats.map((st, i) => (
            <View key={st.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ width: 72, fontFamily: fonts.title, fontSize: 14, color: colors.ink }}>
                {st.label}
              </Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Gauge value={st.value} color={colors.pink} height={10} />
                {prev && <Gauge value={prev.stats[i]?.value ?? 0} color="#D7C6D6" height={6} />}
              </View>
              <Text
                style={{
                  width: 28,
                  textAlign: 'right',
                  fontFamily: fonts.title,
                  fontSize: 14,
                  color: colors.ink,
                }}
              >
                {st.value}
              </Text>
            </View>
          ))}
          {prev && (
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.ink3 }}>
              분홍은 이번, 연한 줄은 처음 키웠을 때예요.
            </Text>
          )}
        </Panel>

        <MindCheck />

        <Text
          style={{
            marginTop: 16,
            fontFamily: fonts.body,
            fontSize: 12,
            lineHeight: 18,
            color: colors.ink2,
          }}
        >
          {e.notice}
        </Text>

        <View style={{ marginTop: 20, gap: 10 }}>
          {growing && (
            <PrimaryButton
              label="어른이 되는 모습 계속 지켜보기"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
            />
          )}
          <PrimaryButton
            label="같은 아이를 처음부터 다시 키우기"
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              try {
                await api.replay(e.childId);
                router.replace('/home');
              } catch {
                setError('다시 시작하지 못했어요. 한 번 더 눌러 주세요.');
              } finally {
                setBusy(false);
              }
            }}
          />
          <SecondaryButton label="성장 기록 보기" onPress={() => router.push('/timeline')} />
          {error !== '' && (
            <Text
              style={{
                textAlign: 'center',
                fontFamily: fonts.body,
                fontSize: 13,
                color: colors.down,
              }}
            >
              {error}
            </Text>
          )}
        </View>
      </ScrollView>
    </Stage>
  );
}

// 사후 마음 점검: 설문 끝에 답한 4문항을 다시 묻고 처음 답과 나란히 둔다.
// 판정하지 않는다 (기획서: 체험이 잘못된 자신감을 줄 수 있다). 못 불러오면 조용히 숨긴다
function MindCheck() {
  const [saved, setSaved] = useState<Efficacy | null>(null);
  const [now, setNow] = useState<number[]>([]);
  const picked = useRef<number[]>([]); // 빠르게 두 번 눌러도 답이 겹치지 않게 (렌더 전 값)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .efficacy()
      .then(setSaved)
      .catch(() => {});
  }, []);
  if (!saved) return null;

  const pick = async (value: number) => {
    if (picked.current.length >= mindItems.length) return;
    const next = [...picked.current, value];
    picked.current = next;
    setNow(next);
    if (next.length < mindItems.length) return;
    setBusy(true);
    setError('');
    try {
      setSaved(await api.saveEfficacy(next));
    } catch {
      picked.current = next.slice(0, -1);
      setNow(picked.current);
      setError('저장하지 못했어요. 다시 골라 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const label = (v: number | undefined) => (v ? scaleLabels[v - 1] : '');
  const title = { fontFamily: fonts.title, fontSize: 18, color: colors.ink } as const;

  if (!saved.post) {
    const k = Math.min(now.length, mindItems.length - 1);
    return (
      <Panel style={{ marginTop: 18, padding: 16, gap: 10 }}>
        <Text style={title}>18년을 키워 본 지금</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.ink2 }}>
          {`처음 설문 끝에 답했던 질문이에요. 한 번 더 답하면 처음 답과 나란히 보여 드려요. (${k + 1}/${mindItems.length})`}
        </Text>
        <Text
          accessibilityLiveRegion="polite"
          style={{ fontFamily: fonts.title, fontSize: 17, lineHeight: 24, color: colors.ink }}
        >
          {mindItems[k]}
        </Text>
        <View style={{ gap: 6 }}>
          {scaleLabels.map((l, i) => (
            <Choice key={l} label={l} disabled={busy} onPress={() => pick(i + 1)} />
          ))}
        </View>
        {error !== '' && (
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.down }}>{error}</Text>
        )}
      </Panel>
    );
  }

  const post = saved.post;
  return (
    <Panel style={{ marginTop: 18, padding: 16, gap: 12 }}>
      <Text style={title}>처음 마음과 지금</Text>
      {mindItems.map((q, i) => (
        <View key={q}>
          <Text
            style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.ink2 }}
          >
            {q}
          </Text>
          <Text style={{ marginTop: 2, fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
            {saved.pre
              ? `처음 ${label(saved.pre[i])}, 지금 ${label(post[i])}`
              : `지금 ${label(post[i])}`}
          </Text>
        </View>
      ))}
      <Text style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 18, color: colors.ink3 }}>
        자신감이 늘었다고 실제 육아를 할 준비가 됐다는 뜻은 아니에요. 줄었다면 육아를 더 가까이
        들여다봤다는 뜻일 수도 있어요.
      </Text>
    </Panel>
  );
}
