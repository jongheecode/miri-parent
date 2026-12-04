import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { api, startRoute } from '@/api';
import { Backdrop, Stage } from '@/components/screen';
import { Choice, Gauge, IconButton, Panel, Plate } from '@/components/ui';
import { balconyImage } from '@/data';
import { scaleLabels, surveyItems } from '@/survey';
import { colors, fonts } from '@/theme';

// 성향 설문 20문항. 답은 서버로 보내 점수만 저장하고, 문항별 답은 남기지 않는다
export default function Survey() {
  const [answers, setAnswers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const i = answers.length;

  const pick = async (value: number) => {
    const next = [...answers, value];
    if (next.length < surveyItems.length) return setAnswers(next);
    setAnswers(next);
    setBusy(true);
    setError('');
    try {
      await api.survey(next);
      router.replace(await startRoute()); // 가족이 없으면 커플 연결 화면으로
    } catch {
      setAnswers(answers); // 마지막 답만 되돌려 다시 고를 수 있게
      setError('저장하지 못했어요. 다시 골라 주세요.');
    } finally {
      setBusy(false);
    }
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
        <IconButton
          icon="back"
          label="이전 문항"
          onPress={() => (i > 0 ? setAnswers(answers.slice(0, -1)) : router.back())}
        />
        <Gauge
          value={(Math.min(i, surveyItems.length) / surveyItems.length) * 100}
          color={colors.pink}
          height={12}
          style={{ flex: 1 }}
        />
        <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
          {Math.min(i + 1, surveyItems.length)}/{surveyItems.length}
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
        나는 평소에…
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
        <Plate label="성향 설문" />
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
          {surveyItems[Math.min(i, surveyItems.length - 1)]}
        </Text>
        <View style={{ marginTop: 14, gap: 8 }}>
          {scaleLabels.map((label, k) => (
            <Choice key={label} label={label} disabled={busy} onPress={() => pick(k + 1)} />
          ))}
        </View>
        {error !== '' && (
          <Text style={{ marginTop: 10, fontFamily: fonts.body, fontSize: 13, color: colors.down }}>
            {error}
          </Text>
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
        Mini-IPIP 성격 문항이에요. 다섯 가지 성향 점수만 저장하고, 문항별 답은 저장하지 않아요.
      </Text>
    </Stage>
  );
}
