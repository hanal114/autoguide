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

## 기술 정보 (개발자용)
- Node.js 20+, 외부 패키지 없음. `npm start`
- 데이터: `DATA_DIR`(기본 ./data)의 db.json, 업로드는 uploads/
- 환경변수: `ADMIN_PASSWORD`(최초 관리자 비번), `SESSION_SECRET`, `DATA_DIR`
- Render 배포: render.yaml (싱가포르, 1GB 디스크)
