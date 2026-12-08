// 시험용 빌드: 개발 중이거나 지인 공유 빌드(npm run share)일 때. 이름 로그인, 하루 넘기기·한 살 올리기를 보인다
export const testMode = __DEV__ || process.env.EXPO_PUBLIC_DEV_LOGIN === 'true';
