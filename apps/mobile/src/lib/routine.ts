// 아이의 하루 일과 (기획서 '아이는 동네 지도 위에서 스스로 움직인다'). 화면에 보여 주기만 하고 상태는 바꾸지 않는다.
// 장소는 서버가 열어 둔 곳(OPEN)만 쓴다. 지도에 없는 곳(어린이집·유치원)은 집 핀에 두고 글로 알려 준다
import type { PlaceId } from '@/data';

export type Routine = {
  place: PlaceId;
  where: string; // 제목에 쓰는 장소 이름 (지도에 없는 곳 포함)
  doing: string; // 지금 하는 일
  asleep?: boolean; // 밤잠·낮잠 (홈 캐릭터가 잠든 모습)
};

const at = (place: PlaceId, where: string, doing: string): Routine => ({ place, where, doing });

/**
 * @param age 아이 나이
 * @param open 열려 있는 장소
 * @param now 지금 시각 (요일·시간)
 */
export function routine(age: number, open: Set<string>, now: Date): Routine {
  const h = now.getHours() + now.getMinutes() / 60;
  const weekend = now.getDay() === 0 || now.getDay() === 6;
  const has = (p: PlaceId) => open.has(p);
  const bedtime = age < 13 ? 21 : age < 19 ? 23 : 23.75;

  if (h >= bedtime || h < 7) return { ...at('home', '집', '쌔근쌔근 자고 있어요'), asleep: true };

  // 대학생·청년 (PRD-v2 3-2): 부모 품을 떠나 자기 일과를 산다. 캠퍼스·회사는 지도에 없는 곳
  if (age >= 19) {
    const home = age >= 23 ? '자기 집' : '자취방';
    if (weekend) {
      if (h >= 18 && h < 21 && has('karaoke'))
        return at('karaoke', '노래방', '친구들이랑 노래방에 왔어요');
      if (h >= 14 && h < 17 && has('park')) return at('park', '공원', '공원에서 산책하는 중이에요');
      return at('home', home, h < 11 ? '늦잠 자고 있어요' : '쉬면서 밀린 빨래를 하는 중이에요');
    }
    if (age < 23) {
      if (h >= 10 && h < 15) return at('home', '대학교', '대학교에서 강의 듣는 중이에요');
      const shift = [1, 3, 5].includes(now.getDay());
      if (shift && h >= 17 && h < 21 && has('store'))
        return at('store', '편의점', '편의점에서 아르바이트하는 중이에요');
      return at('home', home, h < 10 ? '수업 갈 준비 중이에요' : '자취방에서 과제하는 중이에요');
    }
    if (h >= 9 && h < 18) return at('home', '회사', '회사에서 일하는 중이에요');
    if (h >= 18 && h < 19.5) return at('home', home, '퇴근하는 중이에요');
    return at('home', home, h < 9 ? '출근 준비 중이에요' : '저녁 먹고 쉬는 중이에요');
  }

  if (age <= 1) {
    if (h >= 13 && h < 15) return { ...at('home', '집', '낮잠 자는 중이에요'), asleep: true };
    if (h >= 16 && h < 17.5 && has('park'))
      return at('park', '놀이터', '유모차 타고 산책 중이에요');
    return at(
      'home',
      '집',
      h < 9 ? '아침 먹고 뒹굴뒹굴하고 있어요' : '장난감을 만지작거리며 놀고 있어요',
    );
  }

  if (weekend) {
    if (age >= 12 && h >= 18 && h < 20 && has('karaoke'))
      return at('karaoke', '노래방', '친구들이랑 노래 부르는 중이에요');
    if (age >= 10 && h >= 14 && h < 17 && has('pc'))
      return at('pc', 'PC방', '친구들이랑 게임하는 중이에요');
    if (h >= 10 && h < 13 && has('park')) return at('park', '놀이터', '신나게 뛰어노는 중이에요');
    return at(
      'home',
      '집',
      h < 10 ? '늦잠 자고 일어나 아침 먹는 중이에요' : '집에서 뒹굴며 쉬고 있어요',
    );
  }

  if (age <= 4) {
    if (h >= 9 && h < 15) return at('home', '어린이집', '어린이집에서 친구들이랑 지내요');
    if (h >= 15.5 && h < 17.5 && has('park'))
      return at('park', '놀이터', '어린이집 끝나고 놀이터에 왔어요');
    return at(
      'home',
      '집',
      h < 9
        ? '어린이집 갈 준비 중이에요'
        : h < 17.5
          ? '어린이집에서 돌아와 간식 먹는 중이에요'
          : '저녁 먹고 씻는 중이에요',
    );
  }

  if (age <= 6) {
    if (h >= 9 && h < 14) return at('home', '유치원', '유치원에서 노는 중이에요');
    if (h >= 14.5 && h < 16 && has('academy'))
      return at('academy', '학원', '학원 수업 듣는 중이에요');
    if (h >= 16 && h < 18 && has('park'))
      return at('park', '놀이터', '놀이터에서 친구들이랑 노는 중이에요');
    return at('home', '집', h < 9 ? '유치원 갈 준비 중이에요' : '집에서 그림 그리는 중이에요');
  }

  // 초등학생부터
  const schoolEnd = age <= 12 ? 14 : 16;
  if (h >= 8.5 && h < schoolEnd && has('school'))
    return at('school', '학교', '학교에서 수업 듣는 중이에요');
  if (h >= schoolEnd && h < schoolEnd + 2 && has('academy'))
    return at('academy', '학원', '학원 수업 듣는 중이에요');
  if (age >= 10 && h >= schoolEnd + 2 && h < schoolEnd + 3.5 && has('pc'))
    return at('pc', 'PC방', '친구들이랑 게임하는 중이에요');
  if (h >= schoolEnd && h < schoolEnd + 3 && has('store') && age <= 12)
    return at('store', '편의점', '친구들이랑 간식 사 먹는 중이에요');
  if (h >= schoolEnd && h < 18 && age <= 9 && has('park'))
    return at('park', '놀이터', '학교 끝나고 놀이터에 들렀어요');
  return at(
    'home',
    '집',
    h < 8.5
      ? '학교 갈 준비 중이에요'
      : age >= 13
        ? '방에서 숙제하는 중이에요'
        : '저녁 먹고 숙제하는 중이에요',
  );
}

/** 다음에 하는 일: 지금부터 15분씩 넘겨 보며 장소나 하는 일이 바뀌는 첫 시각 (홈의 '다음 일정') */
export function nextRoutine(
  age: number,
  open: Set<string>,
  now: Date,
): (Routine & { at: Date; inMin: number }) | null {
  const cur = routine(age, open, now);
  const start = new Date(now);
  start.setMinutes(Math.ceil((now.getMinutes() + 1) / 15) * 15, 0, 0);
  for (let t = start.getTime(); t < now.getTime() + 18 * 3600_000; t += 15 * 60_000) {
    const at = new Date(t);
    const r = routine(age, open, at);
    if (r.where !== cur.where || r.doing !== cur.doing) {
      return { ...r, at, inMin: Math.round((t - now.getTime()) / 60_000) };
    }
  }
  return null;
}
