import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { router } from 'expo-router';

import { api, ApiError, startRoute, type ChildView, type TalkResult } from '@/api';
import Birth from '@/app/birth';
import Chat from '@/app/chat';
import Couple from '@/app/couple';
import Report from '@/app/report';
import Onboarding from '@/app/onboarding';
import SettingsScreen from '@/app/settings';
import TimelineScreen from '@/app/timeline';
import Friends from '@/app/friends';
import EndingScreen from '@/app/ending';
import { demoReport } from '@/app/demo-report';
import Survey from '@/app/survey';
import { toRealChild } from '@/components/home-screen';
import { mindItems, surveyItems } from '@/survey';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() },
}));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);
const mockPickImage = jest.fn<() => Promise<unknown>>();
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: () => mockPickImage() }));
jest.mock('@/api', () => ({
  ...(jest.requireActual('@/api') as object),
  startRoute: jest.fn(),
  api: {
    me: jest.fn(),
    survey: jest.fn(),
    createFamily: jest.fn(),
    birthPreview: jest.fn(),
    createChild: jest.fn(),
    child: jest.fn(),
    answer: jest.fn(),
    talk: jest.fn(),
    invite: jest.fn(),
    join: jest.fn(),
    report: jest.fn(),
    talked: jest.fn(),
    settings: jest.fn(),
    setPushHour: jest.fn(),
    startVacation: jest.fn(),
    endVacation: jest.fn(),
    unlink: jest.fn(),
    deleteMe: jest.fn(),
    logout: jest.fn(),
    timeline: jest.fn(),
    parentingItems: jest.fn(),
    friends: jest.fn(),
    friendInvite: jest.fn(),
    friendJoin: jest.fn(),
    sharedEvent: jest.fn(),
    sharedPick: jest.fn(),
    messages: jest.fn(),
    ending: jest.fn(),
    replay: jest.fn(),
    efficacy: jest.fn(),
    saveEfficacy: jest.fn(),
    uploadFace: jest.fn(),
    removeFace: jest.fn(),
  },
}));
const mocked = api as unknown as Record<string, jest.Mock<(...a: unknown[]) => Promise<unknown>>>;

const child: ChildView = {
  id: 1,
  name: '하린',
  ageYears: 0,
  stage: 'INFANT',
  daysOld: 0,
  temperament: { ACTIVITY: 50, SENSITIVITY: 50, CURIOSITY: 50, PERSISTENCE: 50, KINDNESS: 50 },
  source: {
    ACTIVITY: 'PARENT1',
    SENSITIVITY: 'OWN',
    CURIOSITY: 'OWN',
    PERSISTENCE: 'OWN',
    KINDNESS: 'OWN',
  },
  mood: ['기분 좋음', '애착 보통', '마음 보통'],
  place: 'home',
  places: { home: 'OPEN' },
  today: {
    childEventId: 9,
    eventId: 'infant_night_cry',
    answered: false,
    childLine: '으앙… 으앙…',
    choices: [
      { id: 'hold', label: '안아서 토닥이며 달래기' },
      { id: 'wait', label: '조금 기다렸다가 다시 가 보기' },
    ],
  },
  grandparentCare: false,
};

beforeEach(() => {
  jest.clearAllMocks();
  mocked.me.mockResolvedValue({ userId: 1, hasTraits: true, familyId: 1, childId: 1 });
  mocked.child.mockResolvedValue(child);
  mocked.efficacy.mockResolvedValue({ pre: null, post: null });
});

const parentingItems = Array.from({ length: 12 }, (_, k) => ({
  situation: `상황 ${k + 1}`,
  options: [`가 ${k}`, `나 ${k}`, `다 ${k}`, `라 ${k}`],
}));

