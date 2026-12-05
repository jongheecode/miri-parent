import { describe, expect, test } from '@jest/globals';

import { routine } from '@/lib/routine';

const at = (day: number, h: number) => new Date(2026, 11, day, h, 0); // 12월 7일 월요일 … 12일 토요일
const all = new Set(['home', 'park', 'academy', 'school', 'store', 'pc', 'karaoke']);
const basic = new Set(['home', 'park', 'school']);

describe('아이의 하루 일과', () => {
  test('밤에는 집에서 잔다 (청소년은 조금 늦게)', () => {
    expect(routine(5, all, at(7, 22)).doing).toContain('자고');
    expect(routine(15, all, at(7, 22)).doing).not.toContain('자고');
    expect(routine(15, all, at(7, 23)).place).toBe('home');
  });

  test('평일 낮에는 나이에 맞는 곳', () => {
    expect(routine(1, all, at(7, 14)).doing).toContain('낮잠');
    expect(routine(3, all, at(7, 10)).where).toBe('어린이집');
    expect(routine(5, all, at(7, 10)).where).toBe('유치원');
    expect(routine(8, all, at(7, 10)).place).toBe('school');
    expect(routine(14, all, at(7, 15)).place).toBe('school');
  });

  test('열리지 않은 장소에는 가지 않는다', () => {
    expect(routine(11, all, at(7, 17)).place).toBe('pc');
    expect(routine(11, basic, at(7, 17)).place).not.toBe('pc');
    expect(routine(5, basic, at(7, 15)).place).not.toBe('academy');
  });

  test('주말에는 학교에 가지 않는다', () => {
    expect(routine(8, all, at(12, 10)).place).not.toBe('school');
    expect(routine(13, all, at(12, 19)).place).toBe('karaoke');
  });
});
