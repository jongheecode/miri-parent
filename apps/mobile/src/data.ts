// Phase 2 목업 데이터. data/*.json을 그대로 읽고, JSON에 없는 화면 문구는 디자인 원본(design/reference)에서 옮겼다.
// Phase 4에서 서버 API로 바뀐다.
import placesJson from '@data/places.json';
import events from '@data/sample-events.json';

export { events };

export const MAP_W = 477; // 지도 이미지 768×1360을 높이 844에 맞춘 폭
export const MAP_H = 844;
export const MAP_SCROLL0 = 60; // 처음에 왼쪽으로 스크롤된 양

export type PlaceId = 'home' | 'park' | 'academy' | 'school' | 'store' | 'pc' | 'karaoke';
export type Pt = { x: number; y: number };

const toMap = (p: Pt): Pt => ({ x: Math.round(p.x * MAP_W), y: Math.round(p.y * MAP_H) });

export const mapImage = require('@art/map/town-map.png');
export const coverSign = {
  label: placesJson.coverSign.label,
  ...toMap(placesJson.coverSign.rect),
  w: Math.round(placesJson.coverSign.rect.w * MAP_W),
  h: Math.round(placesJson.coverSign.rect.h * MAP_H),
};

export const interiorImages: Record<PlaceId, number> = {
  home: require('@art/interiors/home.jpg'),
  park: require('@art/interiors/park.jpg'),
  academy: require('@art/interiors/academy.jpg'),
  school: require('@art/interiors/school.jpg'),
  store: require('@art/interiors/store.jpg'),
  pc: require('@art/interiors/pc.jpg'),
  karaoke: require('@art/interiors/karaoke.jpg'),
};
export const balconyImage = require('@art/interiors/balcony.jpg');

// 잠긴 장소의 "N살부터" 표 위치 (장소 영역 기준 px, 디자인 원본 값)
const lockTags: Partial<Record<PlaceId, Pt & { text: string }>> = {
  academy: { x: 103, y: 93, text: '5살부터' },
  school: { x: 125, y: 110, text: '7살부터' },
  store: { x: 42, y: 84, text: '7살부터' },
  pc: { x: 38, y: 46, text: '10살부터' },
  karaoke: { x: 16, y: 80, text: '12살' },
};

export const places = placesJson.places.map((p) => {
  const id = p.id as PlaceId;
  const box = {
    ...toMap(p.hotspot),
    w: Math.round(p.hotspot.w * MAP_W),
    h: Math.round(p.hotspot.h * MAP_H),
  };
  return {
    id,
    short: p.short,
    name: p.name,
    unlockAge: p.unlockAge,
    box,
    label: toMap(p.labelAnchor),
    zoom: toMap(p.zoomCenter),
    lockTag: lockTags[id],
    frame: p.interiorFrame,
  };
});
export type Place = (typeof places)[number];
export const placeById = Object.fromEntries(places.map((p) => [p.id, p])) as Record<PlaceId, Place>;

// 데모 나이별 아이 상태. 위치·대사는 places.json, 나머지 문구는 Main.dc.html
const ageCopy: Record<number, { sub: string; text: string; time: string }> = {
  2: {
    sub: '집에서 지내요',
    text: '간식 먹을 시간이에요. 놀이터에 나가자고 조를지도 몰라요.',
    time: '오후 2:52',
  },
  5: {
    sub: '유치원 다녀요',
    text: '유치원 끝나고 놀이터에 왔어요. 4시엔 학원 미술 수업이 있어요.',
    time: '오후 2:52',
  },
  7: {
    sub: '초등학교 1학년',
    text: '오늘 받아쓰기 시험이 있었어요. 1시 반에 끝나요.',
    time: '오후 12:40',
  },
  10: {
    sub: '초등학교 4학년',
    text: '끝나면 민준이랑 PC방에 가기로 했어요 · 18:00까지',
    time: '오후 2:52',
  },
  12: {
    sub: '초등학교 6학년',
    text: '노래방이 열렸어요. 친구들이 주말에 같이 가자고 했대요.',
    time: '오후 2:52',
  },
};
export const demoAges = placesJson.demoChildByAge.map((d) => ({
  age: d.age,
  at: d.place as PlaceId,
  pt: toMap(d.pos),
  say: d.say,
  title: d.title,
  ...ageCopy[d.age],
}));
export type DemoAge = (typeof demoAges)[number];

export const routeAcademyToPc = placesJson.demoRouteAcademyToPc.map(toMap);

// 10살 데모에서 장소에 들어가면 보이는 오늘 기록 (Main.dc.html)
const log10: Record<PlaceId, string[]> = {
  home: ['07:40 집을 나섰어요', '19:00 가족 저녁 예정'],
  school: ['08:20 등교', '12:10 점심시간에 도윤이와 다툼 · 선생님 문자'],
  academy: ['14:30~16:00 수학 수업', '오늘 단원평가가 있어요'],
  store: ['13:45 하굣길에 젤리를 샀어요 · 1,500원'],
  pc: ['16:00 민준이랑 오기로 했어요 · 18:00까지 약속'],
  park: ['오늘은 아직 안 갔어요'],
  karaoke: ['12살부터 열려요'],
};
export function placeEntries(place: PlaceId, cfg: DemoAge): string[] {
  if (place === cfg.at) return [cfg.text];
  if (place === 'karaoke' && cfg.age >= 12) return ['주말에 친구들이랑 가자고 했대요'];
  if (cfg.age === 10) return log10[place];
  if (place === 'home') return ['아침에 함께 집을 나섰어요'];
  return ['오늘은 아직 기록이 없어요'];
}

