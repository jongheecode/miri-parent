import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, startRoute, type ParentingItem } from '@/api';
import { Backdrop, Stage } from '@/components/screen';
import { Choice, Gauge, IconButton, Panel, Plate } from '@/components/ui';
import { balconyImage } from '@/data';
import { scaleLabels, surveyItems } from '@/survey';
import { colors, fonts } from '@/theme';

// 성향 설문 20문항 + 양육관 설문 12문항 (기획서 화면 2). 답은 서버로 보내 점수만 저장하고, 문항별 답은 남기지 않는다
export default function Survey() {
  const [answers, setAnswers] = useState<number[]>([]);
  const [parenting, setParenting] = useState<number[]>([]);
  const [items, setItems] = useState<ParentingItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    api
      .parentingItems()
      .then(setItems)
      .catch(() => setError('양육관 문항을 불러오지 못했어요.'));
  }, [attempt]);
  const total = surveyItems.length + items.length;
  const i = answers.length + parenting.length;
  const inParenting = answers.length === surveyItems.length && items.length > 0;
  const item = inParenting ? items[Math.min(parenting.length, items.length - 1)] : null;

  const finish = async (nextAnswers: number[], nextParenting: number[]) => {
    setBusy(true);
    setError('');
    try {
      await api.survey(nextAnswers, nextParenting);
      router.replace(await startRoute()); // 가족이 없으면 커플 연결 화면으로
    } catch {
      // 마지막 답만 되돌려 다시 고를 수 있게
      setParenting(nextParenting.slice(0, -1));
      setError('저장하지 못했어요. 다시 골라 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const pick = (value: number) => {
    if (!inParenting) {
      if (answers.length < surveyItems.length) setAnswers([...answers, value]);
      return;
    }
    const next = [...parenting, value];
    setParenting(next);
    if (next.length === items.length) finish(answers, next);
  };

  const back = () => {
    if (parenting.length > 0) setParenting(parenting.slice(0, -1));
    else if (answers.length > 0) setAnswers(answers.slice(0, -1));
    else router.back();
  };

  return (
    <Stage>
      <Backdrop source={balconyImage} blur={6}>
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
      <View
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          top: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <IconButton icon="back" label="이전 문항" onPress={back} />
        <Gauge
          value={(Math.min(i, total) / Math.max(total, 1)) * 100}
          color={colors.pink}
          height={12}
          style={{ flex: 1 }}
        />
        <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
          {Math.min(i + 1, total)}/{total}
        </Text>
      </View>

      <Text
        style={{
          position: 'absolute',
          left: 20,
          right: 20,
          top: 96,
          fontFamily: fonts.title,
          fontSize: 22,
          color: colors.ink,
        }}
      >
        {inParenting ? '이럴 때 나는…' : '나는 평소에…'}
      </Text>

      <Panel
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          top: 160,
          paddingTop: 32,
          paddingHorizontal: 16,
          paddingBottom: 18,
        }}
      >
        <Plate label={inParenting ? '양육관 설문' : '성향 설문'} />
        <Text
          accessibilityLiveRegion="polite"
          style={{
            minHeight: 64,
            fontFamily: fonts.title,
            fontSize: 22,
            lineHeight: 30,
            color: colors.ink,
          }}
        >
          {item ? item.situation : surveyItems[Math.min(i, surveyItems.length - 1)]}
        </Text>
        <View style={{ marginTop: 14, gap: 8 }}>
          {item
            ? item.options.map((label, k) => (
                <Choice key={label} label={label} disabled={busy} onPress={() => pick(k)} />
              ))
            : scaleLabels.map((label, k) => (
                <Choice
                  key={label}
                  label={label}
                  disabled={busy || (answers.length === surveyItems.length && items.length === 0)}
                  onPress={() => pick(k + 1)}
                />
              ))}
        </View>
        {error !== '' && (
          <Text style={{ marginTop: 10, fontFamily: fonts.body, fontSize: 13, color: colors.down }}>
            {error}
          </Text>
        )}
        {error !== '' && items.length === 0 && (
          // 양육관 문항을 못 받으면 20번 뒤에 막히지 않게
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setError('');
              setAttempt((a) => a + 1);
            }}
            hitSlop={8}
            style={{ marginTop: 6, alignSelf: 'flex-start' }}
          >
            <Text
              style={{
                fontFamily: fonts.title,
                fontSize: 14,
                color: colors.pinkInk,
                textDecorationLine: 'underline',
              }}
            >
              다시 불러오기
            </Text>
          </Pressable>
        )}
      </Panel>

      <Text
        style={{
          position: 'absolute',
          left: 20,
          right: 20,
          bottom: 30,
          fontFamily: fonts.body,
          fontSize: 12,
          lineHeight: 18,
          color: colors.ink2,
        }}
      >
        {inParenting
          ? '정답은 없어요. 지금 내 생각에 가장 가까운 걸 골라 주세요. 평균만 저장하고, 결산에서 실제 내 답과 나란히 보여 드려요.'
          : 'Mini-IPIP 성격 문항이에요. 다섯 가지 성향 점수만 저장하고, 문항별 답은 저장하지 않아요.'}
      </Text>
    </Stage>
  );
}
