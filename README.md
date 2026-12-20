# SchoolLOG

전국 어느 학교든 검색해서 급식·시간표·수행평가 일정을 모바일 캘린더로 보고 푸시 알림을 받는 PWA.

로그인해야 쓸 수 있다. 계정은 아이디·비밀번호이고 가입할 때 이메일 인증을 한다. 비밀번호는 이메일 인증으로 다시 정하거나 설정에서 바꿀 수 있다.

## 준비

1. `.env.example`을 `.env`로 복사하고 채운다.
   - `NEIS_KEY`: https://open.neis.go.kr 에서 인증키 발급
   - `GOOGLE_CLIENT_ID`: 지금은 비워 둔다 (Google 로그인은 꺼져 있고, 아이디·비밀번호로 가입한다)
   - `RESEND_API_KEY`: https://resend.com 에서 보낼 도메인(`schoollog.pma.kr`)을 등록하고 안내되는 DNS 레코드를 추가한 뒤 발급. `MAIL_FROM`은 그 도메인의 주소여야 한다. 비워 두면 개발에서는 인증번호가 서버 화면에 출력된다
   - `VAPID_*`: `npx tsx server/scripts/vapid.ts` 출력 (푸시 알림용)
2. DB 실행: `docker compose up -d`
3. `npm install`

## 개발

```powershell
npm run dev:server   # http://localhost:3000 (API, 스케줄러)
npm run dev:web      # http://localhost:5173 (/api는 3000으로 프록시)
npm test             # 서버(테스트 DB 사용) + 웹
```

## 배포 (Oracle Cloud + Cloudflare Tunnel)

서버는 밖으로만 연결하므로 80·443 포트를 열 필요가 없다. 도메인의 DNS는 Cloudflare여야 한다.

1. 서버 호스트에 cloudflared를 설치해 터널을 연결한다. 이미 다른 서비스와 함께 쓰는 터널이 있으면 그대로 쓴다.
2. 그 터널의 Public Hostname에 `schoollog.pma.kr` → `HTTP` `localhost:3000`을 추가한다. `.env`의 `PORT`를 바꾸면 여기도 같은 포트로 맞춘다.
3. 서버(Ubuntu 기준)에 Docker를 설치하고 코드를 받는다.

```bash
curl -fsSL https://get.docker.com | sudo sh
git clone https://github.com/Pma10/SchoolLOG.git
cd SchoolLOG
cp .env.example .env
chmod 600 .env
```

4. `.env`를 채운다: `NEIS_KEY`, `RESEND_API_KEY`, `MAIL_FROM`, `POSTGRES_PASSWORD`(`openssl rand -hex 24` 출력처럼 영문·숫자만), `VAPID_SUBJECT`(`mailto:내주소`).
5. 푸시 알림 키를 만들어 `.env`의 `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`에 넣는다. 한 번만 만들고 바꾸지 않는다.

```bash
sudo docker compose -f docker-compose.prod.yml build app
sudo docker compose -f docker-compose.prod.yml run --rm --no-deps app npx tsx scripts/vapid.ts
```

6. 켠다.

```bash
sudo docker compose -f docker-compose.prod.yml up -d
sudo docker compose -f docker-compose.prod.yml logs -f app
```

업데이트는 `git pull` 뒤 `sudo docker compose -f docker-compose.prod.yml up -d --build`. 백업은 아래 명령을 주기적으로 실행해 서버 밖에도 둔다.

```bash
sudo docker compose -f docker-compose.prod.yml exec -T db pg_dump -U postgres schoollog | gzip > backup-$(date +%F).sql.gz
```

서버는 1대로 돌린다(스케줄러가 서버 안에서 동작). 메모리 1GB 인스턴스는 빌드 중 모자랄 수 있으니 스왑을 먼저 잡는다.

## 외부 서비스

- 나이스 교육정보 개방 포털: 급식·시간표·학교 검색 (인증키 필요)
- Open-Meteo: 오늘 브리프의 날씨·미세먼지와 학교 위치 검색 (키 없음, 비상업 무료). 학교 주소의 시/군/구(없으면 시·도)로 위치를 찾으므로 날씨는 시·도~시 단위 기준이다.
