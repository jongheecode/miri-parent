import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { describe, expect, jest, test } from '@jest/globals';

import { api, ApiError } from '@/api';
import { NeighborhoodEdit } from '@/components/neighborhood';

jest.mock('@/api', () => ({
  ...(jest.requireActual('@/api') as object),
  api: { neighborhood: jest.fn(), setNeighborhood: jest.fn() },
}));
const mocked = api as unknown as Record<string, jest.Mock<(...a: unknown[]) => Promise<unknown>>>;

describe('우리 동네', () => {
  test('동 이름과 학교 이름을 적어 저장하고, 기호가 있으면 알려 준다', async () => {
    mocked.neighborhood.mockResolvedValue({ dong: null, names: {} });
    mocked.setNeighborhood.mockResolvedValue({ dong: '망원동', names: { school: '망원초등학교' } });
    await render(<NeighborhoodEdit />);
    await act(async () => {
      await fireEvent.changeText(screen.getByLabelText('동 이름'), '망원동');
      await fireEvent.changeText(screen.getByLabelText('학교 실제 이름'), '망원초등학교');
    });
    await act(async () => {
      await fireEvent.press(screen.getByText('동네 이름 저장'));
    });
    expect(mocked.setNeighborhood).toHaveBeenCalledWith({
      dong: '망원동',
      names: { school: '망원초등학교' },
    });
    expect(screen.getByText('저장했어요. 동네 지도 이름표가 바뀌어요.')).toBeTruthy();

    mocked.setNeighborhood.mockRejectedValue(new ApiError(400, ''));
    await act(async () => {
      await fireEvent.press(screen.getByText('동네 이름 저장'));
    });
    expect(screen.getByText('이름은 20자 안에서 글자와 숫자로만 적어 주세요.')).toBeTruthy();
  });
});
