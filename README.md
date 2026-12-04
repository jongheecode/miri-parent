# 미리부모 (가칭)

커플이나 예비 부모가 두 사람의 성향을 물려받은 AI 아이를 0세부터 키워 보는 육아 시뮬레이션 앱입니다.
아이는 동네 지도 위에서 스스로 움직이고, 먼저 말을 걸고, 학교에서 사건을 만듭니다. 부모가 어떻게 답하느냐에 따라 아이가 자랍니다.

목적은 출산 장려가 아닙니다. 아이를 가질지 정하기 전에 **내 양육 방식, 그리고 두 사람의 양육관 차이를 미리 마주해 보는 것**입니다.

> 아이의 성향('성향 DNA')은 실제 유전 예측이 아닙니다. 두 사람이 답한 성향 설문을 섞어 만든 게임 속 모습이고, 아이의 말은 AI가 만듭니다. 배경 이미지도 AI로 생성했습니다.

## 화면

| 시작 | 커플 연결 | 아이 탄생 | 동네 지도 (홈) | 
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/01-login.png" width="190"> | <img src="docs/screenshots/02-couple.png" width="190"> | <img src="docs/screenshots/03-birth.png" width="190"> | <img src="docs/screenshots/04-home.png" width="190"> |
| **아이가 먼저 말을 건다** | **엄마·아빠 답이 갈리면** | **주간 결산 (나)** | **주간 결산 (우리 두 사람)** |
| <img src="docs/screenshots/05-chat-choices.png" width="190"> | <img src="docs/screenshots/06-chat-mismatch.png" width="190"> | <img src="docs/screenshots/07-report-me.png" width="190"> | <img src="docs/screenshots/08-report-couple.png" width="190"> |
| **선생님 사건 (디자인 데모)** | **친구네 공동 사건 (디자인 데모, V2)** | | |
| <img src="docs/screenshots/09-teacher.png" width="190"> | <img src="docs/screenshots/10-friend.png" width="190"> | | |

웹 미리보기(`npx expo start --web`)를 390×844 기준으로 찍었습니다. 아이 대사는 API 키 없이 미리 만든 대사로 돌린 화면입니다.

## 기능

**아이 만들기**
- 성향 설문 20문항. 서버에는 축별 점수만 남기고 문항별 답은 저장하지 않습니다.
- 두 사람의 성향 평균에 무작위 값을 섞어 기질 5축(활발함, 예민함, 호기심, 끈기, 다정함)이 정해지고, 어느 부모를 닮았는지 표시됩니다.
- 커플 연결: 6자리 초대 코드로 연결하고, 아이가 나를 부를 이름(엄마·아빠)을 고릅니다. 혼자 시작할 수도 있습니다.

**하루 루프** (서버 스케줄러)
- 새벽 4시 상태 갱신: 스트레스 회복, 기질 이동, 나이·발달 구간·장소 해금. 3일 넘게 답이 없으면 '조부모 돌봄'으로 지표 변화가 멈춥니다.
- 아침 8시 이벤트: 나이·지표·기질·열린 장소 조건에 맞는 이벤트를 고르고 푸시를 보냅니다.
- 동네 지도: 아이가 지금 있는 장소에 핀이 꽂히고, 나이에 따라 장소가 열립니다(놀이터 → 학원 → 학교 → 편의점·PC방·노래방).

**대화**
- 아이가 먼저 보낸 말에 선택지나 '직접 말하기'(자유 입력)로 답합니다.
- 자유 대화는 하루 10턴입니다.
- 부모의 말은 따뜻함(W)과 구조(S) 두 축, 그리고 정해 둔 30개 태그로 분류됩니다. 지표 변화는 `Δ지표 = 기본 효과(W, S) × 기질 적합도 × 나이 가중치` 규칙으로 계산합니다.

**커플 동시 응답**
- 같은 이벤트가 두 사람에게 따로 갑니다. 먼저 답한 사람은 상대를 기다리고, 상대에게는 푸시가 갑니다.
- 둘 다 답하면 두 답의 효과를 반씩 합쳐 반영합니다. 12시간 안에 한 명만 답하면 그 답으로 진행합니다.
- W나 S가 2 이상 차이 나면 의견이 갈린 것으로 봅니다. 아이의 스트레스가 오르고, 아이는 "엄마랑 아빠 말이 달라… 누구 말 들어?" 하고 혼란스러워합니다.

