# 디자인 원본 읽는 법

`reference/`의 `.dc.html` 파일은 Claude 디자인 캔버스에서 만든 화면 원본이다. 브라우저로 바로 열면 제대로 보이지 않는다. 화면을 그리는 런타임이 따로 있기 때문이다. 대신 아래처럼 읽으면 화면을 정확히 옮길 수 있다.

- `<helmet>` 안의 `<style>`: 컴포넌트 클래스(`c-panel`, `c-btn`, `g-panel` 등)의 CSS 값.
- `<x-dc>` 안의 마크업: 화면 구조와 위치. 스타일은 거의 다 인라인이라 크기·여백·색이 그대로 적혀 있다.
- `{{이름}}`: 아래 스크립트의 `renderVals()`가 채우는 값.
- `<sc-if value="{{조건}}">`: 조건부로 보이는 부분.
- `<sc-for list="{{목록}}" as="x">`: 반복되는 부분.
- 맨 아래 `<script type="text/x-dc">`의 `class Component`: 화면 상태(`this.state`), 데이터, 버튼 동작.
- `<a href="Chat.dc.html">`: 다른 화면으로 가는 링크 (앱에서는 라우트).

이미지 경로는 이 키트의 `assets/` 파일로 바꿔 두었다.

| 파일 | 화면 |
| --- | --- |
| Main.dc.html | 홈 (동네 지도, 장소 실내) |
| Birth.dc.html | 아이 탄생 |
| Chat.dc.html | 아이와 대화 |
| Teacher.dc.html | 담임 선생님 사건 |
| Report.dc.html | 1주차 결산 |
| Friend.dc.html | 친구네와 같이 푸는 사건 |

화면 캡처가 더 필요하면 캔버스에서 각 화면을 캡처해 `design/screens/`에 넣어 두면 클로드코드가 이미지로도 비교할 수 있다.
