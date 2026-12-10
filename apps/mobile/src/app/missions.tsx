import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { api, ApiError, type Mission, type Missions } from '@/api';
import { LoadState, Stage } from '@/components/screen';
import { IconButton, Panel, PrimaryButton, SecondaryButton } from '@/components/ui';
import { colors, fonts } from '@/theme';

// 커플 미션과 콩 (PRD-v2 8-1): 아이를 키우는 일과 따로, 두 사람이 가까워지는 일로 콩을 모은다.
// 콩은 가족 지갑 하나에 쌓이고 동네 편의점에서 아이에게 간식을 사 줄 때 쓴다
const body = { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink2 } as const;
const MAX_BYTES = 3 * 1024 * 1024;

function Reward({ m }: { m: Mission }) {
  return (
    <Text
      style={{
        fontFamily: fonts.title,
        fontSize: 14,
        color: m.done ? colors.leaf : colors.pinkInk,
        backgroundColor: m.done ? colors.leafSoft : colors.persimmonSoft,
        borderRadius: 999,
        overflow: 'hidden',
        paddingVertical: 3,
        paddingHorizontal: 10,
      }}
    >
      {m.done ? `콩 ${m.reward}개 받음` : `콩 ${m.reward}개`}
    </Text>
  );
}

function Head({ m }: { m: Mission }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{ flex: 1, fontFamily: fonts.title, fontSize: 19, color: colors.ink }}
      >
        {m.title}
      </Text>
      <Reward m={m} />
    </View>
  );
}

function Bubble({ who, text }: { who: string; text: string }) {
  return (
    <View style={{ backgroundColor: colors.paperSunken, borderRadius: 14, padding: 12, gap: 2 }}>
      <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>{who}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink }}>
        {text}
      </Text>
    </View>
  );
}

/** 오늘의 질문, 한마디: 둘 다 쓰면 서로의 글이 열린다 */
function Writing({
  m,
  couple,
  prompt,
  placeholder,
  onSend,
}: {
  m: Mission;
  couple: boolean;
  prompt?: string;
  placeholder: string;
  onSend: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onSend(text.trim());
      setText('');
      setEditing(false);
    } catch {
      setError('보내지 못했어요. 다시 보내 주세요.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel style={{ padding: 16, gap: 10 }}>
      <Head m={m} />
      {prompt && (
        <Text style={{ fontFamily: fonts.title, fontSize: 21, lineHeight: 29, color: colors.ink }}>
          {prompt}
        </Text>
      )}
      {m.mine && <Bubble who="내 답" text={m.mine} />}
      {m.done && m.partner && <Bubble who="짝꿍 답" text={m.partner} />}
      {!m.done && (
        <>
          {couple && (
            <Text style={body}>
              {m.partnerDone
                ? '짝꿍은 이미 썼어요. 나도 쓰면 서로의 글이 열려요.'
                : m.mine
                  ? '짝꿍이 쓰면 서로의 글이 열려요.'
                  : '둘 다 쓰면 서로의 글이 열려요.'}
            </Text>
          )}
          {m.mine && !editing ? (
            <SecondaryButton
              label="고쳐 쓰기"
              height={40}
              fontSize={15}
              onPress={() => setEditing(true)}
            />
          ) : (
            <>
              <TextInput
                accessibilityLabel={placeholder}
                value={text}
                onChangeText={setText}
                placeholder={placeholder}
                placeholderTextColor={colors.ink3}
                multiline
                maxLength={300}
                style={{
                  minHeight: 64,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.lineStrong,
                  backgroundColor: colors.panel,
                  padding: 12,
                  fontFamily: fonts.body,
                  fontSize: 15,
                  color: colors.ink,
                  textAlignVertical: 'top',
                }}
              />
              <PrimaryButton
                label={m.mine ? '고쳐서 보내기' : '보내기'}
                height={44}
                disabled={busy || !text.trim()}
                onPress={send}
              />
            </>
          )}
          {error !== '' && <Text style={[body, { color: colors.down }]}>{error}</Text>}
        </>
      )}
    </Panel>
  );
}

function Selfie({
  m,
  data,
  run,
}: {
  m: Mission;
  data: Missions;
  run: (f: () => Promise<Missions>, fail: string) => Promise<void>;
}) {
  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });
    if (res.canceled) return;
    const a = res.assets[0];
    const image = a.base64 ?? (a.uri.startsWith('data:') ? a.uri : null);
    if (!image || (a.fileSize ?? 0) > MAX_BYTES) return;
    await run(
      () => api.uploadSelfie(image),
      '사진을 올리지 못했어요. 3MB보다 작은 사진을 골라 주세요.',
    );
  };
  return (
    <Panel style={{ padding: 16, gap: 10 }}>
      <Head m={m} />
      {data.photo ? (
        <>
          <Image
            source={{ uri: data.photo }}
            accessibilityLabel="오늘 같이 찍은 사진"
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14 }}
            contentFit="cover"
          />
          {!m.done && !data.photoMine && (
            <PrimaryButton
              label="사진 봤어요"
              height={44}
              onPress={() => run(api.confirmSelfie, '확인하지 못했어요.')}
            />
          )}
          {!m.done && data.photoMine && <Text style={body}>짝꿍이 사진을 보면 콩을 받아요.</Text>}
          {data.photoMine && (
            <SecondaryButton
              label="사진 지우기"
              height={40}
              fontSize={15}
              onPress={() => run(api.deleteSelfie, '지우지 못했어요.')}
            />
          )}
        </>
      ) : (
        <>
          <Text style={body}>
            오늘 둘이 같이 찍은 사진 한 장을 올려요. 사진은 우리 가족에게만 보이고, 올린 사람이
            언제든 지울 수 있어요.
          </Text>
          <SecondaryButton label="사진 고르기" icon="camera" height={44} onPress={pick} />
        </>
      )}
    </Panel>
  );
}