**주간 결산**
- 나: 이번 주 칭호, 양육 성향 지도(지난주 → 이번 주), 지표 변화, 칭찬 도장판, 기질에 덜 맞았던 순간 3개와 이유, 팁 카드.
- 우리 두 사람: 두 사람의 좌표 비교, 부부 호흡(의견이 맞은 비율), 의견이 갈린 일과 그때 아이의 반응, 육아 분담(답한 횟수), 함께 나눌 질문.
- 점수로 판정하지 않고 패턴과 근거를 보여 줍니다. '잘못'이 아니라 '차이'로 씁니다.

**이벤트 61개** (일상 41, 이정표 10, 위기 10)
- 첫 웃음, 첫걸음, 첫 등원, 태권도 조르기 같은 0~5세 이정표가 있습니다.
- 위기 이벤트는 숨은 지표(스트레스, 신뢰)와 상태 조건이 맞을 때만 열립니다.
- 선택지가 장소를 열 수 있습니다. 예를 들어 태권도를 허락하면 학원이 지도에 열립니다.

**설정과 기록**
- 아침 알림 시간(6~22시)을 고를 수 있습니다. 이미 답한 날은 알리지 않습니다.
- 휴가 모드(최대 2주): 쉬는 동안은 나이와 지표가 그대로이고 이벤트도 오지 않습니다.
- 커플 해제: 아이의 성장이 멈추고, 두 사람 모두 30일 동안 기록을 볼 수 있습니다. 그 뒤에는 지워집니다.
- 계정 삭제: 혼자 키우던 아이는 함께 지워집니다. 커플이면 상대에게 30일 동안 기록이 남습니다.
- 성장 기록: 지나온 이정표(그날 누가 어떻게 답했는지)와 아이의 기억 카드를 볼 수 있습니다.

**LLM (Claude API)**
- 아이 대사는 중간급 모델(`claude-sonnet-5-5`), 응답 분류와 안전 검사는 경량 모델(`claude-haiku-5-5`)이 맡습니다. 고정 규칙과 아이 시트에는 프롬프트 캐싱을 씁니다.
- 메모리 3단계: 최근 대화 20턴, 주간 요약, 기억 카드 50개.
- API 키가 없으면 미리 만든 대사와 단어 규칙 분류로 동작합니다.

## 설계 원칙

- **규칙 엔진이 결정하고, LLM은 문장만 씁니다.** 지표 변화, 이벤트 발생, 사건 결과, 장소 해금은 모두 서버의 규칙 데이터(`server/.../engine`)가 정합니다. LLM의 분류 결과는 범위를 자르고 정해 둔 태그만 남긴 뒤 엔진에 넘깁니다. 이 원칙은 통합 테스트로 검증합니다.
- **안전 가드레일:** 규칙 필터와 LLM 안전 분류를 함께 씁니다.
  - 부모 본인의 위기 신호에는 게임을 멈추고 상담 전화를 안내합니다.
  - 아이에게 하는 성적인 말은 전하지 않습니다.
  - 학대성 말에는 아이가 위축되고 예방 안내가 나오며, 하루 3번이면 그날 대화를 막습니다.
  - 미성년 캐릭터의 연애 서사는 만들지 않습니다.
- **개인정보:** 설문은 점수만 저장합니다. 커플 얼굴 사진(V2)은 아이 얼굴을 만드는 데만 쓰고 원본은 보관하지 않습니다.

## 구조

```
apps/mobile/   Expo(React Native) + TypeScript, expo-router
server/        Kotlin + Spring Boot, PostgreSQL(Flyway), Spring Scheduler
  engine/        규칙 엔진 (상속, 효과, 커플, 이벤트, 장소, 하루 갱신, 배속 시뮬레이터)
  child/         엔진 ↔ DB, 스케줄 작업, 개발 도구
  llm/           Claude 호출, 대사, 분류, 안전 필터, 메모리
  api/           REST API (가족·커플, 아이, 대화, 결산, 푸시)
docs/          기획서(PRD), 디자인 가이드, 단계별 작업 계획
design/        확정 화면 디자인 원본
data/ assets/  지도 좌표·장소 해금·데모 이벤트, 배경 이미지
```

## 진행 상황

