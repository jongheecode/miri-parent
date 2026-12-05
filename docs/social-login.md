# 카카오·구글 로그인 연결

코드는 들어가 있고, 키만 넣으면 버튼이 나타납니다. 키가 없으면 로그인 화면에는 개발용 로그인만 보입니다.

## 카카오

카카오는 로그인 창이 돌아오는 주소로 http/https만 받습니다. 그래서 앱은 서버를 한 번 거쳐 돌아옵니다.

```
앱 → 카카오 로그인 창 → https://<서버>/auth/kakao/callback → miriparent://kakao?code=… → 앱
앱 → 서버 POST /auth/kakao/code (인가 코드) → 서버가 토큰 교환·확인 → 로그인
```

1. [카카오 디벨로퍼스](https://developers.kakao.com)에서 앱을 만듭니다.
2. **카카오 로그인**을 켭니다.
3. **리다이렉트 URI**를 등록합니다. 글자 하나까지 정확히 같아야 합니다.
   - 실기기·베타: `https://<서버 주소>/auth/kakao/callback`
   - 웹 미리보기: `http://localhost:8081/kakao`
4. 키를 넣습니다.

   | 값 | 넣을 곳 |
   | --- | --- |
   | 앱 ID | 서버 `.env`의 `KAKAO_APP_ID` (토큰이 우리 앱 것인지 확인) |
   | REST API 키 | 서버 `KAKAO_REST_KEY`, 앱 `apps/mobile/.env`의 `EXPO_PUBLIC_KAKAO_REST_KEY` |
   | 클라이언트 시크릿 (기본으로 켜져 있음) | 서버 `KAKAO_CLIENT_SECRET`만. 앱에는 넣지 않습니다 |

5. 동의항목은 따로 켜지 않아도 됩니다. 회원번호만 씁니다.

## 구글

무료 라이브러리(`@react-native-google-signin/google-signin`)를 씁니다. 안드로이드·iOS 개발 빌드에서만 동작하고, 웹 미리보기에서는 버튼이 숨겨집니다.

1. [Google Cloud Console](https://console.cloud.google.com)에서 OAuth 클라이언트를 만듭니다.
   - **웹 애플리케이션** 클라이언트: 이 ID가 ID 토큰의 대상(aud)입니다.
   - **Android** 클라이언트: 패키지 이름과 서명 인증서 SHA-1을 등록합니다(EAS 빌드의 인증서).
   - **iOS** 클라이언트: 번들 ID를 등록합니다.
2. 키를 넣습니다.

   | 값 | 넣을 곳 |
   | --- | --- |
   | 웹 클라이언트 ID | 서버 `GOOGLE_CLIENT_IDS`, 앱 `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` |
   | iOS 클라이언트 ID | 앱 `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` |
   | iOS URL 스킴 (`com.googleusercontent.apps.…`) | 앱 `GOOGLE_IOS_URL_SCHEME`. 값이 있을 때만 `app.config.ts`가 구글 설정 플러그인을 붙입니다 |

3. 개발 빌드를 다시 만듭니다: `npx expo prebuild --clean` 다음에 `npx expo run:android` 또는 EAS 빌드.

## 실기기에서 확인할 것

이 부분은 키가 없어 아직 확인하지 못했습니다.

- 카카오: 로그인 뒤 앱으로 돌아올 때 홈이나 설문으로 바로 넘어가는지(중간에 소개 화면이 잠깐 보이지 않는지)
- 구글: 안드로이드에서 SHA-1이 맞지 않으면 `DEVELOPER_ERROR`가 납니다
- 두 방식 모두, 같은 사람이 다시 로그인하면 같은 계정으로 들어가는지
