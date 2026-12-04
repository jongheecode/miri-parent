import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { router } from 'expo-router';

import { api, ApiError, startRoute, type ChildView, type TalkResult } from '@/api';
import Birth from '@/app/birth';
import Chat from '@/app/chat';
import Couple from '@/app/couple';
import Report from '@/app/report';
import { demoReport } from '@/app/demo-report';
import Survey from '@/app/survey';
import { toRealChild } from '@/components/home-screen';
import { surveyItems } from '@/survey';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() },
}));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);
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
});

describe('성향 설문', () => {
  test('20문항에 답하면 서버에 보내고 다음 화면(가족이 없으면 커플 연결)으로 간다', async () => {
    mocked.survey.mockResolvedValue({});
    (startRoute as jest.Mock<typeof startRoute>).mockResolvedValue('/couple');
    await render(<Survey />);
    expect(screen.getByText(surveyItems[0])).toBeTruthy();
    for (let i = 0; i < surveyItems.length; i++) {
      await fireEvent.press(screen.getByText('그런 편이다'));
    }
    expect(mocked.survey).toHaveBeenCalledWith(Array(20).fill(4));
    expect(router.replace).toHaveBeenCalledWith('/couple');
  });

  test('뒤로 가면 직전 답을 지운다', async () => {
    await render(<Survey />);
    await fireEvent.press(screen.getByText('매우 그렇다'));
    expect(screen.getByText(surveyItems[1])).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('이전 문항'));
    expect(screen.getByText(surveyItems[0])).toBeTruthy();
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
});

describe('홈 (실제 아이)', () => {
  test('오늘 답할 이벤트가 있으면 말풍선과 안내를, 다 답했으면 쉬는 안내를 보여 준다', () => {
    const open = toRealChild(child);
    expect(open.say).toBe('으앙… 으앙…');
    expect(open.unanswered).toBe(true);
    expect(open.title).toBe('집 · 태어난 지 1일째');
    const done = toRealChild({ ...child, today: { ...child.today!, answered: true } });
    expect(done.say).toBe('');
    expect(done.text).toContain('내일 아침');
    const away = toRealChild({ ...child, grandparentCare: true });
    expect(away.text).toContain('할머니 댁');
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
});
