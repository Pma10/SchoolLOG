# SchoolLOG

전국 어느 학교든 검색해서 급식·시간표·수행평가 일정을 모바일 캘린더로 보고 푸시 알림을 받는 PWA.

로그인해야 쓸 수 있다. 계정은 아이디·비밀번호이고 가입할 때 이메일 인증을 한다. 비밀번호 찾기는 아직 없다.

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

## 배포

`docker build --build-arg GOOGLE_CLIENT_ID=... -t schoollog .` 후 `DATABASE_URL`, `NEIS_KEY`, `GOOGLE_CLIENT_ID`, `RESEND_API_KEY`, `MAIL_FROM`, `VAPID_*`를 환경변수로 주고 실행한다.
푸시 알림은 HTTPS가 필요하다. 서버는 1대로 돌린다(스케줄러가 서버 안에서 동작).

## 외부 서비스

- 나이스 교육정보 개방 포털: 급식·시간표·학교 검색 (인증키 필요)
- Open-Meteo: 오늘 브리프의 날씨와 학교 위치 검색 (키 없음, 비상업 무료). 학교 주소의 시/군/구(없으면 시·도)로 위치를 찾으므로 날씨는 시·도~시 단위 기준이다.