describe('성향·양육관 설문', () => {
  test('성향 20문항, 양육관 12문항, 마음 점검 4문항에 답하면 서버에 보내고 다음 화면으로 간다', async () => {
    mocked.parentingItems.mockResolvedValue(parentingItems);
    mocked.survey.mockResolvedValue({});
    (startRoute as jest.Mock<typeof startRoute>).mockResolvedValue('/couple');
    await render(<Survey />);
    expect(await screen.findByText('1/36')).toBeTruthy();
    for (let i = 0; i < surveyItems.length; i++) {
      await fireEvent.press(screen.getByText('그런 편이다'));
    }
    expect(screen.getByText('상황 1')).toBeTruthy();
    expect(screen.getByText('이럴 때 나는…')).toBeTruthy();
    for (let k = 0; k < 12; k++) {
      await act(async () => {
        await fireEvent.press(screen.getByText(`나 ${k}`));
      });
    }
    expect(mocked.survey).not.toHaveBeenCalled();
    expect(screen.getByText('지금 내 마음은…')).toBeTruthy();
    expect(screen.getByText(mindItems[0])).toBeTruthy();
    for (let k = 0; k < mindItems.length; k++) {
      await act(async () => {
        await fireEvent.press(screen.getByText('보통이다'));
      });
    }
    expect(mocked.survey).toHaveBeenCalledWith(Array(20).fill(4), Array(12).fill(1), [3, 3, 3, 3]);
    expect(router.replace).toHaveBeenCalledWith('/couple');
  });

  test('뒤로 가면 직전 답을 지운다 (양육관에서 성향으로도 돌아간다)', async () => {
    mocked.parentingItems.mockResolvedValue(parentingItems);
    await render(<Survey />);
    await screen.findByText('1/36');
    await fireEvent.press(screen.getByText('매우 그렇다'));
    expect(screen.getByText(surveyItems[1])).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('이전 문항'));
    expect(screen.getByText(surveyItems[0])).toBeTruthy();
    for (let i = 0; i < surveyItems.length; i++) {
      await fireEvent.press(screen.getByText('보통이다'));
    }
    await fireEvent.press(screen.getByText('가 0'));
    expect(screen.getByText('상황 2')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('이전 문항'));
    await fireEvent.press(screen.getByLabelText('이전 문항'));
    expect(screen.getByText(surveyItems[19])).toBeTruthy();
  });
});

describe('아이 탄생', () => {
  test('서버가 계산한 기질을 보여 주고, 같은 시드로 아이를 만든다', async () => {
    mocked.birthPreview.mockResolvedValue({
      temperament: { activity: 72, sensitivity: 66, curiosity: 76, persistence: 84, kindness: 78 },
      source: {
        ACTIVITY: 'PARENT1',
        SENSITIVITY: 'PARENT2',
        CURIOSITY: 'OWN',
        PERSISTENCE: 'OWN',
        KINDNESS: 'OWN',
      },
      parents: [{ activity: 80, sensitivity: 30, curiosity: 85, persistence: 45, kindness: 55 }],
    });
    mocked.createChild.mockResolvedValue({ childId: 1 });
    await render(<Birth />);
    expect(await screen.findByText('84')).toBeTruthy();
    expect(screen.getByText('나 닮음')).toBeTruthy();
    // 혼자 시작하면 가상 파트너 쪽 닮음도 고유 특성으로 보인다
    expect(screen.queryByText('상대 닮음')).toBeNull();
    expect(screen.getByText(/실제 유전 예측이 아니에요/)).toBeTruthy();

    await fireEvent.press(screen.getByText('이름 추천'));
    await fireEvent.press(screen.getByText('서아 키우기 시작'));
    const seed = mocked.birthPreview.mock.calls[0][0];
    expect(mocked.createChild).toHaveBeenCalledWith('서아', seed);
    expect(router.replace).toHaveBeenCalledWith('/home');
  });

  test('사진은 동의해야 고를 수 있고, 올리면 신생아 사진이 보인다', async () => {
    const preview = {
      temperament: { activity: 50, sensitivity: 50, curiosity: 50, persistence: 50, kindness: 50 },
      source: {
        ACTIVITY: 'OWN',
        SENSITIVITY: 'OWN',
        CURIOSITY: 'OWN',
        PERSISTENCE: 'OWN',
        KINDNESS: 'OWN',
      },
      parents: [{ activity: 50, sensitivity: 50, curiosity: 50, persistence: 50, kindness: 50 }],
      face: null,
    };
    mocked.birthPreview
      .mockResolvedValueOnce(preview)
      .mockResolvedValueOnce({ ...preview, face: 'data:image/png;base64,AAAA' });
    mocked.uploadFace.mockResolvedValue({ hasFace: true });
    mockPickImage.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///me.jpg', base64: 'BBBB', fileSize: 1000 }],
    });
    await render(<Birth />);
    await fireEvent.press(await screen.findByLabelText('사진으로 아이 얼굴 만들기'));
    await fireEvent.press(screen.getByText('내 사진 고르기'));
    expect(mockPickImage).not.toHaveBeenCalled(); // 동의 전에는 고를 수 없다
    await fireEvent.press(screen.getByRole('checkbox'));
    await act(async () => {
      await fireEvent.press(screen.getByText('내 사진 고르기'));
    });
    expect(mocked.uploadFace).toHaveBeenCalledWith('BBBB');
    expect(await screen.findByLabelText('하린이의 신생아 얼굴 사진')).toBeTruthy();
    expect(screen.getByText('에이아기 · AI 생성')).toBeTruthy(); // 아이 사진의 표시
  });
});

