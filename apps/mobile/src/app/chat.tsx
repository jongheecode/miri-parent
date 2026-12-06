import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { api, ApiError, type ChildView, type TalkResult } from '@/api';
import { Backdrop, LoadState, Stage, STAGE_H } from '@/components/screen';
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
import { toRealChild } from '@/components/home-screen';
import { interiorImages, placeById, type PlaceId } from '@/data';
import { callName } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// 대화 (Chat.dc.html): 오늘 아이가 먼저 보낸 이벤트에 선택지나 직접 말하기로 답하고, 이어서 자유 대화(하루 10턴)를 한다.
// 답의 효과는 서버 규칙 엔진이 정한다. 아이 대답은 서버가 만든 문장을 그대로 보여 준다
type Step = 'choose' | 'said' | 'write' | 'reply';

export default function Chat() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState<Step>('choose');
  const [picked, setPicked] = useState<{ id: string; label: string } | null>(null);
  const [result, setResult] = useState<TalkResult | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  // 오늘 나눈 이야기: null은 불러오는 중, 'error'는 실패
  const [log, setLog] = useState<{ role: 'child' | 'parent'; text: string }[] | null | 'error'>(
    null,
  );
  const logRequest = useRef(0);
  const [place, setPlace] = useState<PlaceId>('home'); // 홈과 같은 곳 (먼저 말을 건 곳, 아니면 하루 일과)
  const [turnsLeft, setTurnsLeft] = useState<number | null>(null);

  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setError('');
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    api
      .me()
      .then((me) =>
        me.childId
          ? api.child(me.childId).then((c) => {
              setChild(c);
              setPlace(toRealChild(c).place); // 들어올 때 한 번: 대화 중에 배경이 바뀌지 않게
            })
          : router.replace('/'),
      )
      .catch(() => setError('불러오지 못했어요.'));
  }, [attempt]);

  const eventOpen = !!child?.today && !child.today.answered;

  // 선택지면 choiceId, 직접 말하기면 text. 이벤트가 끝났으면 자유 대화로 보낸다
  const send = async () => {
    if (!child || busy) return;
    const said = text.trim();
    if (step === 'write' && !said) return;
    setBusy(true);
    setError('');
    try {
      const r =
        eventOpen && child.today
          ? await api.answer(
              child.today.childEventId,
              step === 'said' && picked ? { choiceId: picked.id } : { text: said },
            )
          : await api.talk(child.id, said);
      if (child.today) setChild({ ...child, today: { ...child.today, answered: true } });
      setResult(r);
      setTurnsLeft(r.turnsLeft);
      setText('');
      setStep('reply');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError(
          child.pausedUntil
            ? '휴가 중이라 지금은 이야기할 수 없어요.'
            : child.status === 'stopped'
              ? '성장이 멈춰서 더 이야기할 수 없어요.'
              : '이미 답했어요.',
        );
      } else if (e instanceof ApiError && e.status === 429) {
        setTurnsLeft(0);
        setError('오늘 대화는 여기까지예요. 내일 또 이야기해요.');
      } else {
        setError('답을 보내지 못했어요. 다시 눌러 주세요.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (!child) {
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

  const called = callName(child.name);
  const today = child.today;
  const done = !eventOpen && step === 'choose';
  const said = step === 'said';
  const writing = step === 'write';
  const changes = result?.changes ?? [];
  // 커플: 내가 먼저 답했으면 상대를 기다린다 (12시간 안에 답이 없으면 내 답으로 진행)
  const waiting = step === 'reply' ? result?.waitingFor : done ? today?.waitingFor : null;
  const line = waiting
    ? `${waiting} 답을 기다리고 있어요. 12시간 안에 답이 없으면 내 답으로 진행해요.`
    : done
      ? `오늘 ${called}와 나눈 이야기는 끝났어요. 내일 아침에 또 말을 걸 거예요.`
      : step === 'choose'
        ? today!.childLine
        : said
          ? picked!.label
          : step === 'reply'
            ? result?.sent
              ? (result.reply ?? '…')
              : `이 말은 ${called}에게 전하지 않았어요.`
            : '';
  const now = new Date();
  const time = `${now.getHours() < 12 ? '오전' : '오후'} ${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`;

  return (
    <Stage>
      <Backdrop source={interiorImages[place]} label={`${placeById[place].name} 실내`}>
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
          onPress={() => router.dismissTo('/home')}
        />
        <Chip>{placeById[place].short}</Chip>
        <Chip>{time}</Chip>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="오늘 나눈 이야기 보기"
          onPress={() => {
            const id = ++logRequest.current;
            setLog(null);
            setLogOpen(true);
            api
              .messages(child.id)
              .then((m) => id === logRequest.current && setLog(m))
              .catch(() => id === logRequest.current && setLog('error'));
          }}
          style={{ marginLeft: 'auto' }}
        >
          <Chip>오늘 이야기</Chip>
        </Pressable>
      </View>

      {logOpen && (
        // 오늘 나눈 이야기: 아이 말은 왼쪽 손글씨, 부모 말은 오른쪽
        <Pop style={{ position: 'absolute', left: 14, right: 14, top: 70, bottom: 40, zIndex: 10 }}>
          <Panel style={{ flex: 1, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 12 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text
                accessibilityRole="header"
                style={{ fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk }}
              >
                오늘 나눈 이야기
              </Text>
              <IconButton
                icon="close"
                label="닫기"
                onPress={() => {
                  logRequest.current++; // 늦게 온 응답은 버린다
                  setLogOpen(false);
                }}
              />
            </View>
            <ScrollView
              style={{ marginTop: 8 }}
              contentContainerStyle={{ gap: 10, paddingBottom: 8 }}
            >
              {log === null && <ActivityIndicator color={colors.pink} />}
              {log === 'error' && (
                <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.ink2 }}>
                  이야기를 불러오지 못했어요. 닫았다가 다시 열어 주세요.
                </Text>
              )}
              {Array.isArray(log) && log.length === 0 && (
                <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.ink2 }}>
                  아직 오늘 나눈 이야기가 없어요.
                </Text>
              )}
              {(Array.isArray(log) ? log : []).map((m, i) => (
                <View
                  key={i}
                  style={{
                    alignSelf: m.role === 'child' ? 'flex-start' : 'flex-end',
                    maxWidth: '82%',
                    backgroundColor: m.role === 'child' ? '#FFF1F5' : '#FFF6EE',
                    borderRadius: 16,
                    paddingVertical: 8,
                    paddingHorizontal: 12,
                  }}
                >
                  <Text
                    style={
                      m.role === 'child'
                        ? {
                            fontFamily: fonts.hand,
                            fontSize: 18,
                            lineHeight: 23,
                            color: colors.pinkInk,
                          }
                        : {
                            fontFamily: fonts.body,
                            fontSize: 14,
                            lineHeight: 20,
                            color: colors.ink,
                          }
                    }
                  >
                    {m.text}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </Panel>
        </Pop>
      )}

      {!done && step === 'choose' && (
        // 아래(아이 사진 위)에 붙여서, 선택지·안내 문구가 늘면 위로 자란다
        <Pop style={{ position: 'absolute', left: 16, right: 16, bottom: STAGE_H - 506 }}>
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
            {today?.partnerAnswered && (
              <Text
                style={{
                  marginLeft: 4,
                  marginTop: -4,
                  marginBottom: 10,
                  fontFamily: fonts.body,
                  fontSize: 14,
                  color: colors.ink2,
                }}
              >
                {today.partnerAnswered}는 먼저 답했어요. 이제 내 차례예요.
              </Text>
            )}
            <View style={{ gap: 8 }}>
              {today!.choices.map((c) => (
                <Choice
                  key={c.id}
                  label={c.label}
                  onPress={() => {
                    setPicked(c);
                    setStep('said');
                  }}
                />
              ))}
              <Choice label="직접 말하기" onPress={() => setStep('write')} />
            </View>
          </Panel>
        </Pop>
      )}

      {step === 'reply' && (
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
          {changes.map((r, i) => (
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
                    color: r.delta > 0 ? colors.up : colors.down,
                  }}
                >
                  {r.delta > 0 ? `+${r.delta}` : r.delta}
                </Text>
                <Text style={{ fontFamily: fonts.title, fontSize: 18, color: colors.ink }}>
                  {r.stat}
                </Text>
              </View>
            </Pop>
          ))}
        </View>
      )}

      {step === 'reply' && !result?.notice && result?.stats && (
        // 기획서 '선택 통계': 같은 순간에 다른 부모들은 어떻게 답했는지
        <Pop delay={400} style={{ position: 'absolute', left: 16, right: 16, top: 270 }}>
          <Panel style={{ padding: 14, paddingHorizontal: 16, gap: 6 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink2 }}>
              다른 부모들은 이렇게 답했어요
            </Text>
            {result.stats.map((st) => (
              <View key={st.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.ink }}
                >
                  {st.label}
                </Text>
                <Gauge value={st.percent} color={colors.mint} height={8} style={{ width: 70 }} />
                <Text
                  style={{
                    width: 36,
                    textAlign: 'right',
                    fontFamily: fonts.title,
                    fontSize: 13,
                    color: colors.ink2,
                  }}
                >
                  {st.percent}%
                </Text>
              </View>
            ))}
          </Panel>
        </Pop>
      )}

      {step === 'reply' && result?.notice && (
        <Pop style={{ position: 'absolute', left: 16, right: 16, top: 248 }}>
          <Panel style={{ padding: 16, paddingHorizontal: 18 }}>
            <Text
              accessibilityRole="header"
              style={{
                marginBottom: 6,
                fontFamily: fonts.title,
                fontSize: 18,
                color: colors.pinkInk,
              }}
            >
              잠깐만요
            </Text>
            <Text
              style={{
                fontFamily: fonts.body,
                fontSize: 15,
                lineHeight: 15 * 1.6,
                color: colors.ink,
              }}
            >
              {result.notice}
            </Text>
          </Panel>
        </Pop>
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
        {/* 안내 문장(기다리는 중, 오늘은 끝, 전하지 않음)은 아이가 한 말이 아니라 이름표를 달지 않는다 */}
        {!(waiting || done || (step === 'reply' && result && !result.sent)) && (
          <Plate
            label={said || writing ? '나' : child.name}
            tone={said || writing ? 'mom' : 'pink'}
            style={{ left: 116, paddingHorizontal: 16 }}
            textStyle={{ fontSize: 17 }}
          />
        )}
        {!done && step === 'choose' && (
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
        {step === 'reply' && turnsLeft !== null && (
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
            오늘 {turnsLeft}번 더 이야기할 수 있어요
          </Text>
        )}
        {writing ? (
          <TextInput
            accessibilityLabel={`${called}에게 할 말`}
            placeholder={`${called}에게 하고 싶은 말을 적어 주세요`}
            placeholderTextColor="#C9A9B8"
            value={text}
            onChangeText={setText}
            maxLength={300}
            multiline
            autoFocus
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={{
              height: 84,
              fontFamily: fonts.body,
              fontSize: 17,
              lineHeight: 17 * 1.5,
              color: colors.ink,
              textAlignVertical: 'top',
              // 웹: 브라우저 기본 검은 포커스 테두리 대신 분홍 테두리 (포커스는 계속 보이게)
              outlineStyle: 'solid',
              outlineWidth: focused ? 2 : 0,
              outlineColor: colors.pink,
              borderWidth: 2,
              borderColor: focused ? colors.pink : '#F6DCE6',
              borderRadius: 14,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          />
        ) : (
          <Text
            accessibilityLiveRegion="polite"
            style={{
              fontFamily: step === 'reply' && result?.reply ? fonts.hand : fonts.body,
              fontSize: step === 'reply' && result?.reply ? 21 : 17,
              lineHeight: 17 * 1.6,
              color: colors.ink,
            }}
          >
            {line}
          </Text>
        )}
        {writing && (
          <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18 }}>
            <PrimaryButton
              label="보내기"
              height={46}
              disabled={busy || !text.trim()}
              onPress={send}
            />
          </View>
        )}
        {said && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="답 보내기"
            onPress={send}
            style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 26 }}
          >
            <Text
              style={{
                position: 'absolute',
                right: 18,
                bottom: 14,
                fontFamily: fonts.title,
                fontSize: 14,
                color: colors.pinkInk,
              }}
            >
              눌러서 보내기
            </Text>
          </Pressable>
        )}
        {(step === 'reply' || done) && (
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
              label="더 이야기하기"
              height={46}
              disabled={turnsLeft === 0}
              onPress={() => {
                setError('');
                setStep('write');
              }}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="동네로"
              height={46}
              onPress={() => router.dismissTo('/home')}
              style={{ flex: 1 }}
            />
          </View>
        )}
        {error !== '' && (
          <Text style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 13, color: colors.down }}>
            {error}
          </Text>
        )}
      </Panel>

      <ChildAvatar
        initial={child.name[0]}
        uri={child.face}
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
    </Stage>
  );
}
