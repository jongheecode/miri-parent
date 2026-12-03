import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { api, type Change, type ChildView } from '@/api';
import { Backdrop, Stage } from '@/components/screen';
import {
  ChildAvatar,
  Chip,
  Choice,
  Gradient,
  IconButton,
  Panel,
  Plate,
  Pop,
  PrimaryButton,
} from '@/components/ui';
import { interiorImages, placeById, type PlaceId } from '@/data';
import { callName } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// 대화 (Chat.dc.html): 오늘 아이가 먼저 보낸 이벤트에 답한다. 답의 효과는 서버 규칙 엔진이 정한다
type Step = 'choose' | 'said' | 'reply';

export default function Chat() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState<Step>('choose');
  const [picked, setPicked] = useState<{ id: string; label: string } | null>(null);
  const [changes, setChanges] = useState<Change[]>([]);

  useEffect(() => {
    api
      .me()
      .then((me) => (me.childId ? api.child(me.childId).then(setChild) : router.replace('/')))
      .catch(() => setError('불러오지 못했어요.'));
  }, []);

  const send = async () => {
    if (!child?.today || !picked) return;
    try {
      const r = await api.answer(child.today.childEventId, picked.id);
      setChanges(r.changes);
      setStep('reply');
    } catch {
      setError('답을 보내지 못했어요. 다시 눌러 주세요.');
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
        {error ? (
          <Text style={{ fontFamily: fonts.body, color: colors.ink }}>{error}</Text>
        ) : (
          <ActivityIndicator color={colors.pink} />
        )}
      </View>
    );
  }

  const place = (child.place in placeById ? child.place : 'home') as PlaceId;
  const called = callName(child.name);
  const today = child.today;
  const done = !today || (today.answered && step === 'choose');
  const said = step === 'said';
  const line = done
    ? `오늘 ${called}와 나눈 이야기는 끝났어요. 내일 아침에 또 말을 걸 거예요.`
    : step === 'choose'
      ? today!.childLine
      : said
        ? picked!.label
        : '…';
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
      </View>

      {!done && step === 'choose' && (
        <Pop style={{ position: 'absolute', left: 16, right: 16, top: 248 }}>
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
        <Plate
          label={said ? '나' : child.name}
          tone={said ? 'mom' : 'pink'}
          style={{ left: 116, paddingHorizontal: 16 }}
          textStyle={{ fontSize: 17 }}
        />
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
        <Text
          accessibilityLiveRegion="polite"
          style={{ fontFamily: fonts.body, fontSize: 17, lineHeight: 17 * 1.6, color: colors.ink }}
        >
          {step === 'reply' ? `${called}가 답을 들었어요.` : line}
        </Text>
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
          <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18 }}>
            <PrimaryButton
              label="동네로 돌아가기"
              height={46}
              onPress={() => router.dismissTo('/home')}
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
