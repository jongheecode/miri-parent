import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

// 카카오 로그인 창이 돌아오는 주소. 웹에서는 이 페이지가 팝업을 닫고 결과를 로그인 화면에 넘긴다
WebBrowser.maybeCompleteAuthSession();

export default function KakaoReturn() {
  return <Redirect href="/" />;
}
