import { afterEach, describe, expect, jest, test } from '@jest/globals';

import { api, startRoute } from '@/api';
import { pushTarget } from '@/lib/push-target';

// 기기 보안 저장소 대신 메모리
jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => m.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void m.set(k, v),
    deleteItemAsync: async (k: string) => void m.delete(k),
  };
});

const respond = (status: number, body: unknown) =>
  Promise.resolve({
    ok: status < 400,
    status,
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response);

describe('첫 화면 고르기', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('토큰이 없으면 서비스 소개부터', async () => {
    await api.logout();
    expect(await startRoute()).toBe('/onboarding');
  });

  test('설문 전이면 설문, 가족이 없으면 커플 연결, 아이가 없으면 탄생, 있으면 홈', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockImplementationOnce(() => respond(200, { accessToken: 't' }));
    await api.devLogin('me');
    for (const [me, route] of [
      [{ hasTraits: false, familyId: null, childId: null }, '/survey'],
      [{ hasTraits: true, familyId: null, childId: null }, '/couple'],
      [{ hasTraits: true, familyId: 1, childId: null }, '/birth'],
      [{ hasTraits: true, familyId: 1, childId: 3 }, '/home'],
    ] as const) {
      fetchMock.mockImplementationOnce(() => respond(200, me));
      expect(await startRoute()).toBe(route);
    }
    const headers = (fetchMock.mock.calls[1][1] as RequestInit).headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer t');
  });

  test('토큰이 만료(401)되면 지우고 로그인으로', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockImplementationOnce(() => respond(200, { accessToken: 't' }));
    await api.devLogin('me');
    fetchMock.mockImplementationOnce(() => respond(401, {}));
    expect(await startRoute()).toBe('/login');
    expect(await api.hasToken()).toBe(false);
  });
});

describe('알림을 누르면', () => {
  test('공동 사건 알림은 친구네로, 나머지는 대화로', () => {
    expect(pushTarget({ screen: 'friends' })).toBe('/friends');
    expect(pushTarget({ childId: 1 })).toBe('/chat');
    expect(pushTarget(null)).toBe('/chat');
  });
});
