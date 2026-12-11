// 서버 REST API (server/src/main/kotlin/com/miriparent/api/Api.kt)
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// 실기기에서는 .env의 EXPO_PUBLIC_API_URL에 컴퓨터의 LAN 주소를 넣는다 (예: http://192.168.0.10:8080)
export const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080');

const KEY = 'miri.accessToken';
// 웹에는 SecureStore가 없어서 localStorage를 쓴다 (웹은 개발 미리보기용)
const store = {
  get: () =>
    Platform.OS === 'web'
      ? Promise.resolve(globalThis.localStorage?.getItem(KEY) ?? null)
      : SecureStore.getItemAsync(KEY),
  set: (v: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(globalThis.localStorage?.setItem(KEY, v))
      : SecureStore.setItemAsync(KEY, v),
  clear: () =>
    Platform.OS === 'web'
      ? Promise.resolve(globalThis.localStorage?.removeItem(KEY))
      : SecureStore.deleteItemAsync(KEY),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  const token = await store.get();
  const res = await fetch(API_BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) await store.clear();
  if (!res.ok) throw new ApiError(res.status, await res.text());
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export type Axis = 'ACTIVITY' | 'SENSITIVITY' | 'CURIOSITY' | 'PERSISTENCE' | 'KINDNESS';
export type Source = 'PARENT1' | 'PARENT2' | 'OWN';
export type Temperament = {
  activity: number;
  sensitivity: number;
  curiosity: number;
  persistence: number;
  kindness: number;
};
export type Me = {
  userId: number;
  hasTraits: boolean;
  familyId: number | null;
  childId: number | null;
  role: Role | null;
  partnerRole: Role | null; // 커플로 연결됐으면 상대
  inviteCode: string | null;
  hasFace?: boolean; // 내 얼굴 사진을 올렸는지
};
export type ParentingItem = { situation: string; options: string[] };
/** 아이가 부르는 이름: mom 엄마, dad 아빠 */
export type Role = 'mom' | 'dad';
export type TodayEvent = {
  childEventId: number;
  eventId: string;
  answered: boolean;
  childLine: string;
  choices: { id: string; label: string }[];
  waitingFor?: string | null; // 내가 먼저 답했고 상대('아빠')를 기다린다
  partnerAnswered?: string | null; // 상대('엄마')가 먼저 답했다
};
export type ChildView = {
  id: number;
  name: string;
  ageYears: number;
  stage: 'INFANT' | 'TODDLER' | 'SCHOOL' | 'TEEN' | 'COLLEGE' | 'ADULT';
  daysOld: number;
  temperament: Record<Axis, number>;
  source: Record<Axis, Source>;
  mood: string[];
  place: string;
  places: Record<string, 'LOCKED' | 'AVAILABLE' | 'OPEN' | 'CLOSED'>;
  today: TodayEvent | null;
  grandparentCare: boolean;
  status?: 'growing' | 'stopped' | 'ended';
  pausedUntil?: string | null; // 휴가 중이면 마지막 날 (YYYY-MM-DD)
  deleteOn?: string | null; // 성장이 멈춘 아이가 지워지는 날
  daysAway?: number; // 마지막으로 답한 날부터 지난 날 (2 이상이면 어제를 놓쳤다)
  todayDiff?: { stat: string; up: boolean }[]; // 어제보다 달라진 지표의 방향
  face?: string | null; // 지금 나이 얼굴 사진 (AI 생성, data URI). 사진이 없는 가족은 null
  personality?: string | null; // 요즘 모습 한 줄 (성격 경로, 판정 없이)
  path?: string | null; // 성격 경로 id (캐릭터 자세에만)
  placeNames?: Record<string, string>; // 우리 동네 실제 장소 이름 (내 화면에서만)
  elder?: string | null; // 지난 판의 우리 아이(지금은 젊은 부모)가 건네는 한마디
  look?: { skin: string; hair: string; shirt: string; longHair: boolean }; // 홈 캐릭터 생김새
};
export type Settings = {
  pushHour: number;
  mode: 'solo' | 'couple' | null;
  partnerRole: Role | null;
  childId: number | null;
  childStatus: 'growing' | 'stopped' | 'ended' | null;
  pausedUntil: string | null;
  deleteOn: string | null;
};
export type Timeline = {
  milestones: {
    date: string;
    ageYears: number;
    childLine: string;
    answers: { label: string; said: string }[];
  }[];
  memories: {
    date: string | null;
    childSaid: string | null;
    parentSaid: string | null;
    text: string;
  }[];
  /** 가족 연대기: 세대가 둘 이상일 때만 (1대 하린 → 2대 서아) */
  chronicle?: { generation: number; name: string; parents: string[]; current: boolean }[];
  /** 2·6·12살이 되는 날 앞 구간을 졸업한다 */
  graduations: {
    fromAge: number;
    ageYears: number;
    date: string;
    stats: { label: string; from: number; to: number }[];
    milestones: number;
    next: string;
    photo?: string | null; // 졸업 앨범: 그 나이 얼굴 사진
  }[];
};
export type Efficacy = { pre: number[] | null; post: number[] | null };
export type Change = { stat: string; delta: number };
/** 답·대화의 결과. sent=false면 안전 안내로 대신해 아이에게 전해지지 않았다 */
export type TalkResult = {
  reply: string | null;
  emotion: string | null;
  changes: Change[];
  mood: string[];
  turnsLeft: number;
  notice: string | null;
  sent: boolean;
  waitingFor?: string | null; // 커플: 상대를 기다린다. 아직 지표 변화 없음
  stats?: { label: string; percent: number }[] | null; // 다른 부모들의 선택 비율 (응답이 적으면 없음)
};

export type Coord = { warmth: number; rules: number };
export type EndingStat = { label: string; value: number };
/** 18세 엔딩 (GET /children/{id}/ending) */
export type Ending = {
  childId: number;
  name: string;
  profile: { name: string; text: string }[];
  interview: { question: string; answer: string }[];
  stats: EndingStat[];
  answers: number;
  coord: Coord | null;
  milestones: number;
  previous: {
    childId: number;
    profile: string[];
    stats: EndingStat[];
    interview: { question: string; answer: string }[];
  } | null;
  notice: string;
  closing?: string | null; // 이 판이 어떻게 끝났는지 (손주 탄생, 30살 독립)
  letter30?: string[] | null; // 30살 독립한 어른의 짧은 편지
  face?: string | null; // 18살 얼굴 사진
};
export type Friend = {
  familyId: number;
  childId: number;
  name: string;
  ageYears: number;
  bond: number; // 0~100
  level: 'AWKWARD' | 'ACQUAINTANCE' | 'FRIEND' | 'BEST';
  classmates: boolean;
  face?: string | null; // 친구 아이 얼굴 사진 (친구에게만)
};
/** 두 집 공동 사건 (내 집 시점) */
export type SharedEvent = {
  id: number;
  title: string;
  facts: string;
  line: string;
  friendName: string;
  friendFamilyId: number;
  choices: string[];
  myPick: number | null;
  friendPicked: boolean;
  deadline: string;
  result: {
    title: string;
    myChoice: string;
    friendChoice: string;
    friendAuto: boolean;
    friendship: number;
    trust: number;
    chat: string[];
    bondBefore: number;
    bondAfter: number;
    stats: number[] | null;
    photo?: string | null; // 우정 사진 (두 집 모두 사진을 올렸을 때)
  } | null;
};
/** 주간 결산 (GET /children/{id}/report) */
export type WeeklyReport = {
  from: string;
  to: string;
  title: string;
  titleText: string;
  coord: Coord | null;
  lastCoord: Coord | null;
  meters: { label: string; value: number; delta: number | null }[];
  stamps: ('stamp' | 'miss' | 'none')[]; // 월~일
  missed: { day: string; title: string; text: string }[];
  tip: { title: string; text: string };
  couple: {
    parents: {
      role: Role;
      label: string;
      style: string | null;
      coord: Coord | null;
      answers: number;
    }[];
    harmony: number | null;
    splits: { title: string; answers: { label: string; said: string }[]; quote: string | null }[];
    question: string;
  } | null;
  talked?: boolean | null; // 이번 주 질문으로 실제로 이야기했는지 (내 답)
  startCoord?: Coord | null; // 양육관 설문으로 본 '처음 생각한 나'
  hasEarlier?: boolean; // 지난주 결산으로 넘길 수 있는지
  personality?: string | null; // 요즘 모습 한 줄
  schedule?: string | null; // 일과표 한 줄: 보낸 일정, 거부, 자주 쓴 대응
  shopping?: string | null; // 같이 장 보기 한 줄: '이번 주 간식 3번, 조를 때 대부분 사 줬어요.'
};

// 앱 캐시(콩): 커플 미션으로 모아 가족 지갑에 쌓고, 동네 편의점에서 쓴다 (PRD-v2 8-1)
export type Mission = {
  id: 'question' | 'selfie' | 'note' | 'answer';
  title: string;
  reward: number;
  done: boolean;
  mine: string | null;
  partner: string | null; // 둘 다 쓴 뒤에만 보인다
  partnerDone: boolean;
};
export type Missions = {
  kong: number;
  couple: boolean;
  question: string;
  photo: string | null;
  photoMine: boolean;
  missions: Mission[];
};
export type ShopItem = { id: string; name: string; price: number };
export type Shop = {
  kong: number;
  open: boolean;
  left: number;
  wanted: ShopItem;
  line: string;
  items: ShopItem[];
  budget: number;
  kind: ShopKind;
  title: string;
  minAge: number;
  soothed: boolean; // 조를 때마다 바로 사 줘서 더 크게 조른다 ('보상으로 달래기')
};
export type ShopKind = 'STORE' | 'BOOKS' | 'TOYS';
export type ShopReply = 'BUY' | 'SUGGEST' | 'NO' | 'CHOOSE';
export type Cloth = { id: string; name: string; price: number; shirt: string; owned: boolean };
export type Closet = {
  kong: number;
  wearing: string | null;
  items: Cloth[];
  teen: boolean;
  baseShirt: string; // 원래 옷 색
};
// 일과표 (PRD-v2 4장): 부모가 블록을 넣고, 시간이 되면 보내고, 거부하면 대응한다
export type Activity = {
  id: string;
  name: string;
  place: 'ACADEMY' | 'PARK' | 'HOME';
  cue?: string; // '영어 학원 갈 시간', '책 읽을 시간'
};
export type Block = {
  id: number;
  weekdays: number;
  start: number;
  minutes: number;
  activity: Activity;
};
export type ScheduleView = { blocks: Block[]; activities: Activity[]; freeHours: number };
export type Outcome = 'WENT' | 'GRUDGING' | 'REFUSED' | 'LATE' | 'STAYED' | 'SKIPPED' | 'SNEAKED';
export type PlanNow = {
  block: Block;
  at: string;
  started: boolean;
  run: {
    first: Outcome;
    outcome: Outcome;
    line: string;
    by: string | null;
    mine: boolean;
    reply: string | null;
    needsReply: boolean;
  } | null;
  replies: { id: string; label: string }[];
  doing: string;
  phase?: 'HOME' | 'GOING' | 'THERE' | 'PC'; // 아이가 지금 어디쯤인지
  notice?: string | null; // 학원 연락처럼 나중에 드러난 일
};
// 성인 관계와 다음 판 (PRD-v2 3-3, 3-4): 19살 이상 단짝 친구 가족의 아이와
export type Romance = {
  id: number;
  partner: string;
  stage: 'DATING' | 'PROPOSED' | 'MARRIED' | 'BORN' | 'DECLINED';
  line: string;
  since: string;
  myConsent: boolean | null;
  theirConsent: boolean | null;
  weddingOn: string | null;
  wedding?: { guests: number; toast: string; photo: string | null } | null; // 결혼식 카드
  meeting?: string | null; // 상견례 (청혼 단계)
};
// 커뮤니티 소개팅 주선: 모르는 가족에게는 아바타·이름 첫 글자·나이·성격 한 줄만
export type MatchCard = {
  childId: number;
  initial: string;
  age: number;
  about: string | null;
  look: { skin: string; hair: string; shirt: string; longHair: boolean };
};
export type Match = {
  listed: boolean;
  eligible: boolean;
  candidates: MatchCard[];
  incoming: { id: number; from: MatchCard }[];
  sent: number[];
};
/** 우리 동네: 동 이름과 장소의 실제 이름 (내 화면에서만) */
export type Neighborhood = { dong: string | null; names: Record<string, string> };
export type ShopResult = { kong: number; bought: ShopItem | null; line: string };

export const api = {
  hasToken: async () => !!(await store.get()),
  logout: () => store.clear(),
  devLogin: async (name: string) => {
    const r = await call<{ accessToken: string }>('POST', '/auth/dev', { token: name });
    await store.set(r.accessToken);
  },
  /** 구글 ID 토큰으로 로그인 (서버가 aud를 확인한다) */
  googleLogin: async (idToken: string) => {
    const r = await call<{ accessToken: string }>('POST', '/auth/google', { token: idToken });
    await store.set(r.accessToken);
  },
  /** 카카오 인가 코드로 로그인 (토큰 교환은 서버가 한다) */
  kakaoLogin: async (code: string, redirectUri: string) => {
    const r = await call<{ accessToken: string }>('POST', '/auth/kakao/code', {
      code,
      redirectUri,
    });
    await store.set(r.accessToken);
  },
  me: () => call<Me>('GET', '/me'),
  survey: (answers: number[], parenting?: number[], efficacy?: number[]) =>
    call<Record<string, number>>('POST', '/me/survey', { answers, parenting, efficacy }),
  /** 마음 점검 처음 답(pre)과 엔딩 답(post). 답하지 않았으면 null */
  efficacy: () => call<Efficacy>('GET', '/me/efficacy'),
  saveEfficacy: (answers: number[]) => call<Efficacy>('POST', '/me/efficacy', { answers }),
  /** 양육관 설문 12문항 (점수 없이 문장만) */
  parentingItems: () => call<ParentingItem[]>('GET', '/survey/parenting'),
  createFamily: (role: Role) => call<{ familyId: number }>('POST', '/families', { role }),
  invite: () => call<{ code: string }>('POST', '/families/me/invite'),
  join: (code: string, role: Role) =>
    call<{ familyId: number }>('POST', '/families/join', { code, role }),
  birthPreview: (seed: number) =>
    call<{
      temperament: Temperament;
      source: Record<Axis, Source>;
      parents: Temperament[];
      face: string | null;
    }>('GET', `/families/me/birth-preview?seed=${seed}`),
  createChild: (name: string, seed: number) =>
    call<{ childId: number }>('POST', '/children', { name, seed }),
  child: (id: number) => call<ChildView>('GET', `/children/${id}`),
  /** 선택지(choiceId) 또는 직접 말하기(text) */
  answer: (childEventId: number, body: { choiceId: string } | { text: string }) =>
    call<TalkResult>('POST', `/child-events/${childEventId}/answer`, body),
  /** 자유 대화 (하루 10턴, 넘으면 429) */
  talk: (childId: number, text: string) =>
    call<TalkResult>('POST', `/children/${childId}/talk`, { text }),
  report: (childId: number, weeksAgo = 0) =>
    call<WeeklyReport>('GET', `/children/${childId}/report?weeksAgo=${weeksAgo}`),
  talked: (childId: number, talked: boolean) =>
    call<{ talked: boolean }>('POST', `/children/${childId}/report/talked`, { talked }),
  settings: () => call<Settings>('GET', '/me/settings'),
  setPushHour: (pushHour: number) => call<Settings>('PUT', '/me/settings', { pushHour }),
  startVacation: (childId: number, days: number) =>
    call<Settings>('POST', `/children/${childId}/vacation`, { days }),
  endVacation: (childId: number) => call<Settings>('DELETE', `/children/${childId}/vacation`),
  unlink: () => call<Settings>('POST', '/families/me/unlink'),
  deleteMe: () => call<{ deleted: boolean }>('DELETE', '/me'),
  /** 내 얼굴 사진 (본인 것만, 동의 필요). 서버는 이미지인지만 보고 원본을 버린다 */
  uploadFace: (image: string) =>
    call<{ hasFace: boolean }>('POST', '/me/face', { image, consent: true }),
  removeFace: () => call<{ hasFace: boolean }>('DELETE', '/me/face'),
  timeline: (childId: number) => call<Timeline>('GET', `/children/${childId}/timeline`),
  friends: () => call<Friend[]>('GET', '/friends'),
  friendInvite: () => call<{ code: string }>('POST', '/friends/invite'),
  friendJoin: (code: string) => call<Friend[]>('POST', '/friends/join', { code }),
  /** 열린 공동 사건 (없으면 최근 3일 안에 끝난 것). 없으면 null */
  sharedEvent: () =>
    call<SharedEvent | undefined>('GET', '/shared-events/current').then((e) => e ?? null),
  sharedPick: (id: number, choice: number) =>
    call<SharedEvent>('POST', `/shared-events/${id}/pick`, { choice }),
  ending: (childId: number) => call<Ending>('GET', `/children/${childId}/ending`),
  replay: (childId: number) => call<{ childId: number }>('POST', `/children/${childId}/replay`),
  /** 오늘 나눈 이야기 (안전 안내로 바뀐 말은 빠진다) */
  messages: (childId: number) =>
    call<{ role: 'child' | 'parent'; text: string; at: string }[]>(
      'GET',
      `/children/${childId}/messages`,
    ),
  missions: () => call<Missions>('GET', '/missions'),
  answerQuestion: (text: string) => call<Missions>('POST', '/missions/question', { text }),
  sendNote: (text: string) => call<Missions>('POST', '/missions/note', { text }),
  uploadSelfie: (image: string) => call<Missions>('POST', '/missions/selfie', { image }),
  confirmSelfie: () => call<Missions>('POST', '/missions/selfie/confirm'),
  deleteSelfie: () => call<Missions>('DELETE', '/missions/selfie'),
  shop: (childId: number, kind: ShopKind = 'STORE') =>
    call<Shop>('GET', `/children/${childId}/shop?kind=${kind}`),
  buy: (childId: number, reply: ShopReply, itemId?: string, kind: ShopKind = 'STORE') =>
    call<ShopResult>('POST', `/children/${childId}/shop`, { reply, itemId, kind }),
  closet: (childId: number) => call<Closet>('GET', `/children/${childId}/closet`),
  buyCloth: (childId: number, itemId: string) =>
    call<{ closet: Closet; line: string | null }>('POST', `/children/${childId}/closet/buy`, {
      itemId,
    }),
  wear: (childId: number, itemId: string | null) =>
    call<Closet>('POST', `/children/${childId}/closet/wear`, { itemId }),
  schedule: (childId: number) => call<ScheduleView>('GET', `/children/${childId}/schedule`),
  addBlock: (
    childId: number,
    b: { weekdays: number; start: number; minutes: number; activity: string },
  ) => call<ScheduleView>('POST', `/children/${childId}/schedule`, b),
  removeBlock: (childId: number, blockId: number) =>
    call<ScheduleView>('DELETE', `/children/${childId}/schedule/${blockId}`),
  planNow: (childId: number) =>
    call<PlanNow | undefined>('GET', `/children/${childId}/schedule/now`).then((v) => v ?? null),
  sendPlan: (childId: number, blockId: number, rest = false) =>
    call<PlanNow>('POST', `/children/${childId}/schedule/${blockId}/send`, { rest }),
  replyPlan: (childId: number, blockId: number, reply: string) =>
    call<PlanNow>('POST', `/children/${childId}/schedule/${blockId}/reply`, { reply }),
  romance: () => call<Romance | undefined>('GET', '/romance').then((v) => v ?? null),
  consent: (id: number, yes: boolean) =>
    call<Romance | undefined>('POST', `/romance/${id}/consent`, { yes }).then((v) => v ?? null),
  match: () => call<Match>('GET', '/matchmaking'),
  matchList: (on: boolean) => call<Match>(on ? 'POST' : 'DELETE', '/matchmaking/listing'),
  matchAsk: (childId: number) => call<Match>('POST', '/matchmaking/ask', { childId }),
  matchAnswer: (id: number, accept: boolean) =>
    call<Match>('POST', `/matchmaking/requests/${id}/${accept ? 'accept' : 'decline'}`),
  matchBlock: (childId: number, report: boolean) =>
    call<Match>('POST', '/matchmaking/block', { childId, report }),
  neighborhood: () => call<Neighborhood>('GET', '/me/neighborhood'),
  setNeighborhood: (n: Neighborhood) => call<Neighborhood>('PUT', '/me/neighborhood', n),
  registerDevice: (token: string) => call<void>('POST', '/devices', { token }),
  devNextDay: (childId: number) => call<void>('POST', `/dev/children/${childId}/next-day`),
  /** 시험용: 다음 생일로 건너뛴다 */
  devGrow: (childId: number) => call<void>('POST', `/dev/children/${childId}/grow`),
};

/** 로그인 상태에 따라 처음 갈 화면 */
export async function startRoute(): Promise<
  '/onboarding' | '/login' | '/survey' | '/couple' | '/birth' | '/home'
> {
  if (!(await api.hasToken())) return '/onboarding'; // 소개 3장 → 로그인
  try {
    const me = await api.me();
    if (!me.hasTraits) return '/survey';
    if (!me.familyId) return '/couple';
    if (!me.childId) return '/birth';
    return '/home';
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return '/login';
    throw e;
  }
}
