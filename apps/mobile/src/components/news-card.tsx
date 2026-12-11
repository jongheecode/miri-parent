import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { withTap } from '@/components/ui';
import { callName } from '@/lib/korean';
import { colors, fonts, shadow } from '@/theme';

/** 큰 소식이 있으면 한 줄과 갈 곳. 없으면 null */
export function newsOf(r: {
  ageYears: number;
  daysOld?: number;
  elder?: string | null;
  name: string;
}): {
  key: string;
  title: string;
  text: string;
  go?: { label: string; href: '/ending' | '/timeline' };
} | null {
  // 다음 판의 첫날: 지난 판 아이의 아이가 태어났다
  if (r.elder && (r.daysOld ?? 99) <= 1)
    return {
      key: 'newborn',
      title: '새 판이 시작됐어요',
      text: `${r.elder.split(':')[0]}의 아이 ${callName(r.name)}가 태어났어요. 이제 손주를 처음부터 키워요.`,
      go: { label: '가족 연대기 보기', href: '/timeline' },
    };
  // 18살: 1부 완결 회고가 열렸다 (아이는 계속 자란다)
  if (r.ageYears === 18)
    return {
      key: 'part1',
      title: '1부 완결',
      text: '18살 회고가 열렸어요. 아이는 계속 자라서 대학생이 돼요.',
      go: { label: '18살 회고 보기', href: '/ending' },
    };
  return null;
}

// 홈 위 소식 카드: 18살 1부 완결, 손주 탄생. 닫으면 이 화면에서는 다시 안 뜬다
export function NewsCard({ news }: { news: NonNullable<ReturnType<typeof newsOf>> }) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <View
      accessibilityLabel={news.title}
      style={{
        backgroundColor: colors.panel,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.line,
        boxShadow: shadow.paper,
        padding: 12,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, fontFamily: fonts.title, fontSize: 16, color: colors.pinkInk }}>
          {news.title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="소식 닫기"
          hitSlop={8}
          onPress={() => setClosed(true)}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 13, color: colors.ink3 }}>닫기</Text>
        </Pressable>
      </View>
      <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink }}>
        {news.text}
      </Text>
      {news.go && (
        <Pressable
          accessibilityRole="button"
          onPress={withTap(() => router.push(news.go!.href))}
          hitSlop={6}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}>
            {news.go.label}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