describe('홈 (실제 아이)', () => {
  const tue10 = new Date(2026, 11, 8, 10, 0); // 화요일 오전 10시
  test('어린이집에 간 시간에는 아이 방이 교실이고 지도에는 핀이 없다', () => {
    const daycare = toRealChild(
      { ...child, ageYears: 3, stage: 'TODDLER', today: { ...child.today!, answered: true } },
      undefined,
      false,
      tue10,
    );
    expect(daycare.title).toBe('어린이집 · 태어난 지 1일째');
    expect(daycare.room).toBe('school');
    expect(daycare.offMap).toBe(true);
    const home = toRealChild(child, undefined, false, tue10);
    expect(home.room).toBe('home');
    expect(home.offMap).toBe(false);
  });

  test('먼저 말을 걸었으면 그 장소에서 말풍선, 답했으면 하루 일과대로', () => {
    const open = toRealChild(child, undefined, false, tue10);
    expect(open.say).toBe('으앙… 으앙…');
    expect(open.unanswered).toBe(true);
    expect(open.title).toBe('집 · 태어난 지 1일째');
    const done = toRealChild(
      { ...child, today: { ...child.today!, answered: true } },
      undefined,
      false,
      tue10,
    );
    expect(done.say).toBe('');
    expect(done.text).toBe('하린이는 지금 장난감을 만지작거리며 놀고 있어요');
    const night = toRealChild(
      { ...child, today: { ...child.today!, answered: true } },
      undefined,
      false,
      new Date(2026, 11, 8, 22, 0),
    );
    expect(night.place).toBe('home');
    const away = toRealChild({ ...child, grandparentCare: true }, undefined, false, tue10);
    expect(away.text).toContain('할머니 댁');
  });

  test('어제를 놓쳤으면 "어제 바빴어?", 커플이 먼저 답했으면 기다리는 중', () => {
    const missed = toRealChild({ ...child, daysAway: 2 }, undefined, false, tue10);
    expect(missed.say).toBe('어제 바빴어?');
    const waiting = toRealChild(
      { ...child, today: { ...child.today!, answered: true, waitingFor: '아빠' } },
      undefined,
      false,
      tue10,
    );
    expect(waiting.text).toContain('아빠 답을 기다리는 중이에요');
    // 사흘 넘게 놓친 조부모 돌봄은 '어제 바빴어?'가 아니다
    const care = toRealChild(
      { ...child, daysAway: 4, grandparentCare: true },
      undefined,
      false,
      tue10,
    );
    expect(care.say).not.toBe('어제 바빴어?');
    // 휴가 중인 8살은 평일 낮이어도 학교에 가지 않고 집에 있다
    const vacation = toRealChild(
      {
        ...child,
        ageYears: 8,
        today: { ...child.today!, answered: true },
        places: { home: 'OPEN', school: 'OPEN' },
        pausedUntil: '2026-12-10',
      },
      undefined,
      false,
      tue10,
    );
    expect(vacation.place).toBe('home');
  });

  test('저녁에는 오늘 달라진 지표의 방향을 말로 보여 준다', () => {
    const evening = toRealChild(
      {
        ...child,
        today: { ...child.today!, answered: true },
        todayDiff: [
          { stat: '애착', up: true },
          { stat: '학습 흥미', up: false },
        ],
      },
      undefined,
      false,
      new Date(2026, 11, 8, 19, 0),
    );
    expect(evening.text).toBe('기분 좋은 하루였어요. 애착이 올랐고 학습 흥미가 내려갔어요.');
  });
});

const talked = (over: Partial<TalkResult> = {}): TalkResult => ({
  reply: '까르르!',
  emotion: '신남',
  changes: [{ stat: '애착', delta: 5 }],
  mood: [],
  turnsLeft: 9,
  notice: null,
  sent: true,
  ...over,
});

