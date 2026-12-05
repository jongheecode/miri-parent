// 카카오 로그인 창에서 인가 코드만 받아 온다 (토큰 교환은 서버). 카카오는 http/https 돌아오는 주소만 받으므로
// 앱에서는 서버의 /auth/kakao/callback으로 돌아왔다가 miriparent://kakao로 넘어오고, 웹 미리보기는 /kakao로 바로 돌아온다
import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { API_BASE } from '@/api';

const query = (params: Record<string, string>) =>
  Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

/** 'scheme://path?a=1&b=2' → { a: '1', b: '2' } (React Native의 URL은 일부만 구현돼 있어 직접 읽는다) */
export function readQuery(url: string): Record<string, string> {
  const q = url.split('?')[1]?.split('#')[0] ?? '';
  return Object.fromEntries(
    q
      .split('&')
      .filter(Boolean)
      .map((pair) => {
        const [k, v = ''] = pair.split('=');
        return [decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' '))];
      }),
  );
}

/** 인가 코드와 그때 쓴 돌아오는 주소. 사용자가 창을 닫으면 null */
export async function kakaoCode(
  clientId: string,
): Promise<{ code: string; redirectUri: string } | null> {
  const web = Platform.OS === 'web';
  const redirectUri = web ? makeRedirectUri({ path: 'kakao' }) : `${API_BASE}/auth/kakao/callback`;
  const returnUrl = web ? redirectUri : makeRedirectUri({ scheme: 'miriparent', path: 'kakao' });
  const state = Crypto.randomUUID(); // 돌아온 응답이 우리 요청의 것인지 확인한다
  const url =
    'https://kauth.kakao.com/oauth/authorize?' +
    query({ client_id: clientId, redirect_uri: redirectUri, response_type: 'code', state });
  const res = await WebBrowser.openAuthSessionAsync(url, returnUrl);
  if (res.type !== 'success') return null;
  const q = readQuery(res.url);
  if (q.error === 'access_denied') return null; // 동의 화면에서 취소
  if (q.state !== state || !q.code) throw new Error('카카오 로그인 응답이 올바르지 않아요');
  return { code: q.code, redirectUri };
}
