import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { api, type Settings } from '@/api';
import { koDate } from '@/components/home-screen';
import { Backdrop, Stage } from '@/components/screen';
import {
  Choice,
  IconButton,
  OutlineTitle,
  Panel,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { interiorImages } from '@/data';
import { colors, fonts } from '@/theme';

// 설정 (기획서 화면 10): 알림 시간, 휴가 모드, 커플 해제, 계정 삭제.
// 되돌릴 수 없는 것(해제·삭제)은 한 번 더 눌러 확인한다
const h2 = { fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk } as const;
const note = {
  marginTop: 6,
  fontFamily: fonts.body,
  fontSize: 13,
  lineHeight: 20,
  color: colors.ink2,
} as const;
const vacationDays = [3, 7, 14];

function Card({ children }: { children: ReactNode }) {
  return <Panel style={{ marginTop: 16, padding: 16, gap: 10 }}>{children}</Panel>;
}

const hourLabel = (h: number) => `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시`;

export default function SettingsScreen() {
  const [s, setS] = useState<Settings | null>(null);
  const [days, setDays] = useState(7);
  const [confirm, setConfirm] = useState<'unlink' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .settings()
      .then(setS)
      .catch(() => setError('설정을 불러오지 못했어요.'));
  }, []);

  const run = useCallback(
    async (job: () => Promise<Settings | void>) => {
      if (busy) return;
      setBusy(true);
      setError('');
      try {
        const next = await job();
        if (next) setS(next);
        setConfirm(null);
      } catch {
        setError('바꾸지 못했어요. 다시 눌러 주세요.');
      } finally {
        setBusy(false);
      }
    },
    [busy],
  );

  if (!s) {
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
  const growing = s.childStatus === 'growing';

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
          설정
        </OutlineTitle>

        <Card>
          <Text accessibilityRole="header" style={h2}>
            아침 알림
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SecondaryButton
              label="더 일찍"
              height={42}
              fontSize={15}
              disabled={busy || s.pushHour <= 6}
              onPress={() => run(() => api.setPushHour(s.pushHour - 1))}
              style={{ flex: 1 }}
            />
            <Text
              accessibilityLiveRegion="polite"
              style={{
                width: 92,
                textAlign: 'center',
                fontFamily: fonts.title,
                fontSize: 20,
                color: colors.ink,
              }}
            >
              {hourLabel(s.pushHour)}
            </Text>
            <SecondaryButton
              label="더 늦게"
              height={42}
              fontSize={15}
              disabled={busy || s.pushHour >= 22}
              onPress={() => run(() => api.setPushHour(s.pushHour + 1))}
              style={{ flex: 1 }}
            />
          </View>
          <Text style={note}>
            아이가 먼저 보낸 말을 이 시간에 알려 드려요. 이미 답했으면 알리지 않아요.
          </Text>
        </Card>

        {s.childId !== null && growing && (
          <Card>
            <Text accessibilityRole="header" style={h2}>
              휴가 모드
            </Text>
            {s.pausedUntil ? (
              <>
                <Text style={[note, { marginTop: 0, fontSize: 15, color: colors.ink }]}>
                  {koDate(s.pausedUntil)}까지 휴가 중이에요.
                </Text>
                <SecondaryButton
                  label="휴가 끝내기"
                  disabled={busy}
                  onPress={() => run(() => api.endVacation(s.childId!))}
                />
              </>
            ) : (
              <>
                <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
                  {vacationDays.map((d) => (
                    <View key={d} style={{ flex: 1 }}>
                      <Choice
                        label={`${d}일`}
                        onPress={() => setDays(d)}
                        style={
                          days === d
                            ? { borderColor: colors.pink, backgroundColor: '#FFFFFF' }
                            : undefined
                        }
                      />
                    </View>
                  ))}
                </View>
                <PrimaryButton
                  label={`${days}일 동안 쉬기`}
                  height={46}
                  disabled={busy}
                  onPress={() => run(() => api.startVacation(s.childId!, days))}
                />
              </>
            )}
            <Text style={note}>
              휴가 동안은 나이와 지표가 그대로이고 아침 메시지가 오지 않아요. 최대 2주까지 쉴 수
              있어요.
            </Text>
          </Card>
        )}

        {s.childStatus === 'stopped' && (
          <Card>
            <Text accessibilityRole="header" style={h2}>
              성장이 멈췄어요
            </Text>
            <Text style={note}>
              {koDate(s.deleteOn)}까지 함께 키운 기록과 결산을 볼 수 있고, 그 뒤에는 지워져요.
            </Text>
          </Card>
        )}

        {s.partnerRole && growing && (
          <Card>
            <Text accessibilityRole="header" style={h2}>
              커플 연결 해제
            </Text>
            <Text style={note}>
              연결을 끊으면 함께 키운 아이의 성장이 멈추고, 두 사람 모두 30일 동안 기록만 볼 수
              있어요. 그 뒤에는 지워져요.
            </Text>
            {confirm === 'unlink' ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <SecondaryButton
                  label="취소"
                  height={44}
                  onPress={() => setConfirm(null)}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label="정말 해제하기"
                  height={44}
                  disabled={busy}
                  onPress={() => run(api.unlink)}
                  style={{ flex: 1 }}
                />
              </View>
            ) : (
              <SecondaryButton
                label="연결 해제하기"
                height={44}
                onPress={() => setConfirm('unlink')}
              />
            )}
          </Card>
        )}

        <Card>
          <Text accessibilityRole="header" style={h2}>
            계정 삭제
          </Text>
          <Text style={note}>
            계정과 성향 점수, 알림 기기 정보가 지워져요. 혼자 키우는 아이는 바로 지워지고, 함께
            키우던 아이는 상대에게 30일 동안 기록이 남아요.
          </Text>
          {confirm === 'delete' ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <SecondaryButton
                label="취소"
                height={44}
                onPress={() => setConfirm(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="정말 지우기"
                height={44}
                disabled={busy}
                onPress={() =>
                  run(async () => {
                    await api.deleteMe();
                    await api.logout();
                    router.replace('/');
                  })
                }
                style={{ flex: 1 }}
              />
            </View>
          ) : (
            <SecondaryButton
              label="계정 삭제하기"
              height={44}
              onPress={() => setConfirm('delete')}
            />
          )}
        </Card>

        {error !== '' && (
          <Text style={{ marginTop: 12, fontFamily: fonts.body, fontSize: 13, color: colors.down }}>
            {error}
          </Text>
        )}
      </ScrollView>
    </Stage>
  );
}