describe('대화 (실제 아이)', () => {
  test('아이가 먼저 한 말 → 선택 → 보내기 → 지표 변화와 아이 대답', async () => {
    mocked.answer.mockResolvedValue(talked());
    await render(<Chat />);
    expect(await screen.findByText('으앙… 으앙…')).toBeTruthy();
    await fireEvent.press(screen.getByText('안아서 토닥이며 달래기'));
    await act(async () => {
      await fireEvent.press(screen.getByLabelText('답 보내기'));
    });
    expect(mocked.answer).toHaveBeenCalledWith(9, { choiceId: 'hold' });
    expect(screen.getByText('+5')).toBeTruthy();
    expect(screen.getByText('애착')).toBeTruthy();
    expect(screen.getByText('까르르!')).toBeTruthy();
    expect(screen.getByText('오늘 9번 더 이야기할 수 있어요')).toBeTruthy();
  });

  test('직접 말하기로 이벤트에 답하고, 이어서 자유 대화를 한다', async () => {
    mocked.answer.mockResolvedValue(talked());
    mocked.talk.mockResolvedValue(talked({ reply: '음마, 음마', turnsLeft: 8 }));
    await render(<Chat />);
    await fireEvent.press(await screen.findByText('직접 말하기'));
    await fireEvent.changeText(screen.getByLabelText('하린이에게 할 말'), '괜찮아, 엄마 여기 있어');
    await act(async () => {
      await fireEvent.press(screen.getByText('보내기'));
    });
    expect(mocked.answer).toHaveBeenCalledWith(9, { text: '괜찮아, 엄마 여기 있어' });

    await fireEvent.press(screen.getByText('더 이야기하기'));
    await fireEvent.changeText(screen.getByLabelText('하린이에게 할 말'), '잘 자');
    await act(async () => {
      await fireEvent.press(screen.getByText('보내기'));
    });
    expect(mocked.talk).toHaveBeenCalledWith(1, '잘 자');
    expect(screen.getByText('음마, 음마')).toBeTruthy();
  });

  test('응답이 충분하면 다른 부모들의 선택 비율을 보여 준다', async () => {
    mocked.answer.mockResolvedValue(
      talked({
        stats: [
          { label: '안아서 토닥이며 달래기', percent: 64 },
          { label: '조금 기다렸다가 다시 가 보기', percent: 36 },
        ],
      }),
    );
    await render(<Chat />);
    await fireEvent.press(await screen.findByText('안아서 토닥이며 달래기'));
    await act(async () => {
      await fireEvent.press(screen.getByLabelText('답 보내기'));
    });
    expect(screen.getByText('다른 부모들은 이렇게 답했어요')).toBeTruthy();
    expect(screen.getByText('64%')).toBeTruthy();
  });

  test('안전 안내가 오면 안내 카드를 보여 주고 아이에게 전하지 않았다고 알린다', async () => {
    mocked.answer.mockResolvedValue(
      talked({ reply: null, changes: [], sent: false, notice: '혼자 견디지 않으셔도 돼요.' }),
    );
    await render(<Chat />);
    await fireEvent.press(await screen.findByText('직접 말하기'));
    await fireEvent.changeText(screen.getByLabelText('하린이에게 할 말'), '힘들다');
    await act(async () => {
      await fireEvent.press(screen.getByText('보내기'));
    });
    expect(screen.getByText('잠깐만요')).toBeTruthy();
    expect(screen.getByText('혼자 견디지 않으셔도 돼요.')).toBeTruthy();
    expect(screen.getByText('이 말은 하린이에게 전하지 않았어요.')).toBeTruthy();
  });

  test('하루 10턴을 넘으면 오늘은 여기까지라고 알린다', async () => {
    mocked.child.mockResolvedValue({ ...child, today: { ...child.today!, answered: true } });
    mocked.talk.mockRejectedValue(new ApiError(429, ''));
    await render(<Chat />);
    await fireEvent.press(await screen.findByText('더 이야기하기'));
    await fireEvent.changeText(screen.getByLabelText('하린이에게 할 말'), '안녕');
    await act(async () => {
      await fireEvent.press(screen.getByText('보내기'));
    });
    expect(screen.getByText(/오늘 대화는 여기까지예요/)).toBeTruthy();
  });

  test('오늘 이미 답했으면 끝났다고 알려 준다', async () => {
    mocked.child.mockResolvedValue({ ...child, today: { ...child.today!, answered: true } });
    await render(<Chat />);
    expect(await screen.findByText(/오늘 하린이와 나눈 이야기는 끝났어요/)).toBeTruthy();
  });
});

