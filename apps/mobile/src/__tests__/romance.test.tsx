import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { describe, expect, jest, test } from '@jest/globals';

import { api, type Romance } from '@/api';
import { RomanceCard } from '@/components/romance-card';

jest.mock('@/api', () => ({
  ...(jest.requireActual('@/api') as object),
  api: { consent: jest.fn(), romance: jest.fn() },
}));
const mocked = api as unknown as Record<string, jest.Mock<(...a: unknown[]) => Promise<unknown>>>;

const proposed: Romance = {
  id: 3,
  partner: '도윤',
  stage: 'PROPOSED',
  line: '나 도윤이랑 결혼하고 싶어. 두 집 다 허락해 주면 좋겠어.',
  since: '2026-12-01',
  myConsent: null,
  theirConsent: null,
  weddingOn: null,
};

describe('연애와 결혼 소식', () => {
  test('청혼하면 우리 집이 허락하거나 반대한다', async () => {
    const onChange = jest.fn();
    mocked.consent.mockResolvedValue({ ...proposed, myConsent: true });
    await render(<RomanceCard romance={proposed} onChange={onChange} />);
    expect(screen.getByText('도윤이와 결혼하고 싶대요')).toBeTruthy();
    expect(screen.queryByText('닫기')).toBeNull(); // 답하기 전에는 닫지 않는다
    await act(async () => {
      await fireEvent.press(screen.getByText('결혼 허락하기'));
    });
    expect(mocked.consent).toHaveBeenCalledWith(3, true);
    expect((onChange.mock.calls[0][0] as Romance).myConsent).toBe(true);
  });

  test('연애 중에는 소식만 보이고 닫을 수 있다', async () => {
    await render(
      <RomanceCard
        romance={{ ...proposed, stage: 'DATING', line: '엄마, 나 요즘 도윤이랑 만나.' }}
        onChange={jest.fn()}
      />,
    );
    expect(screen.getByText('도윤이랑 만나는 중')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('닫기'));
    });
    expect(screen.queryByText('도윤이랑 만나는 중')).toBeNull();
  });

  test('결혼하면 축사와 하객이 보인다', async () => {
    await render(
      <RomanceCard
        romance={{
          ...proposed,
          stage: 'MARRIED',
          line: '와 줘서 고마워. 키워 줘서 고마워.',
          wedding: { guests: 2, toast: '도윤과 하린이 오늘 가족이 됐어요.', photo: null },
        }}
        onChange={jest.fn()}
      />,
    );
    expect(screen.getByText('도윤이와 결혼했어요')).toBeTruthy();
    expect(screen.getByText('도윤과 하린이 오늘 가족이 됐어요.')).toBeTruthy();
    expect(screen.getByText('친구 가족 2집이 축하하러 왔어요.')).toBeTruthy();
  });
});
