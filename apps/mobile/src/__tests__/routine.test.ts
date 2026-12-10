import { describe, expect, test } from '@jest/globals';

import { routine } from '@/lib/routine';

// 2026-12-07은 월요일, 12일은 토요일
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);
const open = new Set(['home', 'park', 'school', 'academy', 'store', 'pc', 'karaoke']);

describe('일과 (PRD-v2 3-2 대학생·청년)', () => {
  test('대학생은 낮에 강의, 월수금 저녁에 편의점 알바, 밤에는 자취방', () => {
    expect(routine(20, open, at(7, 11)).where).toBe('대학교');
    expect(routine(20, open, at(7, 18)).doing).toBe('편의점에서 아르바이트하는 중이에요');
    expect(routine(20, open, at(8, 18)).where).toBe('자취방'); // 화요일은 알바 없음
    expect(routine(20, open, at(7, 23)).asleep).toBeUndefined(); // 대학생은 늦게 잔다
  });

  test('청년은 평일 낮에 회사, 주말 저녁에는 친구들과 노래방', () => {
    expect(routine(25, open, at(7, 11)).where).toBe('회사');
    expect(routine(25, open, at(7, 18, 30)).doing).toBe('퇴근하는 중이에요');
    expect(routine(25, open, at(12, 19)).place).toBe('karaoke');
  });

  test('18살까지는 지금처럼 학교에 간다', () => {
    expect(routine(17, open, at(7, 11)).where).toBe('학교');
  });
});
