# 무료 배포: Oracle Cloud Always Free

이 앱은 서버가 항상 켜져 있어야 합니다. 새벽 상태 갱신, 아침 알림, 공동 사건 정리 같은 예약 작업이 서버 안에서 돌기 때문입니다. 15분 동안 요청이 없으면 잠드는 무료 서버(Render 등)에서는 아이가 자라지 않습니다.

Oracle Cloud의 Always Free 가상 서버 한 대에 API 서버, PostgreSQL, HTTPS(Caddy)를 같이 올립니다. 필요한 파일은 `deploy/`에 있습니다.

```
인터넷 ──443──▶ Caddy (인증서 자동) ──▶ server:8080 (Spring Boot) ──▶ db:5432 (PostgreSQL, 밖에 안 열림)
```

## 준비물

- Oracle Cloud 계정. 가입할 때 카드 인증이 필요합니다. 무료 한도 안에서는 청구되지 않습니다.
- 도메인. 없으면 [DuckDNS](https://www.duckdns.org) 같은 무료 서브도메인으로 충분합니다(예: `miri-beta.duckdns.org`).
- 소셜 로그인 키(`docs/social-login.md`). 운영에서는 개발용 로그인이 꺼지므로, 키가 없으면 아무도 들어올 수 없습니다.

## 1. 서버 만들기

1. Oracle Cloud 콘솔 → Compute → Instances → Create instance.
2. 이미지: Ubuntu 24.04. Shape: Ampere `VM.Standard.A1.Flex` (Arm). 2 OCPU와 12GB 메모리면 넉넉합니다.
   - Always Free 자원은 가입할 때 고른 홈 리전에서만 만들 수 있습니다. 홈 리전에 A1 자리가 없다는 오류(Out of capacity)가 나면 시간을 두고 다시 시도합니다.
   - 무료 한도는 바뀔 수 있습니다. 만들기 전에 [Always Free 자원 문서](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm)에서 지금 한도를 확인합니다.
3. SSH 키를 등록하고 만듭니다. 공인 IP를 적어 둡니다.
4. 도메인(DuckDNS 등)이 이 공인 IP를 가리키게 합니다.

## 2. 포트 열기 (두 군데)

1. **Oracle 네트워크:** 인스턴스의 VCN → Security List → Ingress Rules에 TCP 80과 443을 추가합니다(Source `0.0.0.0/0`).
2. **서버 안 방화벽:** Oracle의 Ubuntu 이미지는 iptables가 기본으로 막고 있습니다.

   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```

## 3. Docker 설치와 코드 받기

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER && newgrp docker
git clone https://github.com/jongheecode/miri-parent.git && cd miri-parent
```

## 4. 설정 채우기

```bash
cp deploy/.env.example deploy/.env
nano deploy/.env
```

| 값 | 넣을 것 |
| --- | --- |
| `DOMAIN` | 2단계에서 연결한 도메인 |
| `POSTGRES_PASSWORD`, `ADMIN_TOKEN` | `openssl rand -hex 24`로 만든 값 |
| `JWT_SECRET` | `openssl rand -base64 48`로 만든 값 |
| 카카오·구글 키 | `docs/social-login.md` |
| `ANTHROPIC_API_KEY` | 선택. 비우면 미리 만든 대사로 동작 |

`DEV_TOOLS`는 `false`로 둡니다. `true`면 주소를 아는 누구나 아무 이름으로 로그인하고 배속 모드를 쓸 수 있습니다. 소셜 로그인 키가 없어서 잠깐 혼자 확인해야 할 때만 켜고, 확인이 끝나면 다시 끕니다.

## 5. 띄우기와 확인

```bash
docker compose -f deploy/docker-compose.yml up -d --build   # 처음 빌드는 몇 분 걸린다
docker compose -f deploy/docker-compose.yml logs -f server  # 'Started MiriApplicationKt'가 보이면 준비 완료
curl https://<도메인>/health                                  # {"status":"UP"...}
```

인증서는 Caddy가 처음 요청 때 자동으로 받습니다. 실패하면 도메인이 IP를 가리키는지, 80·443이 두 군데 모두 열렸는지 확인합니다.

## 6. 앱과 로그인 연결

- 앱 `apps/mobile/.env`: `EXPO_PUBLIC_API_URL=https://<도메인>`
- 카카오 리다이렉트 URI: `https://<도메인>/auth/kakao/callback`
- 그다음 EAS로 앱을 빌드해 베타 참여자에게 나눠 줍니다.

## 운영

**업데이트**

```bash
git pull && docker compose -f deploy/docker-compose.yml up -d --build
```

DB 구조 변경(Flyway)은 서버가 켜질 때 자동으로 적용됩니다.

**백업**

매일 새벽 3시에 DB를 덤프하고 7일치만 남깁니다(`crontab -e`).

```
0 3 * * * cd ~/miri-parent && docker compose -f deploy/docker-compose.yml exec -T db pg_dump -U miri miri | gzip > ~/backup-$(date +\%F).sql.gz && find ~ -name 'backup-*.sql.gz' -mtime +7 -delete
```

같은 서버에만 있으면 서버가 사라질 때 같이 사라집니다. 가끔 내 컴퓨터로 내려받아 둡니다(`scp`).

**운영 지표:** `curl -H "X-Admin-Token: <ADMIN_TOKEN>" https://<도메인>/admin/metrics`

## 알아 둘 것

- Oracle은 오래 거의 쓰이지 않는 무료 인스턴스를 회수할 수 있다고 안내합니다. 베타 사용자가 적으면 해당될 수 있습니다. 계정을 종량제(Pay As You Go)로 올리면 무료 한도 안에서는 여전히 청구되지 않고 회수 대상에서 빠진다고 알려져 있습니다. 올리기 전에 Oracle 안내를 확인합니다.
- 서버 시간대와 상관없이 예약 작업은 한국 시간으로 돕니다(코드에 `Asia/Seoul`로 고정).
- 사용자가 늘어 한 대로 부족해지면 AWS(ECS, RDS) 같은 관리형 서비스로 옮깁니다. 같은 `server/Dockerfile`을 씁니다.
