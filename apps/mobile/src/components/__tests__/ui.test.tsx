import { expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import Dev from '@/app/dev';
import { Choice, Gauge, IconButton, PrimaryButton } from '@/components/ui';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);

test('컴포넌트 모아 보기 화면이 모든 컴포넌트를 그린다', async () => {
  await render(<Dev />);
  for (const text of ['두 집 공동 사건', '결과', '하린이 키우기 시작', '하린 · 4살', '고유 특성']) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.getAllByText('하')).toHaveLength(3);
});

test('버튼과 선택지는 누르면 반응하고, 막힌 선택지는 반응하지 않는다', async () => {
  const press = jest.fn();
  const blocked = jest.fn();
  await render(
    <>
      <PrimaryButton label="답장" onPress={press} />
      <IconButton icon="close" label="닫기" onPress={press} />
      <Choice label="열린 답" onPress={press} />
      <Choice label="막힌 답" onPress={blocked} disabled />
    </>,
  );
  await fireEvent.press(screen.getByText('답장'));
  await fireEvent.press(screen.getByLabelText('닫기'));
  await fireEvent.press(screen.getByText('열린 답'));
  await fireEvent.press(screen.getByText('막힌 답'));
  expect(press).toHaveBeenCalledTimes(3);
  expect(blocked).not.toHaveBeenCalled();
});

test('게이지는 0~100 밖의 값을 잘라 낸다', async () => {
  const { toJSON } = await render(<Gauge value={140} color="#FF8FAB" />);
  expect(JSON.stringify(toJSON())).toContain('"width":"100%"');
});
