import { describe, expect, test } from '@jest/globals';

import {
  coopOutcome,
  deltaChips,
  demoAges,
  placeById,
  placeEntries,
  teacherRewards,
  zoomFor,
} from '@/data';
import { callName } from '@/lib/korean';

describe('places.json 좌표 변환', () => {
  test('0~1 비율을 지도 px(477×844)로 바꾼다: 디자인 원본의 집 영역과 같다', () => {
    expect(placeById.home.box).toEqual({ x: 0, y: 43, w: 183, h: 171 });
    expect(placeById.pc.box).toEqual({ x: 329, y: 372, w: 77, h: 90 });
  });

  test('장소 확대 위치가 디자인 원본 공식과 같고 지도 밖으로 나가지 않는다', () => {
    // 집 중심 (93,128): translate(60+195-186, 380-256) = (69 → 최대 60으로 잘림, 124 → 최대 0)
    expect(zoomFor(placeById.home.zoom)).toEqual({ x: 60, y: 0 });
    // 노래방 중심 (441,415): x = 60+195-882 = -627, 최소 60+390-954 = -504
    expect(zoomFor(placeById.karaoke.zoom)).toEqual({ x: -504, y: -450 });
  });
});

test('받침 있는 이름에만 "이"를 붙인다', () => {
  expect(callName('하린')).toBe('하린이');
  expect(callName('서아')).toBe('서아');
  expect(callName(' 도윤 ')).toBe('도윤이');
});

test('능력치 변화를 화면 칩으로 바꾼다', () => {
  expect(deltaChips({ trust: 2, rules: -1 })).toEqual([
    { stat: '신뢰', delta: '+2', up: true },
    { stat: '규칙', delta: '-1', up: false },
  ]);
});

test('선생님 답장: 아이 이야기를 먼저 들었을 때만 보너스 신뢰가 붙는다', () => {
  expect(teacherRewards(0, false).map((r) => r.stat)).toEqual(['선생님 신뢰']);
  expect(teacherRewards(0, true).map((r) => `${r.delta} ${r.stat}`)).toEqual([
    '+1 선생님 신뢰',
    '+1 하린이 신뢰',
  ]);
});

test('공동 사건: 두 집 선택 조합으로 결과가 정해지고, 변화 없는 우정은 그대로로 보인다', () => {
  const both = coopOutcome(0, 0);
  expect(both.bond).toBe(76);
  expect(both.kids).toHaveLength(2);
  const awkward = coopOutcome(0, 1);
  expect(awkward.chips.at(-1)).toEqual({ stat: '우정', delta: '그대로', up: null });
  expect(awkward.kids).toBeNull();
});

test('장소 기록: 아이가 있는 곳은 지금 상태, 10살 데모는 오늘 일과', () => {
  const ten = demoAges.find((d) => d.age === 10)!;
  expect(placeEntries('academy', ten)).toEqual([ten.text]);
  expect(placeEntries('pc', ten)[0]).toContain('16:00');
  const two = demoAges.find((d) => d.age === 2)!;
  expect(placeEntries('school', two)).toEqual(['오늘은 아직 기록이 없어요']);
});
