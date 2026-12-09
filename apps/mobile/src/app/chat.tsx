import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { api, ApiError, type ChildView, type TalkResult } from '@/api';
import { toRealChild } from '@/components/home-screen';
import { Icon } from '@/components/icons';
import { LoadState, Stage } from '@/components/screen';
import { ChildAvatar, feelTap, Pop } from '@/components/ui';
import { callName } from '@/lib/korean';
import { useRetry } from '@/lib/use-retry';
import { colors, fonts, shadow } from '@/theme';

// 대화: 메신저처럼 오늘 주고받은 말이 위에서 아래로 쌓인다. 아이 말은 왼쪽 손글씨, 내 말은 오른쪽.
// 아이가 먼저 건넨 말에는 선택지 카드를 누르거나 직접 써서 답하고, 그 뒤로는 자유 대화(하루 횟수 제한)를 한다.
// 답의 효과는 서버 규칙 엔진이 정하고, 화면은 그 결과(아이 대답, 지표 변화)를 말로 보여 줄 뿐이다
type Msg =
  | { kind: 'child' | 'parent'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'changes'; changes: TalkResult['changes'] }
  | { kind: 'stats'; stats: NonNullable<TalkResult['stats']> }
  | { kind: 'notice'; text: string };

/** 지표 변화는 숫자 대신 말로 (판정하지 않는다) */
const changeWord = (d: number) =>
  d > 0
    ? d >= 4
      ? '많이 늘었어요'
      : '조금 늘었어요'
    : d <= -4
      ? '많이 줄었어요'
      : '조금 줄었어요';

