import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import Login from '@/app/login';

// 카카오 키는 화면을 그릴 때 읽으므로 테스트마다 바꿔 넣는다
const mockPrompt = jest.fn<() => Promise<{ code: string; redirectUri: string } | null>>();
jest.mock('@/lib/kakao-login', () => ({ kakaoCode: () => mockPrompt() }));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
const mockGoogleIdToken = jest.fn<() => Promise<string | null>>();
let mockGoogleOn = false;
jest.mock('@/lib/google-login', () => ({
  get googleAvailable() {
    return mockGoogleOn;
  },
  googleIdToken: () => mockGoogleIdToken(),
}));
const mockKakaoLogin = jest.fn<(code: string, redirectUri: string) => Promise<void>>();
const mockGoogleLogin = jest.fn<(token: string) => Promise<void>>();
jest.mock('@/api', () => ({
  api: {
    kakaoLogin: (code: string, uri: string) => mockKakaoLogin(code, uri),
    googleLogin: (token: string) => mockGoogleLogin(token),
    devLogin: jest.fn(),
  },
  startRoute: async () => '/survey',
}));

function loadLogin(kakaoKey: string) {
  process.env.EXPO_PUBLIC_KAKAO_REST_KEY = kakaoKey;
  return Login;
}

describe('소셜 로그인', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGoogleOn = false;
  });

  test('키가 없으면 소셜 버튼이 없다', async () => {
    const Login = loadLogin('');
    await render(<Login />);
    expect(screen.queryByText('카카오로 시작하기')).toBeNull();
    expect(screen.queryByText('Google로 시작하기')).toBeNull();
  });

  test('카카오: 로그인 창에서 받은 인가 코드를 서버에 넘긴다', async () => {
    mockPrompt.mockResolvedValue({
      code: 'abc',
      redirectUri: 'https://api.example/auth/kakao/callback',
    });
    mockKakaoLogin.mockResolvedValue();
    const { router } = jest.requireMock('expo-router') as { router: { replace: jest.Mock } };
    const Login = loadLogin('kakao-rest-key');
    await render(<Login />);
    await act(async () => {
      await fireEvent.press(screen.getByText('카카오로 시작하기'));
    });
    expect(mockKakaoLogin).toHaveBeenCalledWith('abc', 'https://api.example/auth/kakao/callback');
    expect(router.replace).toHaveBeenCalledWith('/survey');
  });

  test('카카오 창을 닫으면 아무 일도 없다', async () => {
    mockPrompt.mockResolvedValue(null);
    const Login = loadLogin('kakao-rest-key');
    await render(<Login />);
    await act(async () => {
      await fireEvent.press(screen.getByText('카카오로 시작하기'));
    });
    expect(mockKakaoLogin).not.toHaveBeenCalled();
    expect(screen.queryByText(/로그인하지 못했어요/)).toBeNull();
  });

  test('구글: ID 토큰을 서버에 넘긴다', async () => {
    mockGoogleOn = true;
    mockGoogleIdToken.mockResolvedValue('id-token');
    mockGoogleLogin.mockResolvedValue();
    const Login = loadLogin('');
    await render(<Login />);
    await act(async () => {
      await fireEvent.press(screen.getByText('Google로 시작하기'));
    });
    expect(mockGoogleLogin).toHaveBeenCalledWith('id-token');
  });
});

describe('카카오 응답 읽기', () => {
  test('돌아온 주소에서 code와 state를 읽는다', () => {
     
    const { readQuery } = jest.requireActual(
      '@/lib/kakao-login',
    ) as typeof import('@/lib/kakao-login');
    expect(readQuery('miriparent://kakao?code=a%2Bb&state=xyz')).toEqual({
      code: 'a+b',
      state: 'xyz',
    });
    expect(readQuery('miriparent://kakao')).toEqual({});
  });
});
