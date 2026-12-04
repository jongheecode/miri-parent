import { router } from 'expo-router';

import type { WeeklyReport } from '@/api';
import { ReportScreen } from '@/components/report-screen';

// 데모 결산 (Report.dc.html의 예시 그대로)
export const demoReport: WeeklyReport = {
  from: '2026-11-30',
  to: '2026-12-06',
  title: '다정한 규칙쟁이',
  titleText: '규칙을 정할 때 이유를 설명해 주는 일이 늘었어요.',
  coord: { warmth: 66, rules: 72 },
  lastCoord: { warmth: 54, rules: 58 },
  meters: [
    { label: '따뜻함', value: 62, delta: 0 },
    { label: '규칙과 설명', value: 72, delta: 14 },
    { label: '하린이 신뢰', value: 68, delta: 5 },
  ],
  stamps: ['stamp', 'miss', 'stamp', 'miss', 'stamp', 'stamp', 'stamp'],
  missed: [
    {
      day: '화',
      title: '숙제 미룰 때 “당장 해”',
      text: '예민한 편인 하린이에게는 이유 없는 지시가 스트레스로 쌓였어요.',
    },
    {
      day: '목',
      title: '친구 고민에 “응응, 그래”',
      text: '다정한 하린이는 엄마가 대충 들었다고 느꼈어요.',
    },
  ],
  tip: {
    title: '감정 먼저, 규칙은 그다음',
    text: '아이의 감정을 먼저 말로 인정해 주면, 뒤따르는 규칙을 덜 반발하며 받아들이는 경우가 많아요.',
  },
  couple: {
    parents: [
      {
        role: 'mom',
        label: '엄마',
        style: '먼저 들어 주는 편',
        coord: { warmth: 70, rules: 64 },
        answers: 5,
      },
      {
        role: 'dad',
        label: '아빠',
        style: '먼저 정해 주는 편',
        coord: { warmth: 38, rules: 74 },
        answers: 3,
      },
    ],
    harmony: 68,
    splits: [
      {
        title: 'PC방 허락',
        answers: [
          { label: '엄마', said: '6시까지 허락' },
          { label: '아빠', said: '숙제부터' },
        ],
        quote: '“아빠는 안 된다는데 엄마는 된다고 했잖아”',
      },
      {
        title: '점심시간 다툼',
        answers: [
          { label: '엄마', said: '하린이 이야기부터' },
          { label: '아빠', said: '사과부터' },
        ],
        quote: null,
      },
    ],
    question: '아이가 친구와 다퉜을 때, 우리 집은 무엇부터 물어볼까요?',
  },
};

export default function DemoReport() {
  return (
    <ReportScreen
      data={demoReport}
      heading="1주차 결산"
      subtitle="하린이가 10살 2개월이 됐어요"
      back={() => router.dismissTo('/demo')}
    />
  );
}
