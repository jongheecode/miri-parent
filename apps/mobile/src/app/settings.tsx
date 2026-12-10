import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useRetry } from '@/lib/use-retry';
import { api, type Settings } from '@/api';
import { koDate } from '@/components/home-screen';
import { FaceUpload } from '@/components/face-upload';
import { NeighborhoodEdit } from '@/components/neighborhood';
import { Backdrop, LoadState, Stage } from '@/components/screen';
import { IconButton, OutlineTitle, Panel, PrimaryButton, SecondaryButton } from '@/components/ui';
import { interiorImages } from '@/data';
import { colors, fonts } from '@/theme';

// 설정 (기획서 화면 10). 카드를 여러 장 쌓지 않고 한 장의 수첩에 점선으로 나눈다(결산의 '의견이 갈린 일'과 같은 결).
// 되돌릴 수 없는 것(연결 해제·계정 삭제)은 맨 아래 조용한 글자 버튼으로 두고, 한 번 더 눌러 확인한다
const vacationDays = [3, 7, 14];
const hint = {
  marginTop: 4,
  fontFamily: fonts.body,
  fontSize: 13,
  lineHeight: 19,
  color: colors.ink2,
} as const;

function Row({ title, children, first }: { title: string; children: ReactNode; first?: boolean }) {
  return (
    <View
      style={{
        paddingVertical: 16,
        borderTopWidth: first ? 0 : 2,
        borderStyle: 'dashed',
        borderColor: '#E5DAC8',
        gap: 10,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{ fontFamily: fonts.title, fontSize: 18, color: colors.pinkInk }}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

const hourLabel = (h: number) => `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시`;

export default function SettingsScreen() {
  const [s, setS] = useState<Settings | null>(null);
  const [days, setDays] = useState(7);
  const [confirm, setConfirm] = useState<'unlink' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasFace, setHasFace] = useState<boolean | null>(null);

  const [attempt, retry] = useRetry(() => setError(''));

  useEffect(() => {
    api
      .me()
      .then((me) => setHasFace(!!me.hasFace))
      .catch(() => setError('설정을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.'));
  }, [attempt]);

  useEffect(() => {
    api
      .settings()
      .then(setS)
      .catch(() => setError('설정을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.'));
  }, [attempt]);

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
        setError('바꾸지 못했어요. 한 번 더 눌러 주세요.');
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
        <LoadState error={error} onRetry={retry} />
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
          설정
        </OutlineTitle>

        <Panel style={{ marginTop: 18, paddingHorizontal: 18, paddingVertical: 4 }}>
          <Row title="아침 알림" first>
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
                  width: 96,
                  textAlign: 'center',
                  fontFamily: fonts.title,
                  fontSize: 22,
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
            <Text style={hint}>
              아이가 먼저 건넨 말을 이 시간에 알려 드려요. 이미 답한 날은 조용히 넘어가요.
            </Text>
          </Row>

          <Row title="우리 동네">
            <NeighborhoodEdit />
          </Row>

          {hasFace !== null && (
            <Row title="내 얼굴 사진">
              {hasFace ? (
                <>
                  <Text style={hint}>
                    올려 두셨어요. 원본은 지웠고 아이 얼굴을 만드는 데만 썼어요. 그만두면 내 사진은
                    더 쓰지 않고, 두 사람 모두 그만두면 아이 얼굴은 이니셜로 돌아가요.
                  </Text>
                  <SecondaryButton
                    label="사진 사용 그만두기"
                    height={46}
                    fontSize={16}
                    disabled={busy}
                    onPress={() => run(async () => setHasFace((await api.removeFace()).hasFace))}
                  />
                </>
              ) : (
                <FaceUpload onDone={() => setHasFace(true)} />
              )}
            </Row>
          )}

          {s.childId !== null && growing && (
            <Row title="휴가">
              {s.pausedUntil ? (
                <>
                  <Text style={{ fontFamily: fonts.title, fontSize: 17, color: colors.ink }}>
                    {koDate(s.pausedUntil)}까지 쉬는 중이에요
                  </Text>
                  <SecondaryButton
                    label="휴가 끝내기"
                    height={44}
                    disabled={busy}
                    onPress={() => run(() => api.endVacation(s.childId!))}
                  />
                </>
              ) : (
                <>
                  <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
                    {vacationDays.map((d) => {
                      const on = days === d;
                      return (
                        <Pressable
                          key={d}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          onPress={() => setDays(d)}
                          style={{
                            flex: 1,
                            height: 42,
                            borderRadius: 999,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: on ? colors.pink : colors.choiceBg,
                            borderWidth: 2,
                            borderColor: on ? colors.pink : colors.choiceBorder,
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: fonts.title,
                              fontSize: 17,
                              color: on ? '#FFFFFF' : colors.ink,
                            }}
                          >
                            {d}일
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <PrimaryButton
                    label={`${days}일 쉬기`}
                    height={46}
                    disabled={busy}
                    onPress={() => run(() => api.startVacation(s.childId!, days))}
                  />
                </>
              )}
              <Text style={hint}>
                쉬는 동안은 나이도 지표도 그대로이고 아침 메시지도 오지 않아요. 한 번에 2주까지 쉴
                수 있어요.
              </Text>
            </Row>
          )}

          {s.childStatus === 'stopped' && (
            <Row title="성장이 멈췄어요">
              <Text style={hint}>
                {koDate(s.deleteOn)}까지 함께 키운 기록과 결산을 볼 수 있고, 그 뒤에는 지워져요.
              </Text>
            </Row>
          )}
        </Panel>

        {/* 되돌릴 수 없는 일: 카드 밖, 맨 아래, 글자 버튼 */}
        <View style={{ marginTop: 28, gap: 14, alignItems: 'center' }}>
          {s.partnerRole && growing && (
            <DangerLink
              label="커플 연결 해제"
              confirming={confirm === 'unlink'}
              warning="함께 키운 아이의 성장이 멈추고, 두 사람 모두 30일 동안 기록만 볼 수 있어요. 그 뒤에는 지워져요."
              confirmLabel="정말 해제하기"
              busy={busy}
              onAsk={() => setConfirm('unlink')}
              onCancel={() => setConfirm(null)}
              onConfirm={() => run(api.unlink)}
            />
          )}
          <DangerLink
            label="계정 삭제"
            confirming={confirm === 'delete'}
            warning="계정과 성향 점수, 알림 기기 정보가 지워져요. 혼자 키우는 아이는 바로 지워지고, 함께 키우던 아이는 상대에게 30일 동안 기록이 남아요."
            confirmLabel="정말 지우기"
            busy={busy}
            onAsk={() => setConfirm('delete')}
            onCancel={() => setConfirm(null)}
            onConfirm={() =>
              run(async () => {
                await api.deleteMe();
                await api.logout();
                router.replace('/');
              })
            }
          />
        </View>

        {error !== '' && (
          <Text
            style={{
              marginTop: 14,
              textAlign: 'center',
              fontFamily: fonts.body,
              fontSize: 13,
              color: colors.down,
            }}
          >
            {error}
          </Text>
        )}
      </ScrollView>
    </Stage>
  );
}

function DangerLink({
  label,
  confirming,
  warning,
  confirmLabel,
  busy,
  onAsk,
  onCancel,
  onConfirm,
}: {
  label: string;
  confirming: boolean;
  warning: string;
  confirmLabel: string;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!confirming) {
    return (
      <Pressable accessibilityRole="button" onPress={onAsk} hitSlop={8}>
        <Text
          style={{
            fontFamily: fonts.title,
            fontSize: 15,
            color: colors.ink3,
            textDecorationLine: 'underline',
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <Panel style={{ alignSelf: 'stretch', padding: 16, gap: 10 }}>
      <Text style={{ fontFamily: fonts.title, fontSize: 17, color: colors.down }}>{label}</Text>
      <Text style={hint}>{warning}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <SecondaryButton label="그만두기" height={44} onPress={onCancel} style={{ flex: 1 }} />
        <PrimaryButton
          label={confirmLabel}
          height={44}
          disabled={busy}
          onPress={onConfirm}
          style={{ flex: 1 }}
        />
      </View>
    </Panel>
  );
}