export default function Chat() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [error, setError] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [answered, setAnswered] = useState(false); // 이번 화면에서 오늘 이벤트에 답했다
  const [turnsLeft, setTurnsLeft] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [attempt, retry] = useRetry(() => setError(''));

  useEffect(() => {
    api
      .me()
      .then(async (me) => {
        if (!me.childId) return router.replace('/');
        const c = await api.child(me.childId);
        // 오늘 나눈 이야기를 이어서 보여 준다 (못 불러와도 대화는 된다)
        const log = await api.messages(c.id).catch(() => []);
        const list: Msg[] = log.map((m) => ({ kind: m.role, text: m.text }));
        const open = !!c.today && !c.today.answered && c.status !== 'stopped';
        if (c.today?.partnerAnswered) {
          list.push({
            kind: 'note',
            text: `${c.today.partnerAnswered}는 먼저 답했어요. 이제 내 차례예요.`,
          });
        }
        const last = list.at(-1);
        const alreadyShown = last?.kind === 'child' && last.text === c.today?.childLine;
        if (open && c.today && !alreadyShown) {
          list.push({ kind: 'child', text: c.today.childLine });
        }
        if (!open) {
          list.push({
            kind: 'note',
            text: c.today?.waitingFor
              ? `${c.today.waitingFor} 답을 기다리고 있어요. 12시간 안에 답이 없으면 내 답으로 진행해요.`
              : `오늘 ${callName(c.name)}와 나눈 이야기는 끝났어요. 더 하고 싶은 말이 있으면 아래에 써 보세요.`,
          });
        }
        setChild(c);
        setMsgs(list);
      })
      .catch(() => setError('불러오지 못했어요.'));
  }, [attempt]);

  // 새 말이 오면 아래로
  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [msgs.length, busy]);

  if (!child) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.paper,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <LoadState error={error} onRetry={retry} />
      </View>
    );
  }

  const called = callName(child.name);
  const eventOpen =
    !!child.today && !child.today.answered && !answered && child.status !== 'stopped';
  const real = toRealChild(child);
  const where = real.title.split(' · ')[0];

  // 선택지면 choiceId, 직접 쓴 말이면 text. 이벤트가 끝났으면 자유 대화로 보낸다
  const send = async (said: string, choiceId?: string) => {
    if (busy || !said.trim()) return;
    feelTap();
    setBusy(true);
    setError('');
    setText('');
    setMsgs((m) => [...m, { kind: 'parent', text: said.trim() }]);
    try {
      const r =
        eventOpen && child.today
          ? await api.answer(
              child.today.childEventId,
              choiceId ? { choiceId } : { text: said.trim() },
            )
          : await api.talk(child.id, said.trim());
      if (eventOpen) setAnswered(true);
      setTurnsLeft(r.turnsLeft);
      const next: Msg[] = [];
      if (r.waitingFor) {
        next.push({
          kind: 'note',
          text: `${r.waitingFor} 답을 기다리고 있어요. 12시간 안에 답이 없으면 내 답으로 진행해요.`,
        });
      } else if (!r.sent) {
        next.push({ kind: 'note', text: `이 말은 ${called}에게 전하지 않았어요.` });
      } else {
        next.push({ kind: 'child', text: r.reply ?? '…' });
        if (r.changes.length > 0) next.push({ kind: 'changes', changes: r.changes });
      }
      if (r.notice) next.push({ kind: 'notice', text: r.notice });
      else if (r.stats) next.push({ kind: 'stats', stats: r.stats });
      setMsgs((m) => [...m, ...next]);
    } catch (e) {
      const why =
        e instanceof ApiError && e.status === 409
          ? child.pausedUntil
            ? '휴가 중이라 지금은 이야기할 수 없어요.'
            : child.status === 'stopped'
              ? '성장이 멈춰서 더 이야기할 수 없어요.'
              : '이미 답했어요.'
          : e instanceof ApiError && e.status === 429
            ? '오늘 대화는 여기까지예요. 내일 또 이야기해요.'
            : '답을 보내지 못했어요. 다시 보내 주세요.';
      if (e instanceof ApiError && e.status === 429) setTurnsLeft(0);
      setMsgs((m) => [...m, { kind: 'note', text: why }]);
      setError(why);
    } finally {
      setBusy(false);
    }
  };

  const closed = turnsLeft === 0;

  return (
    <Stage edge={colors.paper} bg={colors.paper}>
      {/* 위: 돌아가기, 아이, 있는 곳 */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: 68,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 8,
          backgroundColor: colors.panel,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="홈으로 돌아가기"
          onPress={() => router.dismissTo('/home')}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="back" size={24} color={colors.ink} />
        </Pressable>
        <ChildAvatar
          initial={child.name[0]}
          uri={child.face}
          size={38}
          shape="circle"
          border={false}
        />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.title, fontSize: 18, color: colors.ink }}>
            {child.name}{' '}
            <Text style={{ fontSize: 14, color: colors.ink2 }}>{child.ageYears}살</Text>
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.ink2 }}>
            {where}에 있어요
          </Text>
        </View>
      </View>

      {/* 가운데: 주고받은 말 */}
      <ScrollView
        ref={scroll}
        style={{ position: 'absolute', left: 0, right: 0, top: 68, bottom: eventOpen ? 300 : 84 }}
        contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: 14, gap: 10 }}
        showsVerticalScrollIndicator={false}
      >
        {msgs.map((m, i) => (
          <Bubble key={i} m={m} called={called} child={child} />
        ))}
        {busy && (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <ChildAvatar
              initial={child.name[0]}
              uri={child.face}
              size={30}
              shape="circle"
              border={false}
            />
            <Text
              accessibilityLabel={`${called}가 답을 생각하는 중`}
              style={{
                fontFamily: fonts.hand,
                fontSize: 24,
                letterSpacing: 4,
                color: colors.ink2,
                backgroundColor: colors.panel,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 18,
                borderBottomLeftRadius: 6,
                overflow: 'hidden',
                paddingHorizontal: 14,
                paddingBottom: 4,
              }}
            >
              …
            </Text>
          </View>
        )}
      </ScrollView>

      {/* 아래: 선택지와 입력 */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: colors.paper,
          borderTopWidth: eventOpen ? 1 : 0,
          borderTopColor: colors.line,
          paddingTop: eventOpen ? 12 : 0,
          paddingHorizontal: 14,
          paddingBottom: 16,
          gap: 8,
        }}
      >
        {eventOpen && child.today && (
          <>
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink2 }}>
              어떻게 답할까요?
            </Text>
            {child.today.choices.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => send(c.label, c.id)}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? colors.persimmonSoft : colors.panel,
                  borderWidth: 1.5,
                  borderColor: pressed ? colors.pink : colors.line,
                  borderRadius: 14,
                  paddingVertical: 11,
                  paddingHorizontal: 14,
                  boxShadow: pressed ? 'none' : shadow.pressNeutral,
                  transform: [{ translateY: pressed ? 2 : 0 }],
                })}
              >
                <Text
                  style={{
                    fontFamily: fonts.body,
                    fontSize: 15,
                    lineHeight: 21,
                    color: colors.ink,
                  }}
                >
                  {c.label}
                </Text>
              </Pressable>
            ))}
          </>
        )}
        {turnsLeft !== null && turnsLeft > 0 && turnsLeft < 100 && (
          <Text
            style={{
              fontFamily: fonts.body,
              fontSize: 12,
              color: colors.ink2,
              textAlign: 'center',
            }}
          >
            오늘 {turnsLeft}번 더 이야기할 수 있어요
          </Text>
        )}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.panel,
            borderWidth: 1.5,
            borderColor: focused ? colors.pink : colors.line,
            borderRadius: 26,
            paddingLeft: 16,
            paddingRight: 6,
            minHeight: 52,
          }}
        >
          <TextInput
            accessibilityLabel={`${called}에게 할 말`}
            value={text}
            onChangeText={setText}
            editable={!busy && !closed}
            placeholder={
              closed
                ? '오늘 대화는 여기까지예요'
                : eventOpen
                  ? '직접 말하기…'
                  : `${called}에게 말 걸기…`
            }
            placeholderTextColor={colors.ink3}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => send(text)}
            returnKeyType="send"
            maxLength={200}
            style={{
              flex: 1,
              fontFamily: fonts.body,
              fontSize: 16,
              color: colors.ink,
              paddingVertical: 10,
              outlineWidth: 0,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || !text.trim() }}
            disabled={busy || !text.trim()}
            onPress={() => send(text)}
            style={{
              height: 40,
              paddingHorizontal: 16,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: text.trim() && !busy ? colors.pink : colors.paperSunken,
            }}
          >
            <Text
              style={{
                fontFamily: fonts.title,
                fontSize: 15,
                color: text.trim() && !busy ? '#FFF8F1' : colors.ink3,
              }}
            >
              보내기
            </Text>
          </Pressable>
        </View>
      </View>
    </Stage>
  );
}