describe('커플 연결', () => {
  test('부를 이름을 고르고 초대 코드를 만든다. 상대가 들어오면 탄생 화면으로', async () => {
    mocked.createFamily.mockResolvedValue({ familyId: 1 });
    mocked.invite.mockResolvedValue({ code: 'AB23CD' });
    await render(<Couple />);
    await fireEvent.press(screen.getByText('엄마'));
    await act(async () => {
      await fireEvent.press(screen.getByText('초대 코드 만들기'));
    });
    expect(mocked.createFamily).toHaveBeenCalledWith('mom');
    expect(screen.getByText('AB23CD')).toBeTruthy();

    mocked.me.mockResolvedValue({
      userId: 1,
      hasTraits: true,
      familyId: 1,
      childId: null,
      partnerRole: null,
    });
    await act(async () => {
      await fireEvent.press(screen.getByText('연결됐는지 확인하기'));
    });
    expect(screen.getByText(/아직 연결되지 않았어요/)).toBeTruthy();
    mocked.me.mockResolvedValue({
      userId: 1,
      hasTraits: true,
      familyId: 1,
      childId: null,
      partnerRole: 'dad',
    });
    await act(async () => {
      await fireEvent.press(screen.getByText('연결됐는지 확인하기'));
    });
    expect(router.replace).toHaveBeenCalledWith('/birth');
  });

  test('받은 코드로 함께하기. 없는 코드면 알려 준다', async () => {
    mocked.join.mockRejectedValueOnce(new ApiError(404, ''));
    await render(<Couple />);
    await fireEvent.press(screen.getByText('아빠'));
    await fireEvent.changeText(screen.getByLabelText('받은 초대 코드'), 'ab23cd');
    await act(async () => {
      await fireEvent.press(screen.getByText('함께하기'));
    });
    expect(mocked.join).toHaveBeenCalledWith('AB23CD', 'dad');
    expect(screen.getByText(/코드를 찾지 못했어요/)).toBeTruthy();

    mocked.join.mockResolvedValue({ familyId: 1 });
    (startRoute as jest.Mock<typeof startRoute>).mockResolvedValue('/home');
    await act(async () => {
      await fireEvent.press(screen.getByText('함께하기'));
    });
    expect(router.replace).toHaveBeenCalledWith('/home'); // 상대 집에 아이가 이미 있다
  });
});

describe('오늘 나눈 이야기', () => {
  test('대화 화면에서 오늘 주고받은 말을 다시 본다', async () => {
    mocked.messages.mockResolvedValue([
      { role: 'child', text: '으앙… 으앙…', at: '' },
      { role: 'parent', text: '괜찮아, 엄마 여기 있어', at: '' },
    ]);
    await render(<Chat />);
    await act(async () => {
      await fireEvent.press(await screen.findByLabelText('오늘 나눈 이야기 보기'));
    });
    expect(screen.getByText('오늘 나눈 이야기')).toBeTruthy();
    expect(screen.getByText('괜찮아, 엄마 여기 있어')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('닫기'));
    expect(screen.queryByText('오늘 나눈 이야기')).toBeNull();
  });
});

describe('커플 동시 응답', () => {
  test('먼저 답하면 상대를 기다린다고 알린다', async () => {
    mocked.answer.mockResolvedValue(talked({ reply: null, changes: [], waitingFor: '아빠' }));
    await render(<Chat />);
    await fireEvent.press(await screen.findByText('안아서 토닥이며 달래기'));
    await act(async () => {
      await fireEvent.press(screen.getByLabelText('답 보내기'));
    });
    expect(screen.getByText(/아빠 답을 기다리고 있어요/)).toBeTruthy();
  });

  test('상대가 먼저 답했으면 내 차례라고 알린다', async () => {
    mocked.child.mockResolvedValue({
      ...child,
      today: { ...child.today!, partnerAnswered: '엄마' },
    });
    await render(<Chat />);
    expect(await screen.findByText('엄마는 먼저 답했어요. 이제 내 차례예요.')).toBeTruthy();
  });
});

describe('주간 결산 (실제 아이)', () => {
  test('불러오지 못하면 다시 불러오기로 이어 갈 수 있다', async () => {
    mocked.report
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ ...demoReport, couple: null });
    await render(<Report />);
    expect(await screen.findByText('결산을 불러오지 못했어요.')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('다시 불러오기'));
    });
    expect(await screen.findByText(demoReport.title)).toBeTruthy();
  });

  test('서버 결산을 보여 주고, 혼자 키우면 우리 두 사람 탭이 없다', async () => {
    mocked.report.mockResolvedValue({ ...demoReport, couple: null, title: '든든한 원칙파' });
    await render(<Report />);
    expect(await screen.findByText('든든한 원칙파')).toBeTruthy();
    expect(screen.getByText('1주차 결산')).toBeTruthy();
    expect(screen.queryByText('우리 두 사람')).toBeNull();
  });

  test('커플이면 두 사람의 답과 분담을 보여 준다', async () => {
    mocked.report.mockResolvedValue(demoReport);
    await render(<Report />);
    await fireEvent.press(await screen.findByText('우리 두 사람'));
    expect(screen.getByText('이번 주 5번 답했어요')).toBeTruthy();
    expect(screen.getByText('의견이 갈린 일 2번')).toBeTruthy();
  });

  test('이 질문으로 실제로 이야기했는지 답한다', async () => {
    mocked.report.mockResolvedValue(demoReport);
    mocked.talked.mockResolvedValue({ talked: true });
    await render(<Report />);
    await fireEvent.press(await screen.findByText('우리 두 사람'));
    await act(async () => {
      await fireEvent.press(screen.getByText('이야기했어요'));
    });
    expect(mocked.talked).toHaveBeenCalledWith(1, true);
    expect(
      screen.getByRole('radio', { name: '이야기했어요' }).props.accessibilityState.checked,
    ).toBe(true);
  });

  test('지난주 결산으로 넘겨 보고, 지난주에는 이야기했는지 묻지 않는다', async () => {
    mocked.report.mockResolvedValue({ ...demoReport, hasEarlier: true });
    await render(<Report />);
    expect(await screen.findByText(demoReport.title)).toBeTruthy();
    expect(screen.queryByLabelText('다음 주 결산 보기')).toBeNull(); // 이번 주에는 다음 주가 없다
    await act(async () => {
      await fireEvent.press(screen.getByLabelText('지난주 결산 보기'));
    });
    expect(mocked.report).toHaveBeenLastCalledWith(1, 1);
    await fireEvent.press(await screen.findByText('우리 두 사람'));
    expect(screen.queryByText('이야기했어요')).toBeNull();
  });
});

