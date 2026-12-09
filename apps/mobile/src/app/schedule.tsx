import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { api, ApiError, type Block, type ChildView, type ScheduleView } from '@/api';
import { LoadState, Stage } from '@/components/screen';
import { IconButton, Panel, PrimaryButton, withTap } from '@/components/ui';
import { callName, josa } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// 일과표 편집 (PRD-v2 4-1): 요일 × 시각 × 활동. 시간이 되면 홈에 알림 카드가 뜨고 아이를 보낸다.
// 빡빡하게 넣으면 아이가 더 자주 거부한다 (규칙 엔진)
const body = { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink2 } as const;
const h2 = { fontFamily: fonts.title, fontSize: 17, color: colors.ink } as const;
const days = ['월', '화', '수', '목', '금', '토', '일'];
const lengths = [30, 60, 90, 120, 180];

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const dayText = (mask: number) =>
  mask === 127 ? '매일' : mask === 31 ? '평일' : days.filter((_, i) => mask & (1 << i)).join(' ');
const lengthText = (m: number) =>
  m < 60 ? `${m}분` : m % 60 ? `${Math.floor(m / 60)}시간 반` : `${m / 60}시간`;

function Pick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={withTap(onPress, 'select')}
      style={{
        minHeight: 40,
        minWidth: 44,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: on ? 2 : 1,
        borderColor: on ? colors.pink : colors.lineStrong,
        backgroundColor: on ? colors.persimmonSoft : colors.panel,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{ fontFamily: fonts.title, fontSize: 15, color: on ? colors.pinkInk : colors.ink }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function ScheduleScreen() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [data, setData] = useState<ScheduleView | null>(null);
  const [activity, setActivity] = useState<string | null>(null);
  const [mask, setMask] = useState(0);
  const [start, setStart] = useState(17 * 60);
  const [minutes, setMinutes] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api
      .me()
      .then(async (me) => {
        if (!me.childId) return router.replace('/');
        const [c, s] = await Promise.all([api.child(me.childId), api.schedule(me.childId)]);
        setChild(c);
        setData(s);
      })
      .catch(() => setError('불러오지 못했어요.'));
  }, []);
  useEffect(load, [load]);

  if (!child || !data) {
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
  const called = callName(child.name);
  // 하루에 일정이 가장 많은 날
  const busiest = Math.max(
    0,
    ...days.map((_, i) => data.blocks.filter((b) => b.weekdays & (1 << i)).length),
  );

  const add = async () => {
    if (busy || !activity || !mask) return;
    setBusy(true);
    setError('');
    try {
      setData(await api.addBlock(child.id, { weekdays: mask, start, minutes, activity }));
      setActivity(null);
      setMask(0);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? '같은 시간에 다른 일정이 있어요. 시각이나 요일을 바꿔 주세요.'
          : '넣지 못했어요. 다시 해 주세요.',
      );
    } finally {
      setBusy(false);
    }
  };
  const remove = async (b: Block) => {
    try {
      setData(await api.removeBlock(child.id, b.id));
    } catch {
      setError('지우지 못했어요.');
    }
  };

  return (
    <Stage>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 44, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconButton
            icon="back"
            label="돌아가기"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
          />
          <Text style={{ flex: 1, fontFamily: fonts.title, fontSize: 24, color: colors.ink }}>
            {called}의 일과표
          </Text>
        </View>
        <Text style={body}>
          시간이 되면 홈에 알림이 와요. 보내면 {josa(called, '이', '가')} 순순히 가기도, 투덜대기도,
          안 가겠다고 하기도 해요. 일정이 빡빡하면 더 자주 거부해요.
        </Text>

        <Panel style={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={[h2, { flex: 1 }]}>정한 일정</Text>
            <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink2 }}>
              자유 시간 일주일 {data.freeHours}시간
            </Text>
          </View>
          {data.blocks.length === 0 ? (
            <Text style={body}>아직 정한 일정이 없어요. 아래에서 넣어 보세요.</Text>
          ) : (
            data.blocks.map((b) => (
              <View
                key={b.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 8,
                  borderTopWidth: 1,
                  borderTopColor: colors.line,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
                    {b.activity.name}
                  </Text>
                  <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.ink2 }}>
                    {dayText(b.weekdays)} {hm(b.start)}~{hm(b.start + b.minutes)}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${b.activity.name} 일정 지우기`}
                  hitSlop={8}
                  onPress={withTap(() => remove(b))}
                >
                  <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}>
                    지우기
                  </Text>
                </Pressable>
              </View>
            ))
          )}
          {busiest >= 3 && (
            <Text style={[body, { color: colors.pinkInk }]}>
              하루에 일정이 {busiest}개인 날이 있어요. 너무 빡빡하면 가기 싫어할 수 있어요.
            </Text>
          )}
        </Panel>

        <Panel style={{ padding: 14, gap: 12 }}>
          <Text style={h2}>새 일정</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {data.activities.map((a) => (
              <Pick
                key={a.id}
                label={a.name}
                on={activity === a.id}
                onPress={() => setActivity(a.id)}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {days.map((d, i) => (
              <Pick
                key={d}
                label={d}
                on={!!(mask & (1 << i))}
                onPress={() => setMask(mask ^ (1 << i))}
              />
            ))}
            <Pick label="평일" on={mask === 31} onPress={() => setMask(31)} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink2 }}>시작</Text>
            <Pick
              label="30분 앞으로"
              on={false}
              onPress={() => setStart(Math.max(6 * 60, start - 30))}
            />
            <Text
              accessibilityLabel={`시작 ${hm(start)}`}
              style={{
                fontFamily: fonts.title,
                fontSize: 22,
                color: colors.ink,
                minWidth: 64,
                textAlign: 'center',
              }}
            >
              {hm(start)}
            </Text>
            <Pick
              label="30분 뒤로"
              on={false}
              onPress={() => setStart(Math.min(21 * 60 + 30, start + 30))}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {lengths.map((m) => (
              <Pick
                key={m}
                label={lengthText(m)}
                on={minutes === m}
                onPress={() => setMinutes(m)}
              />
            ))}
          </View>
          <PrimaryButton
            label="일정 넣기"
            height={46}
            disabled={busy || !activity || !mask}
            onPress={add}
          />
          {error !== '' && <Text style={[body, { color: colors.down }]}>{error}</Text>}
        </Panel>
      </ScrollView>
    </Stage>
  );
}
