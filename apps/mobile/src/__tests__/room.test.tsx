import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { router } from 'expo-router';

import { ChildRoom } from '@/components/child-room';
import type { RealChild } from '@/components/home-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() },
}));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);

const base: RealChild = {
  name: '하린',
  ageYears: 5,
  sub: '유아기예요',
  place: 'home',
  title: '집 · 태어난 지 120일째',
  text: '하린이는 지금 집에서 그림 그리는 중이에요',
  say: '',
  mood: ['기분 좋음', '애착 안정', '마음 차분'],
  unanswered: false,
  look: { skin: '#F8D3B2', hair: '#3B2A22', shirt: '#F58AA6', longHair: true },
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});

describe('아이 방 (홈)', () => {
  test('아이를 누르면 말을 하고, 잠시 뒤 말풍선이 사라진다', async () => {
    await render(<ChildRoom real={base} />);
    expect(screen.getByText(base.text)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('하린이 쓰다듬기'));
    expect(screen.getByText('헤헤, 왜 불러?')).toBeTruthy(); // 기분 좋은 아이의 다음 말
    await act(async () => {
      jest.advanceTimersByTime(2500);
    });
    expect(screen.queryByText('헤헤, 왜 불러?')).toBeNull();
  });

  test('먼저 건넨 말은 말풍선으로 띄우고, 답하기는 대화로, 조금 있다가는 말풍선만 접는다', async () => {
    await render(
      <ChildRoom real={{ ...base, say: '나 오늘 유치원에서 넘어졌어', unanswered: true }} />,
    );
    expect(screen.getByText('나 오늘 유치원에서 넘어졌어')).toBeTruthy();
    expect(screen.getByLabelText('대화, 새 소식 있음')).toBeTruthy();
    await fireEvent.press(screen.getByText('답하기'));
    expect(router.push).toHaveBeenCalledWith('/chat');
    await fireEvent.press(screen.getByText('조금 있다가'));
    expect(screen.queryByText('나 오늘 유치원에서 넘어졌어')).toBeNull();
  });

  test('밤에는 잠들어 있고, 눌러도 깨지 않는다', async () => {
    await render(<ChildRoom real={{ ...base, asleep: true }} />);
    expect(screen.getByText('쿨쿨')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('하린이 쓰다듬기'));
    expect(screen.getByText('쿨… 쿨…')).toBeTruthy();
  });

  test('할머니 댁에 가 있으면 방에 아이가 없다', async () => {
    await render(<ChildRoom real={{ ...base, away: true }} />);
    expect(screen.getByText('하린이는 할머니 댁에 가 있어요')).toBeTruthy();
    expect(screen.queryByLabelText('하린이 쓰다듬기')).toBeNull();
  });

  test('동네 지도와 친구네로 간다', async () => {
    await render(<ChildRoom real={{ ...base, friendAlert: true }} />);
    await fireEvent.press(screen.getByText('동네'));
    expect(router.push).toHaveBeenCalledWith('/town');
    await fireEvent.press(screen.getByLabelText('친구네, 새 소식 있음'));
    expect(router.push).toHaveBeenCalledWith('/friends');
  });
});