// 능력치 키 → 화면 이름
export const statNames: Record<string, string> = {
  trust: '신뢰',
  autonomy: '자율',
  rules: '규칙',
  teacherTrust: '선생님 신뢰',
  childTrust: '하린이 신뢰',
  friendship: '우정',
};
export function deltaChips(delta: Record<string, number | undefined>) {
  return Object.entries(delta)
    .filter((e): e is [string, number] => typeof e[1] === 'number')
    .map(([k, v]) => ({ stat: statNames[k] ?? k, delta: v > 0 ? `+${v}` : `${v}`, up: v > 0 }));
}

// 선생님 답장 보상: 기본 변화 + 아이 이야기를 먼저 들었으면 보너스
export function teacherRewards(reply: number, asked: boolean) {
  const r = events.teacher_lunch_fight.replies[reply];
  const bonus = 'bonusIfAsked' in r && asked ? r.bonusIfAsked : {};
  return deltaChips({ ...r.delta, ...bonus });
}

// 두 집 공동 사건: 결과(우정·신뢰 변화, bond, 아이들 대화)는 coop_lunch_fight, 설명 문장은 Friend.dc.html
const coop = events.coop_lunch_fight;
export const coopOurs = [
  { label: '하린이 이야기부터 들어 줄래요', short: coop.ours[0] },
  { label: '하린이에게 먼저 사과하라고 할래요', short: coop.ours[1] },
  { label: '둘 다 잘못했다고 혼낼래요', short: coop.ours[2] },
];
export const coopTheirs = [
  { label: '이야기부터', short: coop.theirs[0] },
  { label: '사과부터', short: coop.theirs[1] },
];
export const coopStats = coop.choiceStatsDemo;
const coopText = [
  [
    '두 집 모두 아이 말부터 들어 주니, 아이들도 서로 사정을 알게 됐어요.',
    '도윤이는 억울해하고, 하린이는 괜히 미안해해요. 다음 공동 사건에서 다시 가까워질 수 있어요.',
  ],
  [
    '도윤이네는 이야기부터 들었는데 우리 집만 사과를 시켰어요. 하린이는 나만 혼났다고 느껴요.',
    '사과는 했지만 왜 미안한지는 모른 채 끝났어요. 겉으로는 화해, 속으로는 아직 서먹해요.',
  ],
  [
    '도윤이는 위로받았는데 하린이는 혼났어요. 하린이가 도윤이를 살짝 피하기 시작해요.',
    '둘 다 혼나니까 오히려 같이 투덜대며 가까워졌어요. 우정은 올랐지만 부모 신뢰는 떨어졌어요.',
  ],
];
export function coopOutcome(ours: number, theirs: number) {
  const o = coop.outcomes[ours][theirs] as {
    title: string;
    delta: Record<string, number>;
    bond: number;
    kidsChat?: string[];
  };
  const chips: { stat: string; delta: string; up: boolean | null }[] = deltaChips(o.delta);
  // 변화가 없는 우정도 '그대로'로 보여 준다
  if (!('friendship' in o.delta))
    chips.push({ stat: statNames.friendship, delta: '그대로', up: null });
  return {
    title: o.title,
    text: coopText[ours][theirs],
    chips,
    bond: o.bond,
    kids: o.kidsChat ?? null,
  };
}
export const parentMsgs = [
  '하린 어머님, 도윤이랑 이야기해 봤어요. 도윤이도 필통 던진 거 미안하대요. 토요일에 애들 놀이터에서 같이 놀게 할까요?',
  '하린 어머님, 저희도 도윤이한테 사과부터 하라고 했어요. 애들 사이 풀리게 토요일에 놀이터에서 만나게 할까요?',
];

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const ZOOM = 2;
// 장소를 누르면 지도를 2배로 키워 그 장소를 화면(390×844) 가운데쯤(195, 380)으로 가져온다. 지도 밖이 보이지 않게 자른다
export function zoomFor(c: Pt) {
  return {
    x: clamp(MAP_SCROLL0 + 195 - ZOOM * c.x, MAP_SCROLL0 + 390 - MAP_W * ZOOM, MAP_SCROLL0),
    y: clamp(380 - ZOOM * c.y, -MAP_H, 0),
  };
}

// 실제 아이가 장소에 있을 때 지도 핀 위치: places.json의 demoChildByAge 좌표(장소별 첫 값), 없으면 이름표 아래
export function pinFor(place: PlaceId): Pt {
  const demo = demoAges.find((d) => d.at === place);
  if (demo) return demo.pt;
  const p = placeById[place];
  return { x: p.label.x, y: p.label.y + 60 };
}
