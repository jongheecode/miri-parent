# 미리부모 — 클로드코드 인수인계 키트

이 폴더를 새 프로젝트 폴더(레포)의 맨 위에 그대로 풀고 클로드코드를 실행하면 된다.

| 경로 | 내용 |
| --- | --- |
| `CLAUDE.md` | 클로드코드가 매번 처음에 읽는 프로젝트 안내 |
| `docs/PRD.md` | 기획서 전체 (Claude 문서에서 내보낸 것) |
| `docs/design-guide.md` | 색, 글꼴, 컴포넌트, 화면별 동작 |
| `docs/build-plan.md` | 단계별 작업 계획과 단계마다 붙여 넣을 시작 문장 |
| `design/reference/` | 확정 화면 디자인 원본 6개 |
| `assets/` | 동네 지도, 장소 실내 사진 (미드저니) |
| `data/` | 지도 좌표·장소 해금, 데모 이벤트 데이터 (JSON) |

기획서 원본은 Claude 문서에 계속 있다. 원본을 고치면 문서 메뉴에서 마크다운으로 다시 내보내 `docs/PRD.md`를 바꿔 준다.

## 로컬 실행

필요한 것: Node 22.13 이상, Java 17, Docker.

```bash
cp .env.example .env                 # JWT_SECRET에 32자 이상 아무 문자열을 넣는다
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
# 웹 미리보기: npx expo start --web → http://localhost:8081
#   로그인(개발용) → 성향 설문 20문항 → 아이 탄생 → 홈 → 대화. 홈의 '다음 날로 (개발)'로 하루를 넘긴다
#   /demo 는 디자인 데모(데모 나이·빨리 감기), /dev 는 컴포넌트 모아 보기
#   실기기는 apps/mobile/.env 에 EXPO_PUBLIC_API_URL=http://<컴퓨터 LAN IP>:8080
```

푸시(아침 메시지)는 실기기 + EAS 프로젝트(app.json `extra.eas.projectId`)가 있어야 토큰이 나온다. Expo Go에서는 받을 수 없어서 개발 빌드(`npx expo run:android`)가 필요하다.
