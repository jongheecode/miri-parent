import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, ApiError, type PlanNow } from '@/api';
import { withTap } from '@/components/ui';
import { colors, fonts, shadow } from '@/theme';

// 일과표 알림 카드 (PRD-v2 4-2): 시간이 되면 [보내기] [오늘은 쉬게]. 아이가 거부하면 대응을 고른다.
// 커플 중 먼저 정한 쪽이 적용되고, 나중 쪽은 "이미 엄마가 정했어요"를 본다
export function PlanCard({
  childId,
  called,
  plan,
  onChange,
}: {
  childId: number;
  called: string;
  plan: PlanNow;
  onChange: (p: PlanNow | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState<string | null>(null); // 닫은 상태 (학원 연락이 새로 오면 다시 보인다)
  const run = plan.run;
  const key = plan.notice ? 'notice' : 'run';
  if (closed === key && !run?.needsReply) return null;

  const act = async (f: () => Promise<PlanNow>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onChange(await f());
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError(
          e.message.includes('정했어요')
            ? (e.message.match(/이미 [^"]*정했어요/)?.[0] ?? '이미 정해졌어요.')
            : '이미 정해졌어요.',
        );
        onChange(await api.planNow(childId).catch(() => plan));
      } else setError('보내지 못했어요. 다시 눌러 주세요.');
    } finally {
      setBusy(false);
    }
  };
  const name = plan.block.activity.name;
  const cue = plan.block.activity.cue ?? `${name} 할 시간`;

  const btn = (label: string, onPress: () => void, primary = false) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      disabled={busy}
      onPress={withTap(onPress)}
      style={({ pressed }) => ({
        flexGrow: 1,
        minHeight: 44,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
        borderWidth: primary ? 0 : 1.5,
        borderColor: colors.lineStrong,
        backgroundColor: primary ? colors.pink : colors.panel,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: busy ? 0.6 : 1,
        boxShadow: pressed ? 'none' : primary ? shadow.press : shadow.pressNeutral,
        transform: [{ translateY: pressed ? 2 : 0 }],
      })}
    >
      <Text
        style={{
          fontFamily: fonts.title,
          fontSize: primary ? 17 : 14,
          color: primary ? '#FFF8F1' : colors.ink,
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View
      accessibilityLabel="일과표 알림"
      style={{
        backgroundColor: colors.panel,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.line,
        boxShadow: shadow.paper,
        padding: run && !run.needsReply ? 10 : 14,
        gap: run && !run.needsReply ? 4 : 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text
          style={{
            fontFamily: fonts.title,
            fontSize: 13,
            color: colors.ink,
            backgroundColor: colors.butterSoft,
            borderRadius: 8,
            overflow: 'hidden',
            paddingVertical: 2,
            paddingHorizontal: 8,
          }}
        >
          일과표 {plan.at}
        </Text>
        <Text style={{ flex: 1, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
          {run ? name : plan.started ? `${cue}이에요` : `곧 ${cue}이에요`}
        </Text>
        {!run?.needsReply && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="일과표 알림 닫기"
            hitSlop={8}
            onPress={() => (run ? setClosed(key) : router.push('/schedule'))}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>
              {run ? '닫기' : '일과표'}
            </Text>
          </Pressable>
        )}
      </View>

      {run && (
        <Text
          numberOfLines={run.needsReply ? undefined : 1}
          style={{ fontFamily: fonts.hand, fontSize: 20, lineHeight: 26, color: colors.ink }}
        >
          {run.line}
        </Text>
      )}
      {plan.notice && (
        <Text
          style={{ fontFamily: fonts.title, fontSize: 15, lineHeight: 21, color: colors.pinkInk }}
        >
          {plan.notice}
        </Text>
      )}
      {run && run.by && !run.mine && (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink2 }}>
          {run.needsReply
            ? `${run.by}가 보냈는데 ${called}가 안 가겠대요.`
            : run.reply
              ? `${run.by}가 '${run.reply}'를 골랐어요.`
              : run.outcome === 'SKIPPED'
                ? `${run.by}가 오늘은 쉬게 했어요.`
                : `${run.by}가 보냈어요.`}
        </Text>
      )}

      {!run && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {btn('보내기', () => act(() => api.sendPlan(childId, plan.block.id)), true)}
          {btn('오늘은 쉬게', () => act(() => api.sendPlan(childId, plan.block.id, true)))}
        </View>
      )}
      {run?.needsReply && (
        <>
          <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.pinkInk }}>
            어떻게 할까요?
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {plan.replies.map((r) =>
              btn(r.label, () => act(() => api.replyPlan(childId, plan.block.id, r.id))),
            )}
          </View>
        </>
      )}
      {error !== '' && (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.down }}>{error}</Text>
      )}
    </View>
  );
}