const settings = {
  pushHour: 8,
  mode: 'couple' as const,
  partnerRole: 'dad' as const,
  childId: 1,
  childStatus: 'growing' as const,
  pausedUntil: null,
  deleteOn: null,
};

describe('설정', () => {
  test('알림 시간을 한 시간씩 옮긴다', async () => {
    mocked.settings.mockResolvedValue(settings);
    mocked.setPushHour.mockResolvedValue({ ...settings, pushHour: 7 });
    await render(<SettingsScreen />);
    expect(await screen.findByText('오전 8시')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('더 일찍'));
    });
    expect(mocked.setPushHour).toHaveBeenCalledWith(7);
    expect(screen.getByText('오전 7시')).toBeTruthy();
  });

  test('휴가 일수를 골라 시작하고, 휴가 중이면 끝낼 수 있다', async () => {
    mocked.settings.mockResolvedValue(settings);
    mocked.startVacation.mockResolvedValue({ ...settings, pausedUntil: '2026-12-10' });
    await render(<SettingsScreen />);
    await fireEvent.press(await screen.findByText('3일'));
    await act(async () => {
      await fireEvent.press(screen.getByText('3일 쉬기'));
    });
    expect(mocked.startVacation).toHaveBeenCalledWith(1, 3);
    expect(screen.getByText('12월 10일까지 쉬는 중이에요')).toBeTruthy();
    expect(screen.getByText('휴가 끝내기')).toBeTruthy();
  });

  test('커플 해제와 계정 삭제는 한 번 더 눌러야 한다', async () => {
    mocked.settings.mockResolvedValue(settings);
    mocked.unlink.mockResolvedValue({
      ...settings,
      childStatus: 'stopped',
      deleteOn: '2027-01-04',
    });
    mocked.deleteMe.mockResolvedValue({ deleted: true });
    await render(<SettingsScreen />);
    await fireEvent.press(await screen.findByText('커플 연결 해제'));
    expect(mocked.unlink).not.toHaveBeenCalled();
    await act(async () => {
      await fireEvent.press(screen.getByText('정말 해제하기'));
    });
    expect(mocked.unlink).toHaveBeenCalled();
    expect(screen.getByText('성장이 멈췄어요')).toBeTruthy();

    await fireEvent.press(screen.getByText('계정 삭제'));
    await act(async () => {
      await fireEvent.press(screen.getByText('정말 지우기'));
    });
    expect(mocked.deleteMe).toHaveBeenCalled();
    expect(mocked.logout).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/');
  });
});