function Bubble({ m, called, child }: { m: Msg; called: string; child: ChildView }) {
  if (m.kind === 'child') {
    return (
      <Pop style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '86%' }}>
        <ChildAvatar
          initial={child.name[0]}
          uri={child.face}
          size={30}
          shape="circle"
          border={false}
        />
        <View
          style={{
            flexShrink: 1,
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 18,
            borderBottomLeftRadius: 6,
            paddingVertical: 8,
            paddingHorizontal: 14,
            boxShadow: shadow.paper,
          }}
        >
          <Text
            style={{
              fontFamily: fonts.hand,
              fontSize: child.ageYears <= 7 ? 22 : 20,
              lineHeight: 28,
              color: colors.ink,
            }}
          >
            {m.text}
          </Text>
        </View>
      </Pop>
    );
  }
  if (m.kind === 'parent') {
    return (
      <View
        style={{
          alignSelf: 'flex-end',
          maxWidth: '80%',
          backgroundColor: colors.persimmonSoft,
          borderRadius: 18,
          borderBottomRightRadius: 6,
          paddingVertical: 9,
          paddingHorizontal: 14,
        }}
      >
        <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink }}>
          {m.text}
        </Text>
      </View>
    );
  }
  if (m.kind === 'note') {
    return (
      <Text
        style={{
          alignSelf: 'center',
          textAlign: 'center',
          maxWidth: '90%',
          fontFamily: fonts.body,
          fontSize: 13,
          lineHeight: 19,
          color: colors.ink2,
          backgroundColor: colors.paperSunken,
          borderRadius: 12,
          overflow: 'hidden',
          paddingVertical: 6,
          paddingHorizontal: 12,
        }}
      >
        {m.text}
      </Text>
    );
  }
  if (m.kind === 'changes') {
    return (
      <Pop delay={150} style={{ alignSelf: 'center', width: '92%' }}>
        <View
          style={{
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 16,
            padding: 12,
            gap: 6,
            boxShadow: shadow.paper,
          }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink2 }}>
            {called}에게 생긴 변화
          </Text>
          {m.changes.map((c) => (
            <View key={c.stat} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ width: 70, fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
                {c.stat}
              </Text>
              <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink }}>
                {changeWord(c.delta)}
              </Text>
              <Text
                style={{
                  fontFamily: fonts.title,
                  fontSize: 16,
                  color: c.delta > 0 ? colors.leaf : colors.ink2,
                }}
              >
                {c.delta > 0 ? '↑' : '↓'}
              </Text>
            </View>
          ))}
        </View>
      </Pop>
    );
  }
  if (m.kind === 'stats') {
    return (
      // 기획서 '선택 통계': 같은 순간에 다른 부모들은 어떻게 답했는지
      <Pop delay={300} style={{ alignSelf: 'center', width: '92%' }}>
        <View
          style={{
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 16,
            padding: 12,
            gap: 6,
          }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink2 }}>
            다른 부모들은 이렇게 답했어요
          </Text>
          {m.stats.map((st) => (
            <View key={st.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text
                numberOfLines={1}
                style={{ flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.ink }}
              >
                {st.label}
              </Text>
              <View
                style={{
                  width: 70,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.paperSunken,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{ width: `${st.percent}%`, height: '100%', backgroundColor: colors.leaf }}
                />
              </View>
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
        </View>
      </Pop>
    );
  }
  // 안전 안내: 게임의 옷을 벗고 차분하게
  return (
    <View
      style={{
        alignSelf: 'center',
        width: '92%',
        backgroundColor: '#E7EEF4',
        borderRadius: 16,
        padding: 14,
        gap: 6,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{ fontFamily: fonts.title, fontSize: 17, color: '#2B4A63' }}
      >
        잠깐만요
      </Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: '#2B4A63' }}>
        {m.text}
      </Text>
    </View>
  );
}
