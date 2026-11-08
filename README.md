# 오토가이드 (autoguide.co.kr) 관리 안내

코딩을 몰라도 **관리자 페이지**에서 모든 걸 관리합니다.

- 관리자 페이지: https://autoguide.co.kr/admin
- 차종·세대·년식 추가/삭제 → [차종·세대·년식] 탭
- 문장 수정 → [문구 수정] 탭
- 벤처인증서, SNS 주소, 네이버/구글 인증코드, 회사정보 → [사이트 설정·인증서] 탭
- 허위 광고 내리기 → [광고 관리] 탭
- 회원 승인·정지·구분 변경 → [회원 관리] 탭
- 데이터 백업 → [사이트 설정·인증서] 탭 맨 아래 (매일 자동 백업도 됨)

## 검색 등록 (한 번만)
1. 네이버 서치어드바이저(searchadvisor.naver.com) → 사이트 등록 → HTML 태그 방식의 content 값을 관리자 [사이트 설정]에 붙여넣기 → 사이트맵 `https://autoguide.co.kr/sitemap.xml` 제출, RSS `https://autoguide.co.kr/rss.xml` 제출
2. 구글 서치콘솔(search.google.com/search-console) → URL 접두어 → HTML 태그 → 같은 방법 → 사이트맵 제출
3. AI 검색(ChatGPT·Claude·Perplexity 등)은 `/llms.txt`와 robots.txt 허용으로 자동 대응

## Render 배포 (처음 한 번)
1. render.com 로그인 → **New → Blueprint** → GitHub 저장소 `hanal114/autoguide` 선택
2. `ADMIN_PASSWORD`(관리자 비밀번호) 입력, `GOOGLE_TRANSLATE_KEY`는 비워둬도 됨 → **Apply**
3. 배포가 끝나면 서비스 → **Settings → Custom Domains**에 나오는 값으로 도메인 회사(가비아 등) DNS 설정
   - `autoguide.co.kr` → A 레코드 `216.24.57.1`
   - `www.autoguide.co.kr` → CNAME `autoguide.onrender.com` (서비스 이름에 따라 다를 수 있음, Render 화면 값 우선)
4. 인증서(https)는 Render가 자동 발급
5. 이후에는 이 저장소 main 브랜치에 올리면 자동 배포

## 기술 정보 (개발자용)
- Node.js 20+ (Render는 22), 외부 패키지 없음. 실행 `npm start`, 점검 `npm test`
- 데이터: `DATA_DIR`(기본 ./data)의 db.json(자동 백업 backups/), 가격확정 사진 uploads/q/
- 환경변수
  - `ADMIN_PASSWORD` 관리자 비밀번호
  - `SESSION_SECRET` 로그인 쿠키 서명 (Render가 자동 생성)
  - `DATA_DIR` 데이터 폴더 (Render: /var/data 디스크)
  - `GOOGLE_TRANSLATE_KEY` 선택, 외국어 광고 자동 번역
- Render 설정: render.yaml (싱가포르, starter, 5GB 디스크, 도메인 2개)
- 디스크를 쓰므로 인스턴스는 1대로 운영 (Render 디스크 제약)

## 폴더 구조
```
server.js          라우팅·요청 처리
lib/db.js          JSON 파일 DB, 백업, 비밀번호 해시
lib/seed.js        초기 차종·세대·년식 목록
lib/defaults.js    관리자에서 고치는 문구·회사 정보 기본값
lib/views.js       화면(HTML) 템플릿
lib/quotes.js      가격확정 요청 (판매자 요청 → 수출업자 제안 → 선택)
lib/admin.js       관리자 페이지
lib/scams.js       수출사기 예방 사례
lib/i18n*.js       영어·러시아어·아랍어 화면
lib/translate.js   외국어 광고 → 한국어 번역 (Google 번역 키 있을 때)
public/            CSS·JS·이미지
tests/smoke.js     주요 페이지 점검
```