describe('성장 기록', () => {
  test('이정표와 기억 카드를 보여 준다', async () => {
    mocked.timeline.mockResolvedValue({
      milestones: [
        {
          date: '2026-12-04',
          ageYears: 0,
          childLine: '헤에…',
          answers: [{ label: '엄마', said: '같이 웃으면서 말 걸기' }],
        },
      ],
      memories: [{ date: '2026-12-04', childSaid: '헤에…', parentSaid: '같이 웃기', text: '' }],
      graduations: [],
    });
    await render(<TimelineScreen />);
    expect(await screen.findByText(/같이 웃으면서 말 걸기/)).toBeTruthy();
    expect(screen.getByText('그때 들은 말: 같이 웃기')).toBeTruthy();
    expect(screen.getByText('0살 때')).toBeTruthy();
    expect(screen.getByLabelText('12월 4일')).toBeTruthy();
  });

  test('졸업한 구간은 이정표 사이에 날짜 순서로 끼운다', async () => {
    const milestone = (date: string, ageYears: number, childLine: string) => ({
      date,
      ageYears,
      childLine,
      answers: [],
    });
    mocked.timeline.mockResolvedValue({
      milestones: [
        milestone('2026-01-01', 0, '첫 이정표'),
        milestone('2026-04-01', 2, '두 살 이정표'),
      ],
      memories: [],
      graduations: [
        {
          fromAge: 0,
          ageYears: 2,
          date: '2026-03-01',
          stats: [{ label: '애착', from: 50, to: 62 }],
          milestones: 1,
          next: '5살부터는 학원도 갈 수 있어요.',
        },
      ],
    });
    await render(<TimelineScreen />);
    expect(await screen.findByText('0~2살 졸업')).toBeTruthy();
    expect(screen.getByText('이정표 1개를 함께 지났어요.')).toBeTruthy();
    const order = ['첫 이정표', '0~2살 졸업', '두 살 이정표'].map((t) =>
      JSON.stringify(screen.toJSON()).indexOf(t),
    );
    expect(order).toEqual([...order].sort((a, b) => Number(a) - Number(b)));
  });
});

describe('온보딩', () => {
  test('소개 3장을 넘기고 마지막 장에 고지를 보여 준 뒤 로그인으로', async () => {
    await render(<Onboarding />);
    expect(screen.getByText('두 사람을 닮은 아이')).toBeTruthy();
    await fireEvent.press(screen.getByText('다음'));
    await fireEvent.press(screen.getByText('다음'));
    expect(screen.getByText(/실제 유전 예측이 아니에요/)).toBeTruthy();
    await fireEvent.press(screen.getByText('시작하기'));
    expect(router.replace).toHaveBeenCalledWith('/login');
  });
});

const friend = {
  familyId: 2,
  childId: 2,
  name: '도윤',
  ageYears: 3,
  bond: 58,
  level: 'FRIEND' as const,
  classmates: true,
};
const shared = {
  id: 5,
  title: '모래놀이터 삽 다툼',
  facts: '하린이와 도윤이가 삽 하나를 서로 갖겠다고 했어요.',
  line: '도윤이가 내 삽 뺏었어!',
  friendName: '도윤이',
  friendFamilyId: 2,
  choices: [
    '하린이 이야기부터 들어 줄래요',
    '하린이에게 먼저 빌려주라고 할래요',
    '둘 다 그만하라고 혼낼래요',
  ],
  myPick: null,
  friendPicked: false,
  deadline: '2026-12-06T10:00:00Z',
  result: null,
};

describe('친구네', () => {
  test('친구가 없으면 초대 코드를 만들거나 받은 코드로 연결한다', async () => {
    mocked.friends.mockResolvedValue([]);
    mocked.sharedEvent.mockResolvedValue(null);
    mocked.friendInvite.mockResolvedValue({ code: 'FR23AB' });
    mocked.friendJoin.mockResolvedValue([friend]);
    await render(<Friends />);
    await act(async () => {
      await fireEvent.press(await screen.findByText('초대 코드 만들기'));
    });
    expect(screen.getByText('FR23AB')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('받은 친구 초대 코드'), 'ab12cd');
    await act(async () => {
      await fireEvent.press(screen.getByText('연결하기'));
    });
    expect(mocked.friendJoin).toHaveBeenCalledWith('AB12CD');
    expect(screen.getByText('도윤이네와 함께')).toBeTruthy();
  });

  test('공동 사건에서 우리 집 선택을 보내면 친구네를 기다리고, 끝나면 결과를 보여 준다', async () => {
    mocked.friends.mockResolvedValue([friend]);
    mocked.sharedEvent.mockResolvedValue(shared);
    mocked.sharedPick.mockResolvedValue({ ...shared, myPick: 0 });
    await render(<Friends />);
    expect(await screen.findByText('모래놀이터 삽 다툼')).toBeTruthy();
    expect(screen.getByText('17점 남음')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('하린이 이야기부터 들어 줄래요'));
    });
    expect(mocked.sharedPick).toHaveBeenCalledWith(5, 0);
    expect(screen.getByText('도윤이네가 고르는 중')).toBeTruthy();
  });

  test('결과: 두 집의 선택, 우정 변화, 아이들 대화', async () => {
    mocked.friends.mockResolvedValue([{ ...friend, bond: 74 }]);
    mocked.sharedEvent.mockResolvedValue({
      ...shared,
      myPick: 0,
      friendPicked: true,
      result: {
        title: '다음 날 둘이 삽을 번갈아 썼어요',
        myChoice: '하린이 이야기부터 들어 줄래요',
        friendChoice: '도윤이 이야기부터 들어 줄래요',
        friendAuto: true,
        friendship: 2,
        trust: 1,
        chat: ['내가 먼저 하고 너 줄게', '응! 그다음엔 내 차례'],
        bondBefore: 58,
        bondAfter: 74,
        stats: null,
      },
    });
    await render(<Friends />);
    expect(await screen.findByText('다음 날 둘이 삽을 번갈아 썼어요')).toBeTruthy();
    expect(screen.getByText('우정 +2')).toBeTruthy();
    expect(screen.getByText(/시간이 지나 양육 성향대로/)).toBeTruthy();
    expect(screen.getByText('하린이: 내가 먼저 하고 너 줄게')).toBeTruthy();
  });
});

