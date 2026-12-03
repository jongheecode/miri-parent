import { Redirect } from 'expo-router';

// 데모 흐름은 아이 탄생에서 시작한다
export default function Index() {
  return <Redirect href="/birth" />;
}
