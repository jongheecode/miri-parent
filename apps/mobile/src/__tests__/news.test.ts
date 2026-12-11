import { describe, expect, test } from '@jest/globals';

import { newsOf } from '@/components/news-card';

describe('홈 소식', () => {
  test('18살에는 1부 완결, 손주 첫날에는 새 판 소식', () => {
    expect(newsOf({ ageYears: 18, name: '하린' })?.key).toBe('part1');
    expect(newsOf({ ageYears: 19, name: '하린' })).toBeNull();
    const born = newsOf({ ageYears: 0, daysOld: 0, elder: '하린: 엄마 아빠가…', name: '하준' });
    expect(born?.text).toBe('하린의 아이 하준이가 태어났어요. 이제 손주를 처음부터 키워요.');
    expect(newsOf({ ageYears: 0, daysOld: 5, elder: '하린: …', name: '하준' })).toBeNull();
  });
});
