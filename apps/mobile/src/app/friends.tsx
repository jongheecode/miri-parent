import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { api, ApiError, type ChildView, type Friend, type SharedEvent } from '@/api';
import { Backdrop, LoadState, Stage } from '@/components/screen';
import {
  AiPhoto,
  ChildAvatar,
  Chip,
  Choice,
  Gauge,
  IconButton,
  OutlineTitle,
  Panel,
  Plate,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { interiorImages } from '@/data';
import { callName } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// 친구네 (Friend.dc.html의 실제 버전, V2 소셜 1단계): 아는 가족과 연결하고 두 집 공동 사건을 같이 정한다.
// 결과(우정·신뢰 변화)는 서버 규칙 데이터가 정한다
const levelName: Record<Friend['level'], string> = {
  AWKWARD: '서먹한 사이',
  ACQUAINTANCE: '아는 사이',
  FRIEND: '친구',
  BEST: '단짝',
};
const BEST_FROM = 75;
const body = { fontFamily: fonts.body, color: colors.ink } as const;
const h2 = { fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk } as const;

function hourText(iso: string) {
  const d = new Date(iso);
  const h = d.getHours();
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시`;
}

function Invite({ onJoined }: { onJoined: (f: Friend[]) => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Panel style={{ marginTop: 16, padding: 16, gap: 10 }}>
      <Text accessibilityRole="header" style={h2}>
        친구네와 연결하기
      </Text>
      <Text style={[body, { fontSize: 14, lineHeight: 21, color: colors.ink2 }]}>
        아는 가족을 초대하면 두 아이가 친구가 되고, 두 아이 사이에 생긴 일을 두 집이 같이 정해요.
        같은 주에 태어났으면 같은 반이 돼요.
      </Text>
      {code ? (
        <Text
          selectable
          accessibilityLabel={`친구 초대 코드 ${code.split('').join(' ')}`}
          style={{
            textAlign: 'center',
            fontFamily: fonts.title,
            fontSize: 34,
            letterSpacing: 6,
            color: colors.pinkInk,
          }}
        >
          {code}
        </Text>
      ) : (
        <PrimaryButton
          label="초대 코드 만들기"
          height={46}
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            try {
              setCode((await api.friendInvite()).code);
            } catch {
              setError('코드를 만들지 못했어요.');
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          accessibilityLabel="받은 친구 초대 코드"
          value={typed}
          onChangeText={(t) => setTyped(t.toUpperCase())}
          placeholder="받은 코드"
          placeholderTextColor={colors.ink3}
          autoCapitalize="characters"
          maxLength={6}
          style={{
            flex: 1,
            minWidth: 0,
            height: 46,
            borderRadius: 14,
            borderWidth: 2,
            borderColor: colors.choiceBorder,
            backgroundColor: colors.choiceBg,
            paddingHorizontal: 14,
            fontFamily: fonts.title,
            fontSize: 18,
            color: colors.ink,
          }}
        />
        <SecondaryButton
          label="연결하기"
          height={46}
          disabled={busy || typed.trim().length !== 6}
          onPress={async () => {
            setBusy(true);
            setError('');
            try {
              onJoined(await api.friendJoin(typed.trim()));
            } catch (e) {
              setError(
                e instanceof ApiError && e.status === 404
                  ? '코드를 찾지 못했어요.'
                  : '연결하지 못했어요.',
              );
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
      {error !== '' && (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.down }}>{error}</Text>
      )}
    </Panel>
  );
}

export default function Friends() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [event, setEvent] = useState<SharedEvent | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .me()
      .then(async (me) => {
        if (!me.childId) return router.replace('/');
        const [c, f, e] = await Promise.all([
          api.child(me.childId),
          api.friends(),
          api.sharedEvent(),
        ]);
        setChild(c);
        setFriends(f);
        setEvent(e);
      })
      .catch(() => setError('불러오지 못했어요.'));
  }, []);
  useEffect(load, [load]);

  if (!child || !friends) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.blush,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <LoadState
          error={error}
          onRetry={() => {
            setError('');
            load();
          }}
        />
      </View>
    );
  }
  const me = callName(child.name);
  // 열린 사건이 있으면 그 사건의 친구네를 보여 준다 (친구네가 여럿일 때 머리와 사건이 어긋나지 않게)
  const friend = friends.find((f) => f.familyId === event?.friendFamilyId) ?? friends[0];

  const pick = async (i: number) => {
    if (!event || busy) return;
    setBusy(true);
    try {
      setEvent(await api.sharedPick(event.id, i));
      setFriends(await api.friends());
    } catch {
      setError('보내지 못했어요. 다시 골라 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stage>
      <Backdrop source={interiorImages.park} blur={5}>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <IconButton
            icon="back"
            label="동네 지도로 돌아가기"
            onPress={() => router.dismissTo('/home')}
          />
          {friend && <Chip>{`${callName(friend.name)}네와 함께`}</Chip>}
          {friend && <Chip>{friend.classmates ? '같은 반' : '동네 친구'}</Chip>}
        </View>

        {!friend ? (
          <>
            <OutlineTitle size={40} style={{ marginTop: 4, alignSelf: 'center' }}>
              친구네
            </OutlineTitle>
            <Invite onJoined={setFriends} />
          </>
        ) : (
          <>
            <View
              style={{
                marginTop: 20,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ alignItems: 'center', gap: 4 }}>
                <ChildAvatar initial={child.name[0]} uri={child.face} size={64} />
                <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
                  {me}네
                </Text>
              </View>
              <Text
                style={{
                  fontFamily: fonts.title,
                  fontSize: 15,
                  color: '#FFFFFF',
                  backgroundColor: colors.pink,
                  borderRadius: 999,
                  overflow: 'hidden',
                  paddingVertical: 4,
                  paddingHorizontal: 14,
                }}
              >
                {levelName[friend.level]}
              </Text>
              <View style={{ alignItems: 'center', gap: 4 }}>
                <ChildAvatar initial={friend.name[0]} uri={friend.face} size={64} />
                <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
                  {callName(friend.name)}네
                </Text>
              </View>
            </View>
            <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.ink2 }}>
                단짝까지
              </Text>
              <Gauge value={friend.bond} color={colors.mint} height={12} style={{ flex: 1 }} />
              <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}>
                {friend.bond >= BEST_FROM ? '단짝이에요' : `${BEST_FROM - friend.bond}점 남음`}
              </Text>
            </View>

            {!event ? (
              <Panel style={{ marginTop: 20, padding: 16 }}>
                <Text style={[body, { fontSize: 14, lineHeight: 21, color: colors.ink2 }]}>
                  아직 같이 정할 일이 없어요. 두 아이가 가까워질수록 같이 겪는 일이 자주 생겨요.
                </Text>
              </Panel>
            ) : (
              <Panel
                style={{
                  marginTop: 28,
                  paddingTop: 30,
                  paddingHorizontal: 16,
                  paddingBottom: 16,
                  gap: 8,
                }}
              >
                <Plate label="두 집 공동 사건" tone="butter" />
                <Text
                  accessibilityRole="header"
                  style={{ fontFamily: fonts.title, fontSize: 21, color: colors.ink }}
                >
                  {event.title}
                </Text>
                <Text style={[body, { fontSize: 14, lineHeight: 21, color: colors.ink2 }]}>
                  {event.facts}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.hand,
                    fontSize: 20,
                    lineHeight: 26,
                    color: colors.pinkInk,
                  }}
                >
                  {event.line}
                </Text>

                {event.myPick === null && !event.result && (
                  <>
                    <Text style={[h2, { marginTop: 4 }]}>우리 집은 어떻게 할까요?</Text>
                    {event.choices.map((c, i) => (
                      <Choice key={c} label={c} disabled={busy} onPress={() => pick(i)} />
                    ))}
                    <Text style={[body, { fontSize: 12, color: colors.ink2 }]}>
                      {hourText(event.deadline)}까지 고르지 않으면 우리 집 양육 성향대로 정해져요.
                    </Text>
                  </>
                )}

                {event.myPick !== null && !event.result && (
                  <View style={{ backgroundColor: '#E6F7F0', borderRadius: 16, padding: 12 }}>
                    <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.mintInk }}>
                      {event.friendName}네가 고르는 중
                    </Text>
                    <Text style={[body, { marginTop: 4, fontSize: 13 }]}>
                      우리 집: {event.choices[event.myPick]}
                    </Text>
                  </View>
                )}

                {event.result && (
                  <View style={{ marginTop: 6, gap: 6 }}>
                    {event.result.photo && (
                      // 기획서: 사건이 끝나면 두 아이가 함께 나온 우정 사진
                      <AiPhoto
                        uri={event.result.photo}
                        width={270}
                        height={180}
                        tilt={-1.5}
                        label={`${me}와 ${event.friendName}가 함께 나온 우정 사진`}
                        style={{ alignSelf: 'center', marginVertical: 6 }}
                      />
                    )}
                    <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk }}>
                      {event.result.title}
                    </Text>
                    <Text style={[body, { fontSize: 13 }]}>우리 집: {event.result.myChoice}</Text>
                    <Text style={[body, { fontSize: 13 }]}>
                      {event.friendName}네: {event.result.friendChoice}
                      {event.result.friendAuto ? ' (시간이 지나 양육 성향대로 정해졌어요)' : ''}
                    </Text>
                    <Text
                      style={{
                        fontFamily: fonts.title,
                        fontSize: 15,
                        color:
                          event.result.friendship > 0
                            ? colors.up
                            : event.result.friendship < 0
                              ? colors.down
                              : colors.ink3,
                      }}
                    >
                      {event.result.friendship === 0
                        ? '우정 그대로'
                        : `우정 ${event.result.friendship > 0 ? '+' : ''}${event.result.friendship}`}
                    </Text>
                    {event.result.chat.map((line, i) => (
                      <Text
                        key={i}
                        style={{
                          fontFamily: fonts.hand,
                          fontSize: 18,
                          lineHeight: 24,
                          color: i === 0 ? colors.pinkInk : colors.mintInk,
                        }}
                      >
                        {i === 0 ? me : event.friendName}: {line}
                      </Text>
                    ))}
                    {event.result.stats && (
                      <Text style={[body, { fontSize: 12, color: colors.ink2 }]}>
                        같은 일을 겪은 부모들:{' '}
                        {event.choices.map((c, i) => `${c} ${event.result!.stats![i]}%`).join(', ')}
                      </Text>
                    )}
                  </View>
                )}
              </Panel>
            )}
          </>
        )}
        {error !== '' && (
          <Text style={{ marginTop: 10, fontFamily: fonts.body, fontSize: 13, color: colors.down }}>
            {error}
          </Text>
        )}
      </ScrollView>
    </Stage>
  );
}
