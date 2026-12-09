import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { api, ApiError, type ChildView, type PlanNow, type ScheduleView } from '@/api';
import ScheduleScreen from '@/app/schedule';
import { PlanCard } from '@/components/plan-card';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@/api', () => ({
  ...(jest.requireActual('@/api') as object),
  api: {
    me: jest.fn(),
    child: jest.fn(),
    schedule: jest.fn(),
    addBlock: jest.fn(),
    removeBlock: jest.fn(),
    planNow: jest.fn(),
    sendPlan: jest.fn(),
    replyPlan: jest.fn(),
  },
}));
const mocked = api as unknown as Record<string, jest.Mock<(...a: unknown[]) => Promise<unknown>>>;

const english = {
  id: 'english',
  name: '영어 학원',
  place: 'ACADEMY' as const,
  cue: '영어 학원 갈 시간',
};
const block = { id: 7, weekdays: 21, start: 1020, minutes: 90, activity: english };
const plan: PlanNow = {
  block,
  at: '17:00',
  started: false,
  run: null,
  replies: [
    { id: 'ASK', label: '왜 가기 싫은지 먼저 물어보기' },
    { id: 'REST', label: '오늘은 쉬게 하기' },
  ],
  doing: '영어 학원에서 수업 듣는 중이에요',
};
const run = (over: Partial<NonNullable<PlanNow['run']>>) => ({
  first: 'WENT' as const,
  outcome: 'WENT' as const,
  line: '다녀올게.',
  by: '엄마',
  mine: true,
  reply: null,
  needsReply: false,
  ...over,
});

describe('일과표 알림 카드', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('보냈는데 거부하면 대응을 고른다', async () => {
    const onChange = jest.fn();
    mocked.sendPlan.mockResolvedValue({
      ...plan,
      run: run({
        first: 'REFUSED',
        outcome: 'REFUSED',
        line: '오늘 진짜 가기 싫어.',
        needsReply: true,
      }),
    });
    const view = await render(
      <PlanCard childId={1} called="하린이" plan={plan} onChange={onChange} />,
    );
    expect(screen.getByText('곧 영어 학원 갈 시간이에요')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('보내기'));
    });
    expect(mocked.sendPlan).toHaveBeenCalledWith(1, 7);
    const refused = onChange.mock.calls[0][0] as PlanNow;
    await view.rerender(
      <PlanCard childId={1} called="하린이" plan={refused} onChange={onChange} />,
    );
    expect(screen.getByText('오늘 진짜 가기 싫어.')).toBeTruthy();
    expect(screen.getByText('어떻게 할까요?')).toBeTruthy();
    mocked.replyPlan.mockResolvedValue({
      ...refused,
      run: run({ reply: '왜 가기 싫은지 먼저 물어보기' }),
    });
    await act(async () => {
      await fireEvent.press(screen.getByText('왜 가기 싫은지 먼저 물어보기'));
    });
    expect(mocked.replyPlan).toHaveBeenCalledWith(1, 7, 'ASK');
  });

  test('짝꿍이 먼저 정했으면 누가 정했는지 보여 준다', async () => {
    const onChange = jest.fn();
    mocked.sendPlan.mockRejectedValue(new ApiError(409, ''));
    mocked.planNow.mockResolvedValue({ ...plan, run: run({ mine: false, by: '아빠' }) });
    await render(<PlanCard childId={1} called="하린이" plan={plan} onChange={onChange} />);
    await act(async () => {
      await fireEvent.press(screen.getByText('오늘은 쉬게'));
    });
    expect(screen.getByText('이미 정해졌어요.')).toBeTruthy();
    expect((onChange.mock.calls[0][0] as PlanNow).run?.by).toBe('아빠');
    await render(
      <PlanCard
        childId={1}
        called="하린이"
        plan={{ ...plan, run: run({ mine: false, by: '아빠' }) }}
        onChange={onChange}
      />,
    );
    expect(screen.getByText('아빠가 보냈어요.')).toBeTruthy();
  });
});

describe('일과표 편집', () => {
  const data: ScheduleView = { blocks: [], activities: [english], freeHours: 98 };
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.me.mockResolvedValue({ childId: 1 });
    mocked.child.mockResolvedValue({ id: 1, name: '하린', ageYears: 8 } as ChildView);
  });

  test('활동·요일·시각·길이를 골라 넣고, 겹치면 알려 준다', async () => {
    mocked.schedule.mockResolvedValue(data);
    mocked.addBlock.mockResolvedValue({ ...data, blocks: [block], freeHours: 93 });
    await render(<ScheduleScreen />);
    expect(await screen.findByText('아직 정한 일정이 없어요. 아래에서 넣어 보세요.')).toBeTruthy();
    for (const label of ['영어 학원', '월', '수', '금', '1시간 반']) {
      await act(async () => {
        await fireEvent.press(screen.getByText(label));
      });
    }
    await act(async () => {
      await fireEvent.press(screen.getByText('일정 넣기'));
    });
    expect(mocked.addBlock).toHaveBeenCalledWith(1, {
      weekdays: 21,
      start: 1020,
      minutes: 90,
      activity: 'english',
    });
    expect(screen.getByText('월 수 금 17:00~18:30')).toBeTruthy();
    expect(screen.getByText('자유 시간 일주일 93시간')).toBeTruthy();

    mocked.addBlock.mockRejectedValue(new ApiError(409, ''));
    for (const label of ['영어 학원', '월']) {
      await act(async () => {
        await fireEvent.press(screen.getAllByText(label).at(-1)!);
      });
    }
    await act(async () => {
      await fireEvent.press(screen.getByText('일정 넣기'));
    });
    expect(
      screen.getByText('같은 시간에 다른 일정이 있어요. 시각이나 요일을 바꿔 주세요.'),
    ).toBeTruthy();
  });
});

describe('가는 중과 몰래 PC방', () => {
  test('학원 연락이 오면 카드에 보이고, 닫았어도 새 연락이면 다시 보인다', async () => {
    const onChange = jest.fn();
    const sent = { ...plan, started: true, run: run({}), phase: 'THERE' as const };
    const view = await render(
      <PlanCard childId={1} called="하린이" plan={sent} onChange={onChange} />,
    );
    await act(async () => {
      await fireEvent.press(screen.getByText('닫기'));
    });
    expect(screen.queryByText('다녀올게.')).toBeNull();
    const notice = '학원에서 연락이 왔어요. 오늘 하린이가 수업에 안 왔대요.';
    await view.rerender(
      <PlanCard
        childId={1}
        called="하린이"
        plan={{ ...sent, phase: 'PC', notice }}
        onChange={onChange}
      />,
    );
    expect(screen.getByText(notice)).toBeTruthy();
  });
});