const ending = {
  childId: 1,
  name: '하린',
  profile: [
    { name: '단단한 독립형', text: '스스로 정하고 해내는 힘이 있어요.' },
    { name: '다정한 연결형', text: '' },
  ],
  interview: [
    { question: '가장 기억나는 날은 언제예요?', answer: '첫 웃음에 같이 웃어 준 날이요.' },
    { question: '서운했던 일이 있었나요?', answer: '크게 서운했던 일은 떠오르지 않아요.' },
  ],
  stats: [{ label: '애착', value: 78 }],
  answers: 320,
  coord: { warmth: 74, rules: 68 },
  milestones: 18,
  previous: null,
  notice: '실제 아이의 미래를 예측하지 않아요.',
};

describe('18세 엔딩', () => {
  test('유형 두 개, 손글씨 편지, 고지, 다시 키우기', async () => {
    mocked.me.mockResolvedValue({
      userId: 1,
      hasTraits: true,
      familyId: 1,
      childId: 1,
      role: 'dad',
      partnerRole: null,
    });
    mocked.ending.mockResolvedValue(ending);
    mocked.replay.mockResolvedValue({ childId: 2 });
    await render(<EndingScreen />);
    expect(await screen.findByText('단단한 독립형')).toBeTruthy();
    expect(screen.getByText('아빠에게')).toBeTruthy(); // 혼자 키운 아빠
    expect(screen.getByText('첫 웃음에 같이 웃어 준 날이요.')).toBeTruthy();
    expect(screen.getByText(/예측하지 않아요/)).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('같은 아이를 처음부터 다시 키우기'));
    });
    expect(mocked.replay).toHaveBeenCalledWith(1);
    expect(router.replace).toHaveBeenCalledWith('/home');
  });

  test('두 번째 판이면 처음 키운 결과와 나란히 보여 준다', async () => {
    mocked.ending.mockResolvedValue({
      ...ending,
      previous: {
        childId: 0,
        profile: ['거리를 두는 어른형', '불안한 모범생형'],
        stats: [{ label: '애착', value: 40 }],
        interview: [{ question: '가장 기억나는 날은 언제예요?', answer: '잘 기억나지 않아요.' }],
      },
    });
    await render(<EndingScreen />);
    expect(await screen.findByText('두 번 키운 아이')).toBeTruthy();
    expect(screen.getByText('처음 키운 하린이는 거리를 두는 어른형에 가까웠어요.')).toBeTruthy();
    expect(screen.getByText('처음 키운 하린이의 편지')).toBeTruthy();
    expect(screen.getByText('잘 기억나지 않아요.')).toBeTruthy();
  });

  test('처음 마음 점검을 다시 묻고 처음 답과 나란히 보여 준다', async () => {
    mocked.ending.mockResolvedValue(ending);
    mocked.efficacy.mockResolvedValue({ pre: [2, 3, 2, 4], post: null });
    mocked.saveEfficacy.mockResolvedValue({ pre: [2, 3, 2, 4], post: [4, 4, 3, 5] });
    await render(<EndingScreen />);
    expect(await screen.findByText('18년을 키워 본 지금')).toBeTruthy();
    expect(screen.getByText(mindItems[0])).toBeTruthy();
    for (const label of ['그런 편이다', '그런 편이다', '보통이다', '매우 그렇다']) {
      await act(async () => {
        await fireEvent.press(screen.getByText(label));
      });
    }
    expect(mocked.saveEfficacy).toHaveBeenCalledWith([4, 4, 3, 5]);
    expect(await screen.findByText('처음 마음과 지금')).toBeTruthy();
    expect(screen.getByText('처음 아닌 편이다, 지금 그런 편이다')).toBeTruthy();
    expect(screen.getByText(/준비가 됐다는 뜻은 아니에요/)).toBeTruthy();
  });
});