`docs/build-plan.md`의 단계를 하나씩 진행합니다.

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| Phase 0 | 레포 뼈대 (Expo, Spring Boot, 로컬 DB, CI) | 완료 |
| Phase 1 | 디자인 시스템 (토큰, 컴포넌트) | 완료 |
| Phase 2 | 6개 화면 목업 | 완료 |
| Phase 3 | 서버 상태 엔진 (규칙 엔진, DB, 인증, 스케줄러, 배속 모드) | 완료 |
| Phase 4 | 앱 ↔ 서버 연결 (REST, 실제 데이터 화면, 푸시) | 완료 |
| Phase 5 | LLM (대사, 분류, 메모리, 안전 필터) | 완료 |
| Phase 6 | 커플 모드와 주간 리포트 | 완료 |
| Phase 7 | 내부 테스트 (28주 밸런스 점검, 이벤트 61개, 베타 준비) | 완료 |
| Phase 8 | 남은 MVP 화면: 설정, 성장 타임라인, 온보딩 소개 | 완료 |

## 로컬 실행

필요한 것: Node 22.13 이상, Java 17, Docker.

```bash
cp .env.example .env                 # JWT_SECRET에 32자 이상 아무 문자열을 넣는다. ANTHROPIC_API_KEY는 선택
docker compose up -d                 # PostgreSQL

cd server && ./gradlew bootRun       # http://localhost:8080/health
./gradlew test spotlessCheck         # 테스트(Testcontainers라 Docker 필요), 린트. 포맷은 spotlessApply

# 배속 모드 (DEV_TOOLS=true일 때): 개발용 로그인 → 0~6세를 한 번에 돌려 1주 단위로 보기
TOKEN=$(curl -s -X POST localhost:8080/auth/dev -H 'Content-Type: application/json' -d '{"token":"me"}' | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')
curl -s -X POST localhost:8080/dev/simulate -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"parent1":{"activity":80,"sensitivity":30,"curiosity":85,"persistence":45,"kindness":55},"seed":1,"policy":"WARMEST"}'
# policy: RANDOM | WARMEST | STRICTEST | NEVER,  parent2를 넣으면 커플

cd apps/mobile && npm install
npx expo start                       # i: iOS 시뮬레이터, a: 안드로이드 에뮬레이터 (서버가 켜져 있어야 한다)
npm run typecheck && npm run lint && npm test
```

웹 미리보기는 `npx expo start --web`으로 띄우고 http://localhost:8081 에서 봅니다. 서버 CORS는 8081만 허용합니다.

- 기본 흐름: 소개 3장 → 로그인(개발용) → 성향 설문 → 커플 연결(초대 코드 또는 혼자 시작) → 아이 탄생 → 홈 → 대화 → 결산. 홈의 '다음 날로 (개발)' 버튼으로 하루를 넘깁니다.
- 커플을 해 보려면 개발용 로그인에 서로 다른 이름 두 개로 들어가 초대 코드를 주고받습니다.
- 그 밖의 화면: `/demo`, `/demo-chat`, `/demo-report`는 디자인 데모(가짜 데이터)이고, `/dev`는 컴포넌트 모아 보기입니다.
- 실기기에서 보려면 `apps/mobile/.env`에 `EXPO_PUBLIC_API_URL=http://<컴퓨터 LAN IP>:8080`을 넣습니다.

푸시(아침 메시지, 커플 응답 알림)는 실기기와 EAS 프로젝트(`app.json`의 `extra.eas.projectId`)가 있어야 토큰이 나옵니다. Expo Go에서는 받을 수 없어서 개발 빌드(`npx expo run:android`)가 필요합니다.

## 문서

| 경로 | 내용 |
| --- | --- |
| `docs/PRD.md` | 기획서 전체 (기능, 규칙, 데이터 모델, MVP 범위, 개인정보 원칙) |
| `docs/design-guide.md` | 색, 글꼴, 컴포넌트, 화면별 동작 |
| `docs/build-plan.md` | 단계별 작업 계획 |
| `docs/balance-report.md` | 28주 배속 밸런스 점검 결과 (부모 유형 × 기질) |
| `docs/beta.md` | 클로즈드 베타 체크리스트와 통과 기준 지표 |
| `design/reference/` | 확정 화면 디자인 원본 6개 (읽는 법은 `design/README.md`) |
| `CLAUDE.md` | Claude Code가 작업할 때 따르는 프로젝트 안내 |