export default function MissionsScreen() {
  const [data, setData] = useState<Missions | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api
      .missions()
      .then(setData)
      .catch(() => setError('불러오지 못했어요.'));
  }, []);
  useEffect(load, [load]);

  const run = async (f: () => Promise<Missions>, fail: string) => {
    setError('');
    try {
      setData(await f());
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? '이미 끝났어요.' : fail);
    }
  };

  if (!data) {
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
  const by = (id: Mission['id']) => data.missions.find((m) => m.id === id)!;
  const write = (f: (t: string) => Promise<Missions>) => async (t: string) => setData(await f(t));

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
            오늘의 미션
          </Text>
          <Text
            accessibilityLabel={`가족 지갑 콩 ${data.kong}개`}
            style={{ fontFamily: fonts.title, fontSize: 20, color: colors.pinkInk }}
          >
            콩 {data.kong}
          </Text>
        </View>
        <Text style={body}>
          {data.couple
            ? '둘이 함께 하는 미션이에요. 모은 콩은 가족 지갑에 쌓이고, 동네 편의점에서 아이 간식을 사 줄 때 써요.'
            : '짝꿍이 들어오기 전까지는 혼자 해도 미션이 끝나요. 모은 콩으로 아이 간식을 사 줄 수 있어요.'}
        </Text>

        <Writing
          m={by('question')}
          couple={data.couple}
          prompt={data.question}
          placeholder="내 답 쓰기"
          onSend={write(api.answerQuestion)}
        />
        <Selfie m={by('selfie')} data={data} run={run} />
        <Writing
          m={by('note')}
          couple={data.couple}
          placeholder="오늘 짝꿍에게 고마웠던 점"
          onSend={write(api.sendNote)}
        />
        {data.missions.some((m) => m.id === 'answer') && (
          <Panel style={{ padding: 16, gap: 10 }}>
            <Head m={by('answer')} />
            <Text style={body}>
              {by('answer').done
                ? '오늘 아이 말에 답했어요.'
                : '오늘 아이가 먼저 건넨 말에 답하면 받아요. 두 사람 중 한 사람만 답해도 돼요.'}
            </Text>
            {!by('answer').done && (
              <SecondaryButton
                label="아이와 대화하러 가기"
                height={42}
                fontSize={15}
                onPress={() => router.push('/chat')}
              />
            )}
          </Panel>
        )}
        {error !== '' && <Text style={[body, { color: colors.down }]}>{error}</Text>}

        <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
          콩으로 아이와 같이 가기
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {(
            [
              ['동네 편의점', '/shop?kind=STORE'],
              ['서점', '/shop?kind=BOOKS'],
              ['장난감 가게', '/shop?kind=TOYS'],
              ['백화점 옷 가게', '/closet'],
            ] as const
          ).map(([label, href]) => (
            <SecondaryButton
              key={href}
              label={label}
              height={46}
              fontSize={16}
              style={{ width: 172 }}
              onPress={() => router.push(href)}
            />
          ))}
        </View>
      </ScrollView>
    </Stage>
  );
}
