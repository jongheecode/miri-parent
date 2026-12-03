# 단계별 작업 계획

기획서의 MVP(0~6세, 10주) 일정을 클로드코드로 진행하기 좋게 쪼갠 것이다. 한 단계가 끝나면 실행해 보고 커밋한 뒤 다음 단계로 간다. 각 단계의 "시작 문장"을 클로드코드에 그대로 붙여 넣으면 된다.

## Phase 0. 레포 뼈대

- Expo 앱(`apps/mobile`, TypeScript, expo-router), Spring Boot 서버(`server`, Kotlin, Gradle), docker-compose로 로컬 PostgreSQL.
- 린트·포맷, `.env.example`, GitHub Actions(앱 타입체크, 서버 테스트).
- 완료 기준: 앱이 시뮬레이터에서 빈 화면으로 뜨고, 서버 `/health`가 200을 준다.

> 시작 문장: "CLAUDE.md와 docs를 읽고 build-plan의 Phase 0을 해줘. 시작 전에 만들 파일 목록부터 보여줘."

## Phase 1. 디자인 시스템

- 색·글꼴 토큰, Panel, PrimaryButton, SecondaryButton, IconButton, Chip, Choice, Plate, Gauge, ChildAvatar 컴포넌트.
- 컴포넌트를 한 화면에 모아 보는 개발용 화면.
- 완료 기준: design-guide.md의 값과 눈으로 비교해 같다.

> 시작 문장: "Phase 1 해줘. design/reference의 CSS 값을 기준으로 컴포넌트를 만들어줘."

## Phase 2. 화면 (가짜 데이터)

- 6개 화면을 `design/reference` 그대로 옮긴다. 데이터는 `data/*.json`을 읽는 목업.
- 홈 지도는 이 단계의 핵심이다: 드래그, 해금 안개, 장소 탭 → 확대 → 실내 전환, 아이 핀 이동.
- 완료 기준: 서버 없이 화면 사이를 오가며 데모와 같은 흐름이 된다.

> 시작 문장: "Phase 2에서 홈 화면부터 해줘. Main.dc.html과 data/places.json을 기준으로."

## Phase 3. 서버 상태 엔진

- 기획서 데이터 모델 그대로 테이블 생성 (User, TraitProfile, Family, Child, ChildState, Event, Interaction, Memory, Report + 소셜 Cohort 등은 V2).
- 인증(소셜 로그인), 성향 상속, 하루 단위 상태 갱신, 이벤트 조건 판정, 장소 해금, 스케줄러(나이 증가, 아침 메시지).
- 완료 기준: 규칙 엔진 단위 테스트 통과, 배속 모드로 0~6세를 한 번에 돌려 볼 수 있다.

> 시작 문장: "Phase 3 해줘. LLM 없이 규칙만으로 아이 상태가 바뀌게. 기획서의 지표 체계와 공식을 그대로 써줘."

## Phase 4. 앱 ↔ 서버 연결

- REST API, 앱의 목업 데이터를 실제 API로 교체, 푸시 알림(아침 메시지, 커플 응답).
- 완료 기준: 실제 계정으로 아이를 낳고 하루 루프를 돈다.

## Phase 5. LLM

- Claude API로 아이 대사 생성, 부모 자유 입력 분류(따뜻함·구조), 메모리 3단계, 안전 필터, 프롬프트 캐싱.
- 완료 기준: LLM 출력이 상태를 직접 바꾸지 않는다는 테스트, 안전 필터 테스트 통과.

## Phase 6. 커플 모드와 리포트

- 커플 연결(초대 코드), 동시 응답과 불일치 반응, 주간 리포트(개인·커플).

## Phase 7. 내부 테스트

- 개발자용 배속 모드로 28주 밸런스 점검, 이벤트 60개 채우기, 커플 10쌍 클로즈드 베타 준비.

## MVP 다음 (V2, V3)

- V2: 친구 맺기, 두 집 공동 사건(`Friend.dc.html`, `data/sample-events.json`의 `coop_lunch_fight`), 우정 사진, 시즌 이벤트, 나이별 라운지.
- V3: 7~18세, 선배 부모 답변, 유아용품·육아 서비스 연계.
- 선택 통계는 집계만 하면 되므로 MVP 막바지에 넣어도 된다.
