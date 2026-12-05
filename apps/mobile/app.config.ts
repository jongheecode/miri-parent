import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json 위에 환경에 따라 달라지는 설정만 얹는다.
// 구글 로그인 설정 플러그인은 iOS URL 스킴(iOS OAuth 클라이언트의 com.googleusercontent.apps.…)이 있을 때만 붙인다.
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME;
  return {
    ...config,
    name: config.name ?? '미리부모',
    slug: config.slug ?? 'miri-parent',
    plugins: [
      ...(config.plugins ?? []),
      ...(iosUrlScheme
        ? [['@react-native-google-signin/google-signin', { iosUrlScheme }] as [string, unknown]]
        : []),
    ],
  };
};
