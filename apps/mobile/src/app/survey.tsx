import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api, startRoute, type ParentingItem } from '@/api';
import { Backdrop, Stage } from '@/components/screen';
import { Choice, Gauge, IconButton, Panel, Plate } from '@/components/ui';
import { balconyImage } from '@/data';
import { mindItems, scaleLabels, surveyItems } from '@/survey';
import { colors, fonts } from '@/theme';

// 성향 설문 20문항 + 양육관 설문 12문항 (기획서 화면 2) + 마음 점검 4문항(사전 측정).
// 성향·양육관은 서버에서 점수만 저장하고 문항별 답은 남기지 않는다. 마음 점검은 엔딩에서 비교하려고 답을 남긴다
export default function Survey() {
  const [answers, setAnswers] = useState<number[]>([]);
  const [parenting, setParenting] = useState<number[]>([]);
  const [mind, setMind] = useState<number[]>([]);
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
  const total = surveyItems.length + items.length + mindItems.length;
  const i = answers.length + parenting.length + mind.length;
  const inMind = items.length > 0 && parenting.length === items.length;
  const inParenting = answers.length === surveyItems.length && items.length > 0 && !inMind;
  const item = inParenting ? items[Math.min(parenting.length, items.length - 1)] : null;

  const finishing = useRef(false); // 마지막 답을 두 번 눌러도 한 번만 보낸다
  const finish = async (nextMind: number[]) => {
    if (finishing.current) return;
    finishing.current = true;
    setBusy(true);
    setError('');
    try {
      await api.survey(answers, parenting, nextMind);
      router.replace(await startRoute()); // 가족이 없으면 커플 연결 화면으로
    } catch {
      // 마지막 답만 되돌려 다시 고를 수 있게
      setMind(nextMind.slice(0, -1));
      finishing.current = false;
      setError('저장하지 못했어요. 다시 골라 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const pick = (value: number) => {
    if (!inParenting && !inMind) {
      if (answers.length < surveyItems.length) setAnswers([...answers, value]);
      return;
    }
    if (inParenting) {
      setParenting([...parenting, value]);
      return;
    }
    const next = [...mind, value];
    setMind(next);
    if (next.length === mindItems.length) finish(next);
  };

  const back = () => {
    if (mind.length > 0) setMind(mind.slice(0, -1));
    else if (parenting.length > 0) setParenting(parenting.slice(0, -1));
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
        {inMind ? '지금 내 마음은…' : inParenting ? '이럴 때 나는…' : '나는 평소에…'}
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
        <Plate label={inMind ? '마음 점검' : inParenting ? '양육관 설문' : '성향 설문'} />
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
          {item
            ? item.situation
            : inMind
              ? mindItems[Math.min(mind.length, mindItems.length - 1)]
              : surveyItems[Math.min(i, surveyItems.length - 1)]}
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
        {inMind
          ? '18살 엔딩에서 같은 질문을 한 번 더 드려요. 처음 답과 나란히 보여 드릴 뿐, 점수를 매기지 않아요.'
          : inParenting
            ? '정답은 없어요. 지금 내 생각에 가장 가까운 걸 골라 주세요. 평균만 저장하고, 결산에서 실제 내 답과 나란히 보여 드려요.'
            : 'Mini-IPIP 성격 문항이에요. 다섯 가지 성향 점수만 저장하고, 문항별 답은 저장하지 않아요.'}
      </Text>
    </Stage>
  );
}
