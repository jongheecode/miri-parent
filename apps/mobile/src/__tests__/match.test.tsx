import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { api, type Match } from '@/api';
import MatchScreen from '@/app/match';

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
    match: jest.fn(),
    matchList: jest.fn(),
    matchAsk: jest.fn(),
    matchAnswer: jest.fn(),
    matchBlock: jest.fn(),
  },
}));
const mocked = api as unknown as Record<string, jest.Mock<(...a: unknown[]) => Promise<unknown>>>;

const look = { skin: '#F1C7A8', hair: '#3A2A20', shirt: '#8FA8E0', longHair: false };
const card = {
  childId: 9,
  initial: '나',
  age: 26,
  about: '요즘 자기 생각을 또박또박 말해요.',
  look,
};
const base: Match = { listed: true, eligible: true, candidates: [card], incoming: [], sent: [] };

describe('소개팅 주선', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('상대는 나이·첫 글자·성격 한 줄만 보이고, 신청할 수 있다', async () => {
    mocked.match.mockResolvedValue(base);
    mocked.matchAsk.mockResolvedValue({ ...base, sent: [9] });
    await render(<MatchScreen />);
    expect(await screen.findByText('26살')).toBeTruthy();
    expect(screen.getByText('이름 첫 글자 나')).toBeTruthy();
    expect(screen.getByText('요즘 자기 생각을 또박또박 말해요.')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('소개팅 신청하기'));
    });
    expect(mocked.matchAsk).toHaveBeenCalledWith(9);
    expect(screen.getByText('신청했어요. 상대 가족의 답을 기다려요.')).toBeTruthy();
  });

  test('받은 신청을 수락하고, 차단할 수 있다', async () => {
    mocked.match.mockResolvedValue({ ...base, candidates: [], incoming: [{ id: 4, from: card }] });
    mocked.matchAnswer.mockResolvedValue({ ...base, eligible: false, candidates: [] });
    await render(<MatchScreen />);
    await act(async () => {
      await fireEvent.press(await screen.findByText('수락하기'));
    });
    expect(mocked.matchAnswer).toHaveBeenCalledWith(4, true);
    expect(screen.getByText('19살이 넘고 만나는 사람이 없을 때 주선할 수 있어요.')).toBeTruthy();
  });

  test('19살 전이면 올릴 수 없다는 안내만 보인다', async () => {
    mocked.match.mockResolvedValue({ ...base, eligible: false, listed: false, candidates: [] });
    await render(<MatchScreen />);
    expect(
      await screen.findByText('19살이 넘고 만나는 사람이 없을 때 주선할 수 있어요.'),
    ).toBeTruthy();
    expect(screen.queryByText('우리 아이 소개팅 주선에 올리기')).toBeNull();
  });
});
