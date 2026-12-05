// 구글 로그인 (안드로이드·iOS). @react-native-google-signin/google-signin의 무료 Original API.
// 개발 빌드가 필요하다 (Expo Go 불가). 웹은 google-login.web.ts가 대신 쓰인다.
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/** 이 기기에서 구글 로그인을 쓸 수 있는지 (키가 있어야 버튼을 보인다) */
export const googleAvailable = !!webClientId;

let configured = false;

/** 구글 ID 토큰. 사용자가 취소하면 null */
export async function googleIdToken(): Promise<string | null> {
  if (!webClientId) throw new Error('구글 로그인 키가 없어요');
  if (!configured) {
    // webClientId: ID 토큰을 받으려면 필요하고, 서버가 aud로 확인하는 값이다
    GoogleSignin.configure({ webClientId, iosClientId });
    configured = true;
  }
  try {
    await GoogleSignin.hasPlayServices();
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null; // 취소
    return res.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return null;
    throw e;
  }
}
