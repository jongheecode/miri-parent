import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import Birth from '@/app/birth';
import Chat from '@/app/chat';
import Friend from '@/app/friend';
import Home from '@/app/home';
import Report from '@/app/report';
import Teacher from '@/app/teacher';

import { router as mockRouter } from 'expo-router';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn() },
}));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('아이 탄생', () => {
  test('이름을 바꾸면 시작 버튼 문구가 따라 바뀌고, 누르면 홈으로 간다', async () => {
    await render(<Birth />);
    expect(screen.getByText('하린이 키우기 시작')).toBeTruthy();
    expect(screen.getByText(/실제 유전 예측이 아니에요/)).toBeTruthy();
    await fireEvent.press(screen.getByText('이름 추천'));
    expect(screen.getByText('서아 키우기 시작')).toBeTruthy();
    await fireEvent.press(screen.getByText('서아 키우기 시작'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/home');
  });
});

describe('대화', () => {
  test('선택지 → 내 대사 → 아이 대답과 능력치 변화, 기억 스티커', async () => {
    await render(<Chat />);
    await fireEvent.press(screen.getByText('그래, 학원 끝나고 6시까지만 놀고 와'));
    expect(screen.getByText('엄마')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('다음 대사 보기'));
    expect(screen.getByText(/엄마 최고/)).toBeTruthy();
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.getByText('기억했어요: 6시 귀가 약속')).toBeTruthy();
    await fireEvent.press(screen.getByText('다시 고르기'));
    expect(screen.getByText('어떻게 답할까요?')).toBeTruthy();
  });

  test('오늘 대화 기록을 열고 닫는다', async () => {
    await render(<Chat />);
    await fireEvent.press(screen.getByLabelText('오늘 대화 기록 보기'));
    expect(screen.getByText('오늘 대화 기록')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('닫기'));
    expect(screen.queryByText('오늘 대화 기록')).toBeNull();
  });
});

describe('선생님 사건', () => {
  const second = '도윤이가 먼저 필통을 던졌다고 하던데, 그 부분도 확인해 주실 수 있을까요?';

  test('아이 카드를 뒤집기 전에는 두 번째 답장을 고를 수 없다', async () => {
    await render(<Teacher />);
    await fireEvent.press(screen.getByText(second));
    expect(screen.queryByText('사건 해결')).toBeNull();
    expect(screen.getByText('하린이 카드를 뒤집으면 두 번째 답장이 열려요')).toBeTruthy();
  });

  test('카드를 뒤집고 답하면 보너스와 함께 사건이 해결된다', async () => {
    await render(<Teacher />);
    await fireEvent.press(screen.getByLabelText('하린이에게 물어보고 이야기 카드 뒤집기'));
    await fireEvent.press(screen.getByText(second));
    expect(screen.getByText('사건 해결')).toBeTruthy();
    expect(screen.getByText('아이 말을 먼저 들어 준 보너스')).toBeTruthy();
    await fireEvent.press(screen.getByText('도윤이네와 이어서 풀기'));
    expect(mockRouter.push).toHaveBeenCalledWith('/friend');
  });
});

describe('홈 지도', () => {
  test('나이가 안 된 장소를 누르면 언제 열리는지 알려 준다', async () => {
    jest.useFakeTimers();
    await render(<Home />);
    await fireEvent.press(screen.getByText('2살'));
    await fireEvent.press(screen.getByLabelText('학원'));
    expect(screen.getByText('학원 · 5살부터 열려요')).toBeTruthy();
    jest.useRealTimers();
  });

  test('장소를 누르면 실내로 들어가고, 아이가 있는 곳이면 말 걸기가 보인다', async () => {
    await render(<Home />);
    await fireEvent.press(screen.getByLabelText('학원'));
    expect(screen.getByText('하린이 여기 있어요')).toBeTruthy();
    expect(screen.getByText('하린이에게 말 걸기')).toBeTruthy();
    await fireEvent.press(screen.getByText('동네로 나가기'));
    expect(screen.getByText('16:00으로 빨리 감기')).toBeTruthy();
  });

  test('16:00 빨리 감기: 학원에서 PC방으로 이동한 뒤 도착한다', async () => {
    jest.useFakeTimers();
    await render(<Home />);
    await fireEvent.press(screen.getByText('16:00으로 빨리 감기'));
    expect(screen.getByText('이동 중: 학원에서 PC방으로')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(650 * 6);
    });
    expect(screen.getByText('PC방 도착')).toBeTruthy();
    await fireEvent.press(screen.getByText('지금으로 돌아가기'));
    expect(screen.getByText('학원 · 수학 수업 중')).toBeTruthy();
    jest.useRealTimers();
  });
});

describe('주간 결산', () => {
  test('나 / 우리 두 사람 탭을 오간다', async () => {
    await render(<Report />);
    expect(screen.getByText('다정한 규칙쟁이')).toBeTruthy();
    await fireEvent.press(screen.getByText('우리 두 사람'));
    expect(screen.getByText('부부 호흡')).toBeTruthy();
    await fireEvent.press(screen.getByText('미션 받기'));
    expect(screen.getByText('미션을 받았어요')).toBeTruthy();
  });
});

describe('친구네와 같이 푸는 사건', () => {
  test('우리 집 선택 → 상대 대기 → 공개, 상대 선택을 바꾸면 결과가 바뀐다', async () => {
    jest.useFakeTimers();
    await render(<Friend />);
    await fireEvent.press(screen.getByText('하린이 이야기부터 들어 줄래요'));
    expect(screen.getByText('도윤이네가 고르는 중')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(1600);
    });
    expect(screen.getByText('다음 날, 둘이 먼저 화해했어요')).toBeTruthy();
    await fireEvent.press(screen.getByText('사과부터'));
    expect(screen.getByText('도윤이만 사과해서 조금 어색해요')).toBeTruthy();
    jest.useRealTimers();
  });
});
