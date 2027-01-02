// 화면(HTML) 템플릿 — 서버에서 바로 그려서 네이버·구글·AI 검색이 내용을 그대로 읽을 수 있음
const db = require('./db');
const i18n = require('./i18n');
const { DEFAULT_TEXTS } = require('./defaults');

const CAT = {
  domestic: { name: '국산차 (승용·SUV)', short: '국산차' },
  import: { name: '수입차 (승용·SUV)', short: '수입차' },
  commercial: { name: '승합·버스·화물', short: '승합·버스·화물' },
  heavy: { name: '중장비·특장차', short: '중장비·특장차' },
};
const INQ = {
  etc: ['기타차 상담', '바이어에 따라 구하는 차량이 다를 수 있습니다', ''],
  accident: ['사고차 상담', '사고차도 폐차가격보다 많이 받을 수 있습니다', ''],
  scrap: ['더 받는 폐차 상담', '전국 거점별 폐차장 정보를 확인하고 최고가 거래처와 거래하세요', ''],
  addmodel: ['수출목록 추가 신청', '목록에 없는 차종을 추가해 드립니다', 'exporter'],
  unfair: ['부당감가 신고', '약속과 다른 부당 감가를 신고하세요', 'member'],
  partner: ['제휴 · 팝업 광고 문의', '제휴 제안, 팝업·배너 광고를 상담해 드립니다', ''],
};
// 보험 비교견적 (정보수집형)
const INS = {
  carins: ['자동차보험 비교견적', '여러 보험사 보험료를 한 번에 비교해 드립니다', '🚗'],
  driverins: ['운전자보험 비교견적', '벌금·형사합의금·변호사비용 보장, 내게 맞는 상품을 찾아 드립니다', '🛡️'],
};
// 보험 광고 고지 문구 (관리자 설정에서 수정) — 줄바꿈 유지, www 주소는 링크
function insLegal(text, cls) {
  const t = String(text || '').trim();
  if (!t) return '';
  return `<div class="ins-legal ${cls}">${t.split(/\n+/).map(l => `<p>${esc(l).replace(/\b((?:https?:\/\/)?www\.[a-z0-9.-]+\.[a-z]{2,}(?:\/[\w\-./?=&#%]*[\w/])?)/gi, u => `<a href="${u.startsWith('http') ? u : 'https://' + u}" target="_blank" rel="noopener">${u}</a>`)}</p>`).join('')}</div>`;
}
function insSection(open) {
  const partner = esc(S('insPartner') || '(주)엠금융서비스');
  return `<section class="ins" id="ins"><div class="wrap"><h2 class="sec-title">보험 비교견적</h2><p class="sec-sub">정보만 남기시면 전문 상담사가 비교 견적을 안내해 드립니다 · 무료</p>
<div class="ins-grid">${Object.entries(INS).map(([k, [n, d, ic]]) => `<div class="ins-item"><details class="ins-card ins-${k}"${open === k ? ' open' : ''}><summary><span class="ins-ic" aria-hidden="true">${ic}</span><span class="ins-tx"><b>${n}</b><small>${d}</small></span><span class="ins-go">무료 견적 받기</span></summary>
<form method="post" action="/ins" class="ins-form"><input type="hidden" name="type" value="${k}">
<div class="ins-row"><label>이름<input name="name" required maxlength="40" autocomplete="name"></label><label>연락처<input name="phone" type="tel" required inputmode="tel" maxlength="20" placeholder="010-0000-0000" autocomplete="tel"></label></div>
<div class="ins-row"><label>생년월일<input name="birth" required inputmode="numeric" maxlength="8" pattern="[0-9]{6}|[0-9]{8}" placeholder="예: 850101"></label><fieldset class="ins-sex"><legend>성별</legend><label><input type="radio" name="sex" value="남" required> 남</label><label><input type="radio" name="sex" value="여"> 여</label></fieldset></div>
${k === 'carins' ? `<div class="ins-row"><label><span>차량번호 <small>(선택)</small></span><input name="carNo" maxlength="20" placeholder="예: 12가 3456"></label><label><span>보험 만기일 <small>(선택)</small></span><input name="expire" type="month"></label></div>` : `<div class="ins-row"><label><span>직업 <small>(선택)</small></span><input name="job" maxlength="40" placeholder="예: 사무직, 운송업"></label><label><span>운전 용도 <small>(선택)</small></span><select name="use"><option value="">선택</option><option>출퇴근·자가용</option><option>영업용(화물·택시 등)</option><option>가끔 운전</option></select></label></div>`}
<label class="check"><input type="checkbox" name="agree" value="1" required> <span><b>[필수]</b> 보험 상담을 위한 개인정보 수집·이용에 동의합니다 <details class="ins-terms"><summary>내용 보기</summary>수집 항목: 이름, 연락처, 생년월일, 성별${k === 'carins' ? ', 차량번호, 보험 만기일' : ', 직업, 운전 용도'} · 목적: 보험 비교견적 상담 · 보유 기간: 상담 완료 후 1년 (동의 철회 시 즉시 파기)</details></span></label>
<label class="check"><input type="checkbox" name="agree3" value="1" required> <span><b>[필수]</b> 개인정보 제3자 제공에 동의합니다 <details class="ins-terms"><summary>내용 보기</summary>제공받는 자: ${partner} · 목적: 보험 상품 비교·상담 · 항목: 위와 같음 · 보유 기간: 상담 완료 후 1년</details></span></label>
<button class="btn btn-gold btn-block">무료 비교견적 신청</button><p class="ins-note">동의를 거부할 수 있으나, 거부 시 상담이 어렵습니다.</p>${insLegal(S('insNotice2'), 'ins-legal-f')}</form></details>${insLegal(S('insNotice1'), 'ins-legal-s')}</div>`).join('')}</div></div></section>`;
}
function insDonePage(type, user, error) {
  const [n] = INS[type] || INS.carins;
  return layout({ title: `${n} | 오토가이드`, user, noindex: true, path: '/ins', body: `<div class="wrap doc card center"><h1>${esc(n)}</h1>${error ? `<p class="alert">${esc(error)}</p><a class="btn btn-gold" href="/#ins">다시 입력하기</a>` : `<p class="alert ok">신청이 접수되었습니다.</p><p>전문 상담사가 곧 연락드려 비교 견적을 안내해 드립니다.</p><a class="btn btn-gold" href="/">홈으로</a>`}</div>` });
}
const PARTNER_KINDS = ['제휴 제안', '팝업 광고', '배너 광고', '기타'];
const TICKER = ['바이어 <b>직접 공개</b>', '매입가 <b>실시간</b> 갱신', '300만원 더 준다는 말에 <b>속지 마세요</b>', '<b>벤처인증</b>기업', '중고차딜러·폐차장·개인 <b>무료</b>', '수출업자 광고 <b>30초</b> 등록'];
// 차종 그룹별 바탕색 [바탕, 포인트]
const GROUP_COLOR = {
  '현대': ['#eef3ff', '#396eff'], '제네시스': ['#f1f2f6', '#5b6170'], '기아': ['#fff1f1', '#e5484d'],
  '쉐보레(GM대우)': ['#fff7e8', '#e59a1a'], '르노코리아(삼성)': ['#fffbe3', '#c9a400'], 'KG모빌리티(쌍용)': ['#eefaf6', '#16a37b'],
  '택시': ['#fff8db', '#d9a400'], '렌트카': ['#eaf8ef', '#1f9d55'],
  '벤츠': ['#f1f3f6', '#4b5563'], 'BMW': ['#ebf5ff', '#1c69d4'], '폭스바겐': ['#eef4ff', '#1e3a8a'], '아우디': ['#f5f0ff', '#7c3aed'],
  '승합': ['#eef7ff', '#2b7bd6'], '버스': ['#f0f7f4', '#2f9e6e'], '화물': ['#fff3ea', '#ea7a1f'], '특장차': ['#f3f4f6', '#6b7280'],
};
const PALETTE = [['#eef3ff', '#396eff'], ['#fff1f1', '#e5484d'], ['#eaf8ef', '#1f9d55'], ['#fff7e8', '#e59a1a'], ['#f5f0ff', '#7c3aed'], ['#eef7ff', '#2b7bd6']];
const POPULAR = ['porter', 'bongo3', 'avante', 'sonata', 'starex', 'grandeur', 'santafe', 'sorento', 'carnival', 'tucson', 'sportage', 'morning', 'k5'];
const POP = slug => { const i = POPULAR.indexOf(slug); return i < 0 ? 99 : i; };
const gcol = (name, i) => GROUP_COLOR[name] || PALETTE[i % PALETTE.length];
const COUNTRIES = { KR: '대한민국', KG: '키르기스스탄', RU: '러시아', KZ: '카자흐스탄', UZ: '우즈베키스탄', TJ: '타지키스탄', MN: '몽골', AE: '아랍에미리트(UAE)', JO: '요르단', LY: '리비아', SY: '시리아', IQ: '이라크', EG: '이집트', SA: '사우디아라비아', TR: '튀르키예', CL: '칠레', XX: '기타 국가' };
const MEMBER = { general: '일반회원', exporter: '수출회원', dealer: '중고차딜러', scrap: '폐차업자', partner: '영업파트너' };

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const nl = s => esc(s).replace(/\n/g, '<br>');
const T = k => i18n.text(k, db.get().texts[k] || '', DEFAULT_TEXTS[k]);
const S = k => { const d = db.get(); return (d && d.settings && d.settings[k]) || ''; };
const won = p => (p ? Number(p).toLocaleString('ko-KR') : '협의');
const fmtDate = t => { const d = new Date(t); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
const abs = p => (S('siteUrl') || 'https://autoguide.co.kr').replace(/\/$/, '') + p;
// 다음카 제휴 배너: 잠시 숨김 (다시 보이려면 true)
const SHOW_DAUMCAR = false;
const OG_IMG = '/img/og-kakao.jpg?v=2';

function logo() {
  return `<a class="logo" href="/" aria-label="오토가이드 홈"><img src="/img/logo-navy.png" alt="AUTOGUIDE 오토가이드 - USED CAR EXPORT PLATFORM" width="174" height="40"></a>`;
}

function ventureBadge(cls = '') {
  return `<a href="/#venture" class="venture-badge ${cls}" title="벤처기업 인증"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5zm-1.4 15.6-4.2-4.2 1.4-1.4 2.8 2.8 5.8-5.8 1.4 1.4z"/></svg>벤처인증기업</a>`;
}

function layout({ title, desc, path = '/', body, user, jsonld = [], noindex = false, bodyClass = '' }) {
  const t = title ? `${title}` : S('seoTitle');
  const d = desc || S('seoDescription');
  const canonical = abs(path);
  const org = {
    '@context': 'https://schema.org', '@type': 'Organization', name: S('companyName') || '오토가이드',
    alternateName: 'AUTOGUIDE', url: abs('/'), logo: abs('/img/logo-navy.png'), image: abs(OG_IMG),
    description: S('seoDescription'),
    sameAs: [S('linkBlog'), S('linkInstagram'), S('linkYoutube')].filter(u => u && !/\.com\/?$/.test(u)),
    ...(S('phone') ? { telephone: S('phone') } : {}),
    award: '벤처기업 인증 (중소벤처기업부)',
  };
  const site = { '@context': 'https://schema.org', '@type': 'WebSite', name: '오토가이드', url: abs('/'), inLanguage: 'ko-KR' };
  const ld = [org, site, ...jsonld].map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(t)}</title>
<meta name="description" content="${esc(d)}">
<meta name="keywords" content="${esc(S('seoKeywords'))}">
${noindex ? '<meta name="robots" content="noindex,nofollow">' : '<meta name="robots" content="index,follow,max-image-preview:large">'}
<link rel="canonical" href="${esc(canonical)}">
${S('naverVerify') ? `<meta name="naver-site-verification" content="${esc(S('naverVerify'))}">` : ''}
${S('googleVerify') ? `<meta name="google-site-verification" content="${esc(S('googleVerify'))}">` : ''}
<meta property="og:type" content="website"><meta property="og:site_name" content="오토가이드">
<meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}">
<meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(abs(OG_IMG))}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="오토가이드 — 바이어(수출업자) 매입가 바로 보기"><meta name="twitter:image" content="${esc(abs(OG_IMG))}">
<meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0f2150">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="오토가이드"><meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/style.css?v=${VERSION}">
<link rel="alternate" type="text/plain" title="LLM 안내" href="/llms.txt">
${ld}
</head><body class="${bodyClass}">
${header(user)}
<main id="main">${body}</main>
${footer()}
<script src="/app.js?v=${VERSION}" defer></script>
</body></html>`;
}
const VERSION = Date.now().toString(36);

function header(user) {
  const right = user
    ? `${user.type === 'exporter' ? `<a href="/my/quotes" class="qbadge" title="가격확정 요청함">요청함${user._qpending ? `<em>${user._qpending}</em>` : ''}</a>` : ''}<a href="/my" class="btn btn-sm btn-gold">${user.type === 'exporter' ? '광고 접수' : '내 정보'}</a><form method="post" action="/logout" class="inline"><button class="link-btn">로그아웃</button></form>`
    : `<a href="/login" class="link-btn">로그인</a><a href="/register?type=exporter" class="btn btn-sm btn-gold">광고등록</a>`;
  return `<header class="site-header"><div class="wrap hdr">
${logo()}${ventureBadge('hide-sm')}
<nav class="main-nav" aria-label="주 메뉴"><a href="/cars/domestic">국산차</a><a href="/cars/import">수입차</a><a href="/cars/commercial">승합·화물</a><a href="/cars/heavy">특장차</a>${i18n.cur() === 'ko' ? '<a href="/scam">수출사기 예방</a>' : ''}<a href="/#inquiry">상담·신청</a></nav>
<div class="hdr-right"><!--LANGSW-->${right}</div></div>
<div class="ticker" aria-hidden="true"><div class="ticker-in">${[0, 1].map(() => (i18n.ticker() || TICKER).map(t => `<span>${t}</span>`).join('')).join('')}</div></div></header>`;
}

function socialIcon(type) {
  const p = {
    blog: '<path fill="currentColor" d="M3 3h18v14h-7l-2 4-2-4H3zm4.3 3.5v7h2.9c1.6 0 2.6-.8 2.6-2.1 0-.9-.5-1.5-1.3-1.7.6-.3 1-.8 1-1.5 0-1.1-.9-1.7-2.4-1.7zm1.6 1.2h1.1c.6 0 .9.3.9.7s-.3.8-.9.8H8.9zm0 2.6h1.3c.7 0 1 .3 1 .8s-.3.9-1 .9H8.9zm5.2-3.8v7h1.6v-7z"/>',
    instagram: '<path fill="currentColor" d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4zM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM12 2c-2.7 0-3 0-4.1.1C4.2 2.3 2.3 4.2 2.1 7.9 2 9 2 9.3 2 12s0 3 .1 4.1c.2 3.7 2.1 5.6 5.8 5.8 1.1.1 1.4.1 4.1.1s3 0 4.1-.1c3.7-.2 5.6-2.1 5.8-5.8.1-1.1.1-1.4.1-4.1s0-3-.1-4.1c-.2-3.7-2.1-5.6-5.8-5.8C15 2 14.7 2 12 2zm0 1.8c2.7 0 3 0 4 .1 2.7.1 3.9 1.4 4 4 .1 1 .1 1.4.1 4.1s0 3-.1 4c-.1 2.7-1.4 3.9-4 4-1 .1-1.3.1-4 .1s-3 0-4-.1c-2.7-.1-3.9-1.4-4-4-.1-1-.1-1.3-.1-4s0-3 .1-4c.1-2.7 1.4-3.9 4-4 1-.1 1.3-.1 4-.1z"/>',
    youtube: '<path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12 31 31 0 0 0 1 16.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1c.4-1.6.5-4.8.5-4.8s0-3.2-.5-4.8zM9.7 15.1V8.9l5.8 3.1z"/>',
    news: '<path fill="currentColor" d="M4 4h13v15a1 1 0 0 0 1 1H5a3 3 0 0 1-3-3V6h2zm2 3v3h9V7zm0 5v2h9v-2zm0 4v2h9v-2zm13-8h3v10a2 2 0 0 1-2 2 1 1 0 0 1-1-1z"/>',
  }[type];
  return `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${p}</svg>`;
}

function footer() {
  const links = [['blog', '네이버 블로그', S('linkBlog')], ['instagram', '인스타그램', S('linkInstagram')], ['youtube', '유튜브', S('linkYoutube')], ['news', '뉴스', S('linkNews')]];
  const info = [
    S('companyName') && `상호: ${esc(S('companyName'))}`, S('ceo') && `대표: ${esc(S('ceo'))}`,
    S('bizNo') && `사업자등록번호: ${esc(S('bizNo'))}`, S('address') && `주소: ${esc(S('address'))}`,
    S('phone') && `고객센터: <a href="tel:${esc(S('phone'))}">${esc(S('phone'))}</a>`, S('email') && `이메일: ${esc(S('email'))}`,
  ].filter(Boolean).join(' <span class="sep">|</span> ');
  return `<footer class="site-footer"><div class="wrap">
<div class="social">${links.map(([k, n, u]) => `<a class="soc soc-${k}" href="${esc(u)}" target="_blank" rel="noopener">${socialIcon(k)}<span>${n}</span></a>`).join('')}</div>
<div class="foot-main">${logo()}${ventureBadge()}</div>
<p class="foot-info">${info}</p>
<p class="foot-links"><a href="/scam">수출사기 예방</a> <a href="/terms">이용약관</a> <a href="/privacy"><b>개인정보처리방침</b></a> <a href="/cars/domestic">국산 수출 중고차</a> <a href="/cars/import">수입 수출 중고차</a> <a href="/cars/commercial">승합·버스·화물 수출</a> <a href="/cars/heavy">중장비·특장차 수출</a></p>
<p class="foot-copy">© ${new Date().getFullYear()} AUTOGUIDE. 오토가이드는 광고 플랫폼이며 거래 당사자가 아닙니다. 매입가·조건은 각 수출업자가 직접 등록한 정보입니다.</p>
</div></footer>`;
}

// ── 차종 카드 요약 (최고 매입가·광고수) ──
// 차종 카드 요약: 칸마다 실제 광고가 있으면 실제, 없으면 참고 시세로 최고가 계산
function modelSummary(m) {
  const real = new Map(), ref = new Map();
  for (const a of db.activeAds()) if (a.modelId === m.id) { const k = a.genId + '|' + a.year; const t = a.sample ? ref : real; t.set(k, Math.max(t.get(k) || 0, a.price || 0)); }
  let top = 0;
  for (const [k, v] of ref) if (!real.has(k)) top = Math.max(top, v);
  for (const v of real.values()) top = Math.max(top, v);
  const count = new Set(db.activeAds().filter(a => a.modelId === m.id && !a.sample && a.userId).map(a => a.userId)).size || [...real.keys()].length;
  return { top, count: real.size ? count : 0, ref: !real.size && ref.size > 0 };
}

// 특허 번호: 한 줄에 하나씩, "특허등록번호 제10-…호"처럼 앞은 이름, 뒤는 번호
function patentRows(t) {
  return `<dl class="pat-list">${String(t).split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)\s*((?:제\s?)?\d{2}-[\d-]+호?.*)$/); return m ? `<dt>${esc(m[1])}</dt><dd>${esc(m[2])}</dd>` : `<dt></dt><dd>${esc(l)}</dd>`; }).join('')}</dl>`;
}
function catalogHead(withTitle = true) {
  return `${withTitle ? `<h2 class="sec-title">${esc(T('catalog_title'))}</h2><p class="sec-sub">${esc(T('catalog_sub'))}</p>` : ''}${T('patent_note') ? `<div class="patent" role="note"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z" fill="currentColor"/><path d="m8.5 12 2.5 2.5 4.5-5" stroke="#0b1f4d" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><div>${patentRows(T('patent_note'))}${T('patent_note2') ? `<span>${esc(T('patent_note2'))}</span>` : ''}</div></div>` : ''}
`;
}
function catalogBlock(activeCat = 'domestic', standalone = false, noHead = false) {
  const cats = Object.keys(CAT);
  const tabs = cats.map(c => `<button type="button" class="tab ${c === activeCat ? 'on' : ''}" data-tab="${c}">${CAT[c].name}</button>`).join('');
  const panes = cats.map(c => {
    const models = db.get().catalog.filter(m => m.category === c).sort((a, b) => a.order - b.order);
    const makers = [...new Set(models.map(m => m.maker))];
    return `<div class="pane ${c === activeCat ? 'on' : ''}" data-pane="${c}">${makers.map((mk, mi) => { const [bg, ac] = gcol(mk, mi); return `
<div class="maker-group" style="--gbg:${bg};--gac:${ac}"><h3 class="maker"><span class="dot"></span>${esc(mk)} <small>${models.filter(m => m.maker === mk).length}</small></h3><div class="model-grid">
${models.filter(m => m.maker === mk).map(m => { const s = modelSummary(m); return `<a class="model-card" href="/car/${esc(m.slug)}" data-name="${esc(m.name + ' ' + m.maker + ' ' + m.generations.map(g => g.name).join(' '))}">
<span class="mc-name">${esc(m.name)}</span>
<span class="mc-meta">${m.generations.length}개 세대</span>
${s.top ? `<span class="mc-price"><em>최고</em> ${won(s.top)}<small>만원</small></span>${s.count ? `<span class="mc-cnt">바이어 ${s.count}</span>` : `<span class="mc-cnt ref">참고 시세</span>`}` : `<span class="mc-wait">${esc(T('empty_cell'))}</span>`}
</a>`; }).join('')}</div></div>`; }).join('')}</div>`;
  }).join('');
  return `<section class="catalog ${standalone ? 'standalone' : ''} ${noHead ? 'nohead' : ''}" id="catalog"><div class="wrap">
${noHead ? '' : catalogHead()}
<div class="search-box"><input type="search" id="modelSearch" placeholder=" " aria-label="차종 검색"><span class="search-ph" aria-hidden="true">🔍 ${esc(T('search_ph'))}</span></div>
<div class="tabs" role="tablist">${tabs}</div>${panes}
<p class="no-result" hidden>검색 결과가 없습니다.</p></div></section>`;
}

// ── 이용방법 안내 (판매자 / 수출업자, 언어별) ──
const HOWTO = {
  ko: { title: '이용방법', sub: '판매자와 수출업자(바이어), 누구나 쉽게 이용하세요',
    s: { tag: '차를 파는 분', name: '판매자', note: '회원가입 없이 무료', steps: [['차종 찾기', '국산·수입·승합화물·특장차에서 내 차종 선택'], ['년식 누르고 매입가 확인', '수출업자별 매입가와 매입·가산·감가 조건 비교'], ['가격확정 요청', '사진(최대 10장)과 차량 정보를 보내면 그 년식에 광고한 수출업자 모두에게 동시 전달'], ['확정 매입가 비교 · 업체 선택', '내 연락처는 선택한 업체에만 공개'], ['거래 진행', '업체와 직접 통화해 일정과 대금을 정하고 거래']], warn: '완불될 때까지 절대 차를 넘겨주지 마세요', cta: '내 차 매입가 보기' },
    e: { tag: '차를 사는 분', name: '수출업자 (바이어)', note: '외국인 수출업자도 가입 가능', steps: [['수출회원 가입', '회원가입 → 수출회원 선택 → 회사·연락처 입력'], ['여러 년식 한 번에 등록', '로그인하면 접수창이 바로 열림 → 기준가와 년식당 차이만 넣으면 가격 자동 완성'], ['매입·가산·감가 조건 선택', '버튼으로 고르고 자유롭게 추가 → 해당 년식 칸에 즉시 노출'], ['가격확정 요청 받기', '광고한 년식에 요청이 오면 순위와 관계없이 요청함으로 도착'], ['확정 매입가 제시', '사진 보고 가격 제시 → 판매자가 선택하면 연락처 공개']], warn: '허위정보 · 미끼 광고는 즉시 영구 정지', cta: '수출광고 무료 등록' } },
  en: { title: 'How it works', sub: 'Easy for sellers and exporters (buyers) alike',
    s: { tag: 'Selling a car', name: 'Seller', note: 'Free, no sign-up needed', steps: [['Find your model', 'Pick your model under Domestic, Imported, Vans·Trucks or Special vehicles'], ['Tap the year, see prices', 'Compare each exporter’s buying price and purchase, bonus and deduction terms'], ['Request a firm price', 'Send up to 10 photos and car details; every exporter who advertised that year gets them at once'], ['Compare offers, choose one', 'Your contact details go only to the buyer you choose'], ['Close the deal', 'Call the buyer directly to agree on the date and payment']], warn: 'Never hand over the car until you are paid in full', cta: 'See buyer prices' },
    e: { tag: 'Buying cars', name: 'Exporter (Buyer)', note: 'Foreign exporters welcome', steps: [['Join as an exporter', 'Sign up → choose Exporter → enter company, country and contact'], ['Post many years at once', 'The ad form opens first after login; enter a base price and a per-year step and all prices fill in'], ['Set your terms', 'Tap purchase, bonus and deduction terms or add your own; they show on that year right away. Write in your language — sellers read it in Korean'], ['Receive price requests', 'Requests for the years you advertise land in your inbox, whatever your ranking'], ['Offer a firm price', 'Check the photos and make an offer; if the seller picks you, you get their contact']], warn: 'False info or bait ads = permanent ban', cta: 'Post export ads for free' } },
  ru: { title: 'Как это работает', sub: 'Просто и для продавцов, и для экспортёров (покупателей)',
    s: { tag: 'Продаёте авто', name: 'Продавец', note: 'Бесплатно, без регистрации', steps: [['Найдите модель', 'Выберите модель: корейские, импортные, минивэны·грузовики или спецтехника'], ['Выберите год и цены', 'Сравните цены покупки экспортёров и их условия: покупка, надбавки, вычеты'], ['Запросите точную цену', 'Отправьте до 10 фото и данные авто — запрос сразу получат все экспортёры этого года выпуска'], ['Сравните и выберите', 'Ваши контакты увидит только выбранный покупатель'], ['Проведите сделку', 'Свяжитесь с покупателем напрямую и согласуйте дату и оплату']], warn: 'Не передавайте авто до полной оплаты', cta: 'Цены покупателей' },
    e: { tag: 'Покупаете авто', name: 'Экспортёр (покупатель)', note: 'Иностранные экспортёры — добро пожаловать', steps: [['Регистрация экспортёра', 'Регистрация → «Экспортёр» → компания, страна, контакты'], ['Сразу несколько лет', 'После входа сразу открывается форма; укажите базовую цену и шаг за год — остальные цены заполнятся сами'], ['Укажите условия', 'Выберите условия кнопками или напишите свои. Пишите по-русски — продавцы увидят текст на корейском'], ['Получайте запросы', 'Запросы по вашим годам выпуска приходят во «Входящие» независимо от места в списке'], ['Назовите точную цену', 'Посмотрите фото и предложите цену; если продавец выберет вас, вы получите его контакты']], warn: 'Ложные данные и объявления-приманки — вечная блокировка', cta: 'Бесплатная реклама' } },
  ar: { title: 'طريقة الاستخدام', sub: 'سهل للبائعين والمصدّرين (المشترين) على حد سواء',
    s: { tag: 'تبيع سيارة', name: 'البائع', note: 'مجانًا ودون تسجيل', steps: [['ابحث عن طراز سيارتك', 'اختر الطراز: محلي، مستورد، فانات·شاحنات أو مركبات خاصة'], ['اختر السنة وشاهد الأسعار', 'قارن سعر شراء كل مصدّر وشروطه: الشراء والإضافات والخصومات'], ['اطلب سعرًا نهائيًا', 'أرسل حتى 10 صور وبيانات السيارة، فيصل الطلب إلى جميع المصدّرين المعلنين عن تلك السنة في وقت واحد'], ['قارن العروض واختر', 'تظهر بيانات اتصالك للمشتري الذي تختاره فقط'], ['أتمّ الصفقة', 'اتصل بالمشتري مباشرة واتفقا على الموعد والدفع']], warn: 'لا تسلّم السيارة قبل استلام المبلغ كاملًا', cta: 'أسعار المشترين' },
    e: { tag: 'تشتري سيارات', name: 'المصدّر (المشتري)', note: 'نرحّب بالمصدّرين الأجانب', steps: [['سجّل كمصدّر', 'تسجيل ← اختر «مصدّر» ← الشركة والدولة وبيانات الاتصال'], ['أعلن عن عدة سنوات دفعة واحدة', 'تفتح استمارة الإعلان فور الدخول؛ أدخل سعرًا أساسيًا وفرقًا لكل سنة فتكتمل الأسعار تلقائيًا'], ['حدّد شروطك', 'اختر الشروط بالأزرار أو اكتب شروطك. اكتب بالعربية ويقرؤها البائع بالكورية'], ['استقبل طلبات الأسعار', 'تصل طلبات السنوات التي أعلنت عنها إلى صندوقك أيًّا كان ترتيبك'], ['قدّم سعرًا نهائيًا', 'راجع الصور وقدّم عرضك؛ إذا اختارك البائع تحصل على بيانات اتصاله']], warn: 'المعلومات الكاذبة وإعلانات الطُّعم = حظر دائم', cta: 'أعلن كمصدّر مجانًا' } },
};
function howtoSection(user) {
  const h = HOWTO[i18n.cur()] || HOWTO.ko;
  const card = (k, c, href) => `<div class="how-card how-${k}"><div class="how-head"><small>${esc(c.tag)}</small><b>${esc(c.name)}</b><span>${esc(c.note)}</span></div><ol class="how-steps">${c.steps.map(([t, d], i) => `<li><em>${i + 1}</em><div><b>${esc(t)}</b><p>${esc(d)}</p></div></li>`).join('')}</ol><p class="how-warn">${esc(c.warn)}</p><a class="btn ${k === 's' ? 'btn-gold' : 'btn-dark'} btn-block" href="${href}">${esc(c.cta)}</a></div>`;
  return `<section class="howto" id="howto"><div class="wrap"><h2 class="sec-title">${esc(h.title)}</h2><p class="sec-sub">${esc(h.sub)}</p><div class="how-grid">${card('s', h.s, '/cars/domestic')}${card('e', h.e, user && user.type === 'exporter' ? '/my' : '/register?type=exporter')}</div></div></section>`;
}

// 유료화가 켜졌을 때만 보이는 쿠폰 잔여 건수 (꺼져 있으면 아무것도 표시 안 함)
function quotaBox(u) {
  if (!db.get().settings.billingOn) return '';
  const c = u.coupon;
  if (!c || c.until < Date.now()) return `<p class="quota off">등록 가능한 광고가 없습니다. 고객센터(${esc(db.get().settings.phone || '1551-9335')})로 문의해 주세요.</p>`;
  return `<p class="quota">등록 가능 <b>${Math.max(0, c.ads - (c.used || 0))}건</b> 남음 · ${fmtDate(c.until)}까지 노출</p>`;
}
function expNote() {
  const n = db.adDays();
  return ({ ko: `광고는 등록·갱신한 날부터 ${n}일 동안 노출됩니다. 기간이 끝나기 전에 [갱신·연장]을 누르면 다시 ${n}일 노출됩니다.`,
    en: `Ads stay live for ${n} days from posting or bumping. Press [Bump·Extend] before they end to stay live another ${n} days.`,
    ru: `Объявление показывается ${n} дн. с момента размещения или продления. Нажмите [Продлить] до окончания — и показ продлится ещё на ${n} дн.`,
    ar: `يُعرض الإعلان ${n} يومًا من تاريخ النشر أو التحديث. اضغط [تمديد] قبل انتهائه ليُعرض ${n} يومًا إضافيًا.` })[i18n.cur()] || '';
}
// 내 광고 표의 노출 기한 칸 (만료 임박이면 강조)
function expiryCell(a) {
  if (!a.expiresAt) return '<span class="muted">계속</span>';
  const left = Math.ceil((a.expiresAt - Date.now()) / db.DAY);
  if (left <= 0) return `<span class="exp-over">${fmtDate(a.expiresAt)} 만료</span>`;
  return `${fmtDate(a.expiresAt)}<br><small class="${left <= 5 ? 'exp-soon' : 'muted'}">D-${left}</small>`;
}

const VIDEOS = [['ag1', '최고가 견적의 진실'], ['ag2', '수출용 중고차 최고가 = 바이어 오더 가격'], ['ag3', '오래된 차, 폐차 말고 수출하세요'], ['ag4', '사고차, 보험 전손처리 전에 수출가격 먼저']];
// ── 중고차 수출 정보 ──
const INFO = require('./info');
function infoDate(d) { const [y, m, dd] = d.split('-'); return `${y}.${m}.${dd}`; }
function infoCard(a) { return `<a class="info-card" href="/info/${esc(a.slug)}"><span class="info-tag">${esc(a.tag)}</span><b>${esc(a.title)}</b><p>${esc(a.summary)}</p><small>${infoDate(a.date)}</small></a>`; }
function infoSection() {
  const all = INFO.all(), list = all.slice(0, 2);
  if (!list.length) return '';
  return `<section class="info" id="info"><div class="wrap"><div class="info-head"><div><h2 class="sec-title">중고차 수출 정보</h2><p class="sec-sub">팔기 전에 알면 돈이 되는 수출 소식 · 매일 업데이트</p></div><a class="more" href="/info">전체 보기</a></div>
<div class="info-grid info-grid-2">${list.map(infoCard).join('')}</div>${all.length > 2 ? `<a class="btn btn-line btn-block info-all" href="/info">수출 정보 전체 보기 (${all.length}건)</a>` : ''}</div></section>`;
}
function infoListPage(user, tag) {
  const all = INFO.all(), tags = [...new Set(all.map(a => a.tag))];
  const list = tag ? all.filter(a => a.tag === tag) : all;
  const body = `<section class="info info-page"><div class="wrap"><h1 class="sec-title">중고차 수출 정보</h1><p class="sec-sub">수출 시장 흐름, 잘 팔리는 차, 서류와 절차까지 — 매일 2건씩 올라옵니다.</p>
<nav class="info-tags"><a href="/info"${tag ? '' : ' class="on"'}>전체</a>${tags.map(t => `<a href="/info?tag=${encodeURIComponent(t)}"${t === tag ? ' class="on"' : ''}>${esc(t)}</a>`).join('')}</nav>
${list.length ? `<div class="info-grid">${list.map(infoCard).join('')}</div>` : '<p class="muted">아직 글이 없습니다.</p>'}</div></section>`;
  return layout({ title: '중고차 수출 정보 | 오토가이드', desc: '중고차 수출 시장 동향, 수출이 잘 되는 차종, 수출 말소 절차와 서류 등 내 차를 더 비싸게 파는 정보를 매일 전합니다.', path: '/info', body, user });
}
function infoPage(a, user) {
  const others = INFO.all().filter(x => x.slug !== a.slug).slice(0, 3);
  const ld = { '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.summary, datePublished: a.date, dateModified: a.date, inLanguage: 'ko', author: { '@type': 'Organization', name: '오토가이드' }, publisher: { '@type': 'Organization', name: '오토가이드', logo: { '@type': 'ImageObject', url: abs('/img/logo-navy.png') } }, mainEntityOfPage: abs(`/info/${a.slug}`) };
  const body = `<article class="wrap doc card info-art"><p class="info-crumb"><a href="/info">중고차 수출 정보</a> · <span class="info-tag">${esc(a.tag)}</span></p><h1>${esc(a.title)}</h1><p class="info-meta">${infoDate(a.date)} · 오토가이드 편집팀</p>
<div class="info-body">${INFO.render(a.body)}</div>
<div class="info-cta"><b>내 차는 수출로 얼마 받을까?</b><p>차종과 연식만 고르면 폐차 보상금과 수출 매입가를 바로 비교해 드립니다.</p><a class="btn btn-gold" href="/#calc">폐차 vs 수출 계산하기</a></div>
${others.length ? `<h2 class="info-more-t">다른 수출 정보</h2><div class="info-grid">${others.map(infoCard).join('')}</div>` : ''}</article>`;
  return layout({ title: `${a.title} | 오토가이드`, desc: a.summary, path: `/info/${a.slug}`, body, user, jsonld: [ld] });
}
function calcSection() {
  return `<section class="calc" id="calc"><div class="wrap"><div class="calc-box">
<div class="calc-head"><h2>폐차 vs 수출,<br>내 차는 얼마 더 받을까?</h2><p>차종과 연식만 고르면 <b>예상 폐차 보상금</b>과 <b>수출 최고 매입가</b>를 나란히 비교해 드립니다.</p>${T('calc_patent') ? `<p class="calc-pat">${esc(T('calc_patent'))}</p>` : ''}</div>
<form class="calc-form" data-calc onsubmit="return false"><label>차종<input list="calc-models" name="model" placeholder="예: 쏘나타, 포터, 스타렉스" autocomplete="off" required><datalist id="calc-models"></datalist></label>
<label>세대<select name="gen" disabled><option value="">차종을 먼저 고르세요</option></select></label>
<label>연식<select name="year" disabled><option value="">세대를 먼저 고르세요</option></select></label>
<button class="btn btn-gold" type="submit">비교하기</button></form>
<div class="calc-out" aria-live="polite" hidden></div>
<p class="calc-note">폐차가격과 수출가격을 AI가 실시간 비교합니다. 차량 상태와 시장 상황에 따라 가격 변동이 있을 수 있으니 정확한 가격은 상담 후 거래하시기 바랍니다.</p>
</div></div></section>`;
}
// 홈 화면의 단독 카드 (폐차 상담, 제휴·광고 문의)
const WIDE = ['scrap', 'partner'];
function wideCard(k, sub, tags, inner) {
  const [n, d] = INQ[k];
  const card = `<a class="wide-card wide-${k}" href="/inquiry?type=${k}"><span class="wide-tx">${k === 'scrap' ? '<span class="wide-kick">수출 안되는 차</span>' : ''}<b>${n}</b><span>${esc(sub || d).replace(/\[\[(.+?)\]\]/g, '<strong class="wide-hl">$1</strong>')}</span><span class="wide-tags">${tags.map(t => `<em>${esc(t)}</em>`).join('')}</span></span><i>${k === 'scrap' ? '폐차 견적 받기' : '문의하기'}</i></a>`;
  return inner ? card : `<section class="wide-sec" id="${k}"><div class="wrap">${card}</div></section>`;
}
// 폐차 상담 입력 항목
const SCRAP = {
  fuel: ['가솔린', 'LPG', '디젤', '하이브리드', '전기'],
  drive: ['운행 가능', '운행 불가 (견인 필요)'],
  wd: ['2륜', '4륜'],
  alloy: ['있음', '없음', '모름'],
  owner: ['본인', '가족', '법인·사업자', '기타'],
  lien: ['없음', '있음', '모름'],
  cond: ['사고', '침수', '화재', '엔진·미션 등 부품 없음'],
  when: ['바로', '1주 이내', '1개월 이내', '상담 후 결정'],
};
const SIDO_ROMAN = { 서울: 'Seoul', 부산: 'Busan', 대구: 'Daegu', 인천: 'Incheon', 대전: 'Daejeon', 울산: 'Ulsan', 세종: 'Sejong', 광주: 'Gwangju', 전남: 'Jeonnam', 경기: 'Gyeonggi', 강원: 'Gangwon', 충북: 'Chungbuk', 충남: 'Chungnam', 전북: 'Jeonbuk', 경북: 'Gyeongbuk', 경남: 'Gyeongnam', 제주: 'Jeju' };
function scrapRegions() { const R = require('./regions'); return Object.fromEntries(R.SIDO.map(x => [x.short, x.sgg])); }
function scrapForm(v, values) {
  const yNow = new Date().getFullYear();
  const radio = (name, list, req) => list.map((o, i) => `<label class="kind-opt"><input type="radio" name="${name}" value="${esc(o)}"${values[name] === o ? ' checked' : ''}${req && i === 0 ? ' required' : ''}><span>${esc(o)}</span></label>`).join('');
  const cond = [].concat(values.cond || []);
  const R = scrapRegions();
  return `<div class="two"><label>차량명<input name="car" required value="${v('car')}" placeholder="예: 쏘나타, 포터2"></label><label>연식<select name="year" required><option value="">선택</option>${Array.from({ length: yNow - 1989 }, (_, i) => yNow - i).map(y => `<option${String(values.year) === String(y) ? ' selected' : ''}>${y}</option>`).join('')}<option value="1990년 이전"${values.year === '1990년 이전' ? ' selected' : ''}>1990년 이전</option></select></label></div>
<fieldset class="kind-pick"><legend>연료</legend>${radio('fuel', SCRAP.fuel, true)}</fieldset>
<p class="scrap-note">(참고) 차량명, 연식, 연료로 촉매 가격을 반영합니다</p>
<div class="scrap-opt"><fieldset class="kind-pick"><legend>구동 방식</legend>${radio('wd', SCRAP.wd)}</fieldset>
<label class="seat-in"><span class="seat-lb">승차 정원</span><span class="seat-row"><input name="seats" value="${v('seats')}" inputmode="numeric" maxlength="2" placeholder=" " aria-label="승차 정원"><em>인승</em></span></label></div>
<fieldset class="kind-pick"><legend>운행 가능 여부</legend>${radio('drive', SCRAP.drive, true)}</fieldset>
<fieldset class="kind-pick"><legend>알루미늄휠</legend>${radio('alloy', SCRAP.alloy, true)}</fieldset>
<div class="two"><label>지역 (시·도)<select name="sido" id="scrapSido" required><option value="">선택</option>${Object.keys(R).map(k => `<option value="${esc(k)}"${values.sido === k ? ' selected' : ''}>${esc(i18n.cur() === 'ko' ? k : (SIDO_ROMAN[k] || k))}</option>`).join('')}</select></label><label>시·군·구<select name="sgg" id="scrapSgg" required data-v="${v('sgg')}"><option value="">시·도를 먼저 고르세요</option></select></label></div>
<details class="pmap"><summary>🗺️ 지역별 폐차산업 제휴업체 보기</summary><figure><img src="/img/scrap-partners-map.jpg" alt="전국 폐차산업 제휴업체 거점 지도" width="1200" height="1915" loading="lazy"><figcaption>번호는 제휴 폐차장 위치입니다. 견적은 가까운 제휴 폐차장에서 받아 드립니다.</figcaption></figure></details>
<script type="application/json" id="scrapRegions">${JSON.stringify(R).replace(/</g, '\\u003c')}</script>
<details class="scrap-more"${values.carNo || values.km || values.owner || values.lien || cond.length || values.when ? ' open' : ''}><summary>더 알려주시면 정확한 견적을 받을 수 있어요 <small>(선택)</small></summary>
<div class="two"><label>차량번호<input name="carNo" value="${v('carNo')}" placeholder="예: 12가 3456"></label><label>주행거리 (km)<input name="km" value="${v('km')}" inputmode="numeric" placeholder="예: 230000"></label></div>
<fieldset class="kind-pick"><legend>명의</legend>${radio('owner', SCRAP.owner)}</fieldset>
<fieldset class="kind-pick"><legend>압류·저당</legend>${radio('lien', SCRAP.lien)}</fieldset>
<fieldset class="kind-pick"><legend>차량 상태 <small>(해당 항목 모두)</small></legend>${SCRAP.cond.map(o => `<label class="kind-opt"><input type="checkbox" name="cond" value="${esc(o)}"${cond.includes(o) ? ' checked' : ''}><span>${esc(o)}</span></label>`).join('')}</fieldset>
<fieldset class="kind-pick"><legend>희망 처리 시기</legend>${radio('when', SCRAP.when)}</fieldset></details>
<div class="scrap-photo"><b>사진 첨부 <small class="muted">(선택, 최대 5장 · 차량 전체·계기판·휠)</small></b><label class="photo-drop"><input type="file" id="scrapPhotos" accept="image/*" multiple><span>📷 사진 선택</span></label><div class="thumbs" id="scrapThumbs"></div><div id="scrapPhotoData"></div></div>
<label>기타 내용 <small class="muted">(선택)</small><textarea name="content" rows="3" placeholder="차량 위치(지하주차장 등), 연락 가능한 시간 등">${v('content')}</textarea></label>
<p class="scrap-docs">폐차(말소)할 때 필요한 서류: 차주 신분증 사본 · 자동차등록증(분실해도 가능) · 법인은 사업자등록증 사본과 법인인감증명서 · 대리 처리 시 위임장과 차주 인감증명서</p>`;
}
function videoSection() {
  return `<section class="videos" id="videos"><div class="wrap"><h2 class="sec-title">영상으로 보는 오토가이드</h2><p class="sec-sub">10초면 이해되는 바이어 매입가 이야기</p>
<div class="vid-slider" data-slider><button type="button" class="vs-btn vs-prev" aria-label="이전 영상">‹</button><div class="vid-track">${VIDEOS.map(([f, t], i) => `<figure class="vid" aria-label="${i + 1} / ${VIDEOS.length}"><video controls playsinline preload="none" poster="/video/${f}.jpg"><source src="/video/${f}.mp4" type="video/mp4"></video><figcaption><span class="vid-no">${i + 1}/${VIDEOS.length}</span>${esc(t)}</figcaption></figure>`).join('')}</div><button type="button" class="vs-btn vs-next" aria-label="다음 영상">›</button>
<div class="vs-dots">${VIDEOS.map((_, i) => `<button type="button" aria-label="${i + 1}번 영상"${i ? '' : ' class="on"'}></button>`).join('')}</div><p class="vs-hint">← 좌우로 넘겨 보세요 →</p></div></div></section>`;
}
function home(user) {
  const faqs = [1, 2, 3, 4].map(i => [T(`faq${i}_q`), T(`faq${i}_a`)]).filter(f => f[0]);
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  const body = `
<div class="premium"><section class="hero"><div class="wrap hero-grid hero-solo"><div class="hero-l">
${ventureBadge('hero-venture')}
<p class="hero-kicker">${esc(T('hero_kicker'))}</p>
<h1 class="hero-title">${esc(T('hero_title'))}<br><span class="hero-slash">${esc(T('hero_slash'))}</span></h1>
</div></div></section>

<div class="wrap cat-head">${catalogHead(false)}</div></div>

<section class="promo-sec top-sec"><div class="wrap"><div class="promo">
<p class="promo-t"><b>찐 최고가</b>는 바이어 매입가</p><p class="promo-s">오더 받은 수출업자가<br> 직접 올린 실제 매입가</p>
<a href="#catalog" class="btn btn-gold btn-block promo-go btn-big" aria-controls="catalog" aria-expanded="false">수출가능 차량 스펙&amp;가격 보기</a></div></div></section>

${videoSection()}

<section class="promo-sec ad-sec"><div class="wrap"><div class="promo">
<p class="promo-t">바이어&amp;수출업자 광고 등록</p><p class="promo-s">수출보낼 차량 스펙&amp;가격 오픈</p>
<a href="${user && user.type === 'exporter' ? '/my' : '/register?type=exporter'}" class="btn btn-dark btn-block btn-big">${esc(T('hero_cta2'))}</a>
</div></div></section>

<div class="cat-fold" id="catFold">${catalogBlock('domestic', false, true)}</div>
<noscript><style>.cat-fold{display:block!important}</style></noscript>

${wideCard('scrap', '차량명·연식·연료·지역과 사진만 남기면 [[가까운 폐차장 중 AI 최고가 견적]]을 받아 드립니다', ['운행 불가·견인 가능', '알루미늄휠·촉매 반영', '사진 첨부'])}

${calcSection()}


<section class="inq" id="inquiry"><div class="wrap"><h2 class="sec-title">상담 · 신청</h2><div class="inq-grid">${Object.entries(INQ).filter(([k]) => !WIDE.includes(k)).map(([k, [n, d, who]]) => `<a class="inq-card inq-${k}" href="/inquiry?type=${k}"><b>${n}</b><span>${d}</span>${who ? `<em>${who === 'exporter' ? '수출회원 전용' : '회원 전용'}</em>` : ''}<i>바로가기</i></a>`).join('')}</div>
${SHOW_DAUMCAR ? `<a class="pbanner" href="https://daumcar.net" target="_blank" rel="noopener"><span class="pb-tag">제휴 사이트</span><span class="pb-tx"><span class="pb-q">광고에서 본 그 차,<br>더 싸게 사는 방법</span><b class="pb-brand">다음엔 다음카</b></span><span class="pb-car" aria-hidden="true">🚘</span><span class="pb-go">daumcar.net 바로가기</span></a>` : ''}
${S('showCar114') ? `<a class="c114" href="https://car114.co.kr" target="_blank" rel="noopener"><span class="c114-top"><span class="c114-logo">CAR114</span><span class="c114-tag">제휴 사이트</span></span><span class="c114-q">차를 몰라도 걱정은 이제 그만,<br>클릭만으로 고장 부위 셀프진단</span><b class="c114-brand">반값 차수리 <em>CAR114</em></b><span class="c114-tiles"><span class="c114-tile"><i class="t1">🩺</i>셀프진단<small>1분 무료</small></span><span class="c114-tile"><i class="t2">🔧</i>반값차수리<small>견적 요청</small></span><span class="c114-tile"><i class="t3">🚗</i>싸게 구입<small>신차,중고차</small></span></span><span class="c114-go">car114.co.kr 바로가기</span></a>` : ''}</div></section>

${insSection()}

${scamTeaser()}

${howtoSection(user)}

${i18n.cur() === 'ko' ? infoSection() : ''}

${recruitSection()}
${ventureSection()}

<section class="faq"><div class="wrap"><h2 class="sec-title">자주 묻는 질문</h2>${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>`;
  return layout({ path: '/', body, user, jsonld: [faqLd], bodyClass: 'home' });
}

function scams() { return db.get().scams || require('./scams').DEFAULT_SCAMS; }
function scamTeaser() {
  const list = scams().slice(0, 4);
  return `<section class="scam-sec"><div class="wrap"><div class="scam-head"><div><h2 class="sec-title">이런 수법, 꼭 알고 파세요</h2><p class="sec-sub">뉴스와 실제 피해 사례로 정리한 중고차 수출 사기 유형입니다.</p></div><a class="btn btn-outline" href="/scam">사례 전체 보기</a></div>
<div class="scam-grid">${list.map((c, i) => `<a class="scam-card" href="/scam#${esc(c.id)}"><em>${esc(c.tag)}</em><b>${esc(c.title)}</b><span>${esc(c.tip.split('. ')[0])}.</span></a>`).join('')}</div></div></section>`;
}
function scamPage(user) {
  const { CHECKLIST, IF_HAPPENED } = require('./scams');
  const list = scams();
  const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: list.map(c => ({ '@type': 'Question', name: c.title, acceptedAnswer: { '@type': 'Answer', text: `${c.how} 예방법: ${c.tip}` } })) };
  const body = `<div class="page-head"><div class="wrap"><nav class="crumbs"><a href="/">홈</a> › 수출사기 예방</nav><h1>중고차 수출사기 예방</h1><p>뉴스 기사와 실제 피해 사례를 유형별로 정리했습니다. 차를 넘기기 전에 꼭 확인하세요.</p></div></div>
<div class="wrap scam-page">
<section class="card checklist"><h2>✅ 차 넘기기 전 체크리스트</h2><ol>${CHECKLIST.map(c => `<li>${esc(c)}</li>`).join('')}</ol></section>
${list.map((c, i) => `<article class="scam-case" id="${esc(c.id)}"><div class="sc-top"><em>${esc(c.tag)}</em></div><h2>${esc(c.title)}</h2>
<div class="sc-body"><div class="sc-how"><h3>이렇게 당합니다</h3><p>${nl(c.how)}</p></div><div class="sc-tip"><h3>이렇게 막으세요</h3><p>${nl(c.tip)}</p></div></div>
<p class="sc-src">출처: ${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener nofollow">${esc(c.source)}</a>` : esc(c.source)}${c.video ? ` · <a href="${esc(c.video)}" target="_blank" rel="noopener">▶ 관련 영상</a>` : ''}</p></article>`).join('')}
<section class="card help-box"><h2>🚨 피해를 당했다면</h2><ol>${IF_HAPPENED.map(c => `<li>${esc(c)}</li>`).join('')}</ol><a class="btn btn-gold" href="/inquiry?type=unfair">부당감가 신고하기</a></section>
<p class="disclaimer">※ 공개된 기사와 게시글을 요약한 참고 자료이며 법률 자문이 아닙니다. 구체적인 피해는 경찰·변호사와 상담하세요.</p>
</div>`;
  return layout({ title: '중고차 수출사기 예방 — 사례별 수법과 대처법 | 오토가이드', desc: '고가 견적 후 현장 감가, 계약금만 주고 잔금 거부, 말소 안 한 대포차, 신분증 요구 등 중고차 수출사기 수법과 예방법, 피해 대처법을 사례별로 정리했습니다.', path: '/scam', body, user, jsonld: [faq] });
}

// 영업 파트너 모집 카드 (한국어 화면)
function recruitSection() {
  return `<section class="recruit" id="recruit"><div class="wrap"><a class="recruit-card" href="/partner"><span class="rc-tx"><b>💼 영업 파트너 모집</b><span>우리 동네 중고차를 오토가이드에 연결하고, 내 링크로 들어온 거래만큼 수수료를 받으세요.</span>
<span class="rc-pts"><em>나만의 링크·QR 제공</em><em>실적 자동 집계·매월 정산</em></span></span><i>파트너 신청 안내 보기</i></a>
${wideCard('partner', '', ['제휴 제안', '팝업 광고', '배너 광고'], true)}</div></section>`;
}
function ventureSection() {
  const cert = S('ventureCert') || '/img/venture-cert.jpg';
  return `<section class="venture" id="venture"><div class="wrap venture-in v-one">
<div class="v-text"><span class="v-seal" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40"><path fill="currentColor" d="M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5zm-1.4 15.6-4.2-4.2 1.4-1.4 2.8 2.8 5.8-5.8 1.4 1.4z"/></svg></span>
<h2>${esc(T('venture_title'))}</h2><p>${esc(T('venture_body'))}</p><div class="v-row"><div class="v-cert">${cert ? `<a href="${esc(cert)}" target="_blank" rel="noopener"><img src="${esc(cert)}" alt="오토가이드 벤처기업확인서" loading="lazy"></a>` : `<div class="v-cert-ph"><b>벤처기업확인서</b><small>중소벤처기업부</small></div>`}</div>${S('ventureNo') || S('ventureUntil') ? `<p class="v-no">${S('ventureNo') ? `<span>발급번호 ${esc(S('ventureNo'))}</span><span>벤처투자유형</span>` : ''}${S('ventureUntil') ? `<span>유효기간 ${esc(S('ventureUntil'))}</span>` : ''}</p>` : ''}</div></div>
</div></section>`;
}

function carsPage(cat, user) {
  const c = CAT[cat];
  const body = `<div class="page-head"><div class="wrap"><nav class="crumbs"><a href="/">홈</a> › ${esc(c.name)}</nav><h1>${esc(c.name)} 수출 중고차 바이어 매입가</h1><p>오더 받은 수출업자가 직접 공개한 차종·년식별 매입가격입니다.</p></div></div>${catalogBlock(cat, true)}`;
  return layout({ title: `${c.name} 수출 중고차 매입가 시세 | 오토가이드`, desc: `${c.name} 수출 중고차 차종·세대·년식별 바이어 실제 매입가격과 매입·가산·감가 조건. 오더 받은 수출업자가 직접 공개합니다.`, path: `/cars/${cat}`, body, user });
}

function modelPage(m, user) {
  const ads = db.activeAds().filter(a => a.modelId === m.id);
  const gens = m.generations.map(g => {
    const cells = g.years.map(y => {
      const list = ads.filter(a => a.genId === g.id && a.year === y);
      const top = list.reduce((mx, a) => Math.max(mx, a.price || 0), 0);
      return `<a class="ycell ${list.length ? 'has' : ''}" href="/car/${m.slug}/${g.id}/${y}"><span class="y">${y}</span>${list.length ? `<span class="p">${won(top)}</span><span class="n">${list[0].sample ? '참고 시세' : `바이어 ${list.length}`}</span>` : `<span class="e">${esc(T('empty_cell'))}</span>`}</a>`;
    }).join('');
    return `<section class="gen"><h2>${esc(g.name)} <small>${g.years[0] || ''}~${g.years[g.years.length - 1] || ''}</small></h2><div class="ygrid">${cells || '<p class="muted">등록된 년식이 없습니다.</p>'}</div></section>`;
  }).join('');
  const top = ads.reduce((mx, a) => Math.max(mx, a.price || 0), 0);
  const body = `<div class="page-head"><div class="wrap"><nav class="crumbs"><a href="/">홈</a> › <a href="/cars/${m.category}">${esc(CAT[m.category].name)}</a> › ${esc(m.name)}</nav>
<h1>${esc(m.name)} 수출 매입가 <span class="maker-tag">${esc(m.maker)}</span></h1>
<p>세대와 년식을 선택하세요. <b class="gold">색칠된 칸의 숫자</b>가 바이어 최고 매입가(만원)입니다. 가격을 누르면 매입조건·가산·감가 조건과 연락처가 나옵니다.</p>
${ads.length ? `<p class="head-stat">현재 바이어 광고 <b>${ads.length}</b>건 · 최고 <b class="gold">${won(top)}만원</b></p>` : ''}</div></div>
<div class="wrap model-body">${gens}
<div class="cta-strip"><p>이 차종을 매집하는 수출업자라면? 매입가를 올리면 딜러·폐차장·개인이 직접 연락합니다.</p><a class="btn btn-gold" href="${user && user.type === 'exporter' ? `/my?model=${m.slug}` : '/register?type=exporter'}">${esc(m.name)} 매입 광고 올리기</a></div></div>`;
  const crumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: abs('/') }, { '@type': 'ListItem', position: 2, name: CAT[m.category].name, item: abs(`/cars/${m.category}`) }, { '@type': 'ListItem', position: 3, name: m.name, item: abs(`/car/${m.slug}`) }] };
  return layout({ title: `${m.name} 수출 중고차 매입가 · 년식별 시세 | 오토가이드`, desc: `${m.maker} ${m.name}(${m.generations.map(g => g.name).join(', ')}) 수출 중고차 년식별 바이어 매입가격. 오더 받은 수출업자가 직접 공개한 매입·가산·감가 조건 확인.`, path: `/car/${m.slug}`, body, user, jsonld: [crumb] });
}

function yearPage(m, g, year, user, qbox = '') {
  const ads = db.adsFor(m.id, g.id, year);
  const idx = g.years.indexOf(year);
  const prev = g.years[idx - 1], next = g.years[idx + 1];
  const lang = i18n.cur();
  const F = (a, k) => (a.src && a.src.lang === lang && a.src[k] != null ? a.src[k] : a[k]);
  const cards = ads.map((a, i) => `<article class="ad-card ${i === 0 ? 'best' : ''}">
<div class="ad-top"><span class="rank">${a.sample ? '📊 참고' : i === 0 ? '👑 최고가' : `${i + 1}위`}</span><span class="ad-co">${esc(a.company)}${a.sample ? ' <em class="sample ref">참고 시세</em>' : ''}</span>${a.sample ? '' : `<span class="ad-date">갱신 ${fmtDate(a.updatedAt)}</span>`}</div>
<div class="ad-price">${won(a.price)}<small>${a.price ? '만원' : ''}</small></div>
<div class="ad-conds">
<div class="cond c-buy"><h3>매입 조건</h3><p>${nl(F(a, 'buyCond')) || '-'}</p></div>
<div class="cond c-add"><h3>가산 조건 <span>+</span></h3><p>${nl(F(a, 'addCond')) || '-'}</p></div>
<div class="cond c-ded"><h3>감가 조건 <span>−</span></h3><p>${nl(F(a, 'deductCond')) || '-'}</p></div>
</div>
${a.memo || a.region ? `<p class="ad-memo">${a.region ? `<span>매집지역: ${esc(F(a, 'region'))}</span>` : ''}${a.memo ? `<span>${nl(F(a, 'memo'))}</span>` : ''}</p>` : ''}
${a.src && a.src.lang !== lang ? `<details class="orig"><summary>🌐 ${i18n.LANGS[a.src.lang] ? i18n.LANGS[a.src.lang].name : a.src.lang} → ${i18n.LANGS[lang].name} 자동번역 · 원문 보기</summary><div class="orig-body">${['buyCond', 'addCond', 'deductCond', 'memo'].filter(k => a.src[k]).map(k => `<p>${nl(a.src[k])}</p>`).join('')}</div></details>` : ''}
${a.sample ? `<p class="ad-refnote">참고용 시세입니다. 실제 수출업자 매입가는 아래 <b>가격확정 요청</b>으로 받아보세요.</p>` : `<div class="ad-contact"><span>${esc(a.manager || '')}</span><a class="btn btn-call" href="tel:${esc((a.contact || '').replace(/[^0-9+]/g, ''))}" data-ad="${esc(a.id)}">📞 ${esc(a.contact)}</a></div>`}
</article>`).join('');
  const offer = ads.length ? { '@context': 'https://schema.org', '@type': 'Product', name: `${g.name} ${year}년식 (수출 중고차 매입)`, brand: m.maker, offers: { '@type': 'AggregateOffer', priceCurrency: 'KRW', lowPrice: Math.min(...ads.map(a => (a.price || 0) * 10000)), highPrice: Math.max(...ads.map(a => (a.price || 0) * 10000)), offerCount: ads.length } } : null;
  const body = `<div class="page-head"><div class="wrap"><nav class="crumbs"><a href="/">홈</a> › <a href="/cars/${m.category}">${esc(CAT[m.category].name)}</a> › <a href="/car/${m.slug}">${esc(m.name)}</a> › ${esc(g.name)} ${year}</nav>
<h1>${esc(g.name)} <span class="gold">${year}년식</span> 수출 매입가</h1>
<p>${ads.length ? (ads.every(a => a.sample) ? `가상업체 ${ads.length}곳의 참고 시세입니다. 높은 가격 순으로 정렬됩니다.` : `바이어 ${ads.length}곳이 매입가를 공개했습니다. 높은 가격 순으로 정렬됩니다.`) : '아직 이 년식에 매입 광고를 올린 바이어가 없습니다.'}</p></div></div>
<div class="wrap year-body">
<div class="year-nav">${prev ? `<a href="/car/${m.slug}/${g.id}/${prev}">‹ ${prev}년</a>` : '<span></span>'}<a href="/car/${m.slug}">${esc(m.name)} 전체 년식</a>${next ? `<a href="/car/${m.slug}/${g.id}/${next}">${next}년 ›</a>` : '<span></span>'}</div>
${cards ? `${ads.length > 1 ? `<p class="ad-swipe">업체 ${ads.length}곳 · 옆으로 넘겨 비교하세요 <span aria-hidden="true">→</span></p>` : ''}<div class="ad-row${ads.length > 1 ? ' multi' : ''}" tabindex="0" aria-label="업체별 매입가">${cards}</div>` : `<div class="empty-box"><p class="big">${esc(T('empty_cell'))}</p><p>이 차를 매집하는 수출업자라면 지금 첫 번째로 매입가를 올리세요.<br>첫 광고는 상단에 단독 노출됩니다.</p><a class="btn btn-gold" href="${user && user.type === 'exporter' ? `/my?model=${m.slug}&gen=${g.id}&year=${year}` : '/register?type=exporter'}">${year}년식 ${esc(m.name)} 매입 광고 올리기</a></div>`}
<p class="disclaimer">※ 표시된 가격과 조건은 각 수출업자가 직접 등록한 정보입니다. 실제 매입가는 차량 상태 확인 후 확정되며, 오토가이드는 거래 당사자가 아닙니다.</p>
${qbox}
</div>`;
  return layout({ title: `${g.name} ${year}년식 수출 매입가${ads.length ? ` 최고 ${won(ads[0].price)}만원` : ''} | 오토가이드`, desc: `${m.maker} ${g.name} ${year}년식 수출 중고차 바이어 매입가격과 매입조건·가산·감가 조건, 수출업자 연락처. ${ads.length ? `현재 ${ads.length}개 바이어 공개.` : ''}`, path: `/car/${m.slug}/${g.id}/${year}`, body, user, jsonld: offer ? [offer] : [], noindex: !ads.length });
}

// ── 회원 ──
function authPage(mode, { error = '', values = {}, type = '' } = {}, user) {
  const v = k => esc(values[k] || '');
  const err = error ? `<p class="alert">${esc(error)}</p>` : '';
  let body;
  if (mode === 'login') {
    body = `<div class="auth wrap"><h1>로그인</h1>${err}<form method="post" action="/login" class="form card">
<label>아이디<input name="loginId" required autocomplete="username" value="${v('loginId')}"></label>
<label>비밀번호<input name="password" type="password" required autocomplete="current-password"></label>
<button class="btn btn-gold btn-block btn-lg">로그인</button></form>
<p class="auth-find"><a href="/find?mode=id">아이디 찾기</a><span aria-hidden="true">|</span><a href="/find?mode=pw">비밀번호 찾기</a></p>
<p class="auth-alt">아직 회원이 아니신가요? <a href="/register">회원가입</a> · <a href="/register?type=exporter"><b>수출업자 광고등록 가입</b></a></p></div>`;
  } else {
    const t = values.type || type || 'general';
    body = `<div class="auth wrap"><h1>회원가입</h1>${err}<form method="post" action="/register" class="form card" id="regForm">
<fieldset class="types"><legend>회원 구분</legend>${Object.entries(MEMBER).filter(([k]) => k !== 'partner' || t === 'partner').map(([k, n]) => `<label class="type-opt ${k === 'exporter' ? 'type-exp' : ''}"><input type="radio" name="type" value="${k}" ${t === k ? 'checked' : ''}><span>${n}${k === 'exporter' ? '<small>매입 광고 등록</small>' : k === 'dealer' ? '<small>매입가 조회</small>' : k === 'scrap' ? '<small>매입가 조회</small>' : k === 'partner' ? '<small>지역 영업</small>' : '<small>내 차 시세 확인</small>'}</span></label>`).join('')}</fieldset>
<label>아이디 <small>(영문·숫자 4자 이상)</small><input name="loginId" required pattern="[A-Za-z0-9_.@-]{4,40}" autocomplete="username" value="${v('loginId')}"></label>
<label>비밀번호 <small>(6자 이상)</small><input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
<label>이름(담당자)<input name="name" required value="${v('name')}"></label>
<label>국가<select name="country">${Object.entries(COUNTRIES).map(([c, n]) => `<option value="${c}" ${(values.country || ({ ko: 'KR', ru: 'KG', ar: 'AE' }[i18n.cur()] || '')) === c ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
<label>연락처<input name="phone" type="tel" required placeholder="${i18n.cur() === 'ko' ? '010-0000-0000' : '+996 / +7 / +971 ...'}" value="${v('phone')}"></label>
${t === 'partner' ? `<div class="pt-fields">${require('./partners').regionJson()}<p class="muted">희망하는 등급과 영업 구역을 고르세요. 승인할 때 담당자가 조정할 수 있습니다.</p>${require('./partners').terrFields(esc, { tier: values.tier, sido: values.sido, areas: Array.isArray(values.areas) ? values.areas : String(values.areas || '').split('\n').filter(Boolean) })}</div>` : ''}
<div class="biz-fields"><label>상호(업체명) <small class="req-exp">수출회원 필수</small><input name="company" value="${v('company')}"></label>
<label>사업자등록번호 <small>(선택)</small><input name="bizNo" value="${v('bizNo')}" placeholder="000-00-00000"></label></div>
<label class="check"><input type="checkbox" name="agree" value="1" required> <span><a href="/terms" target="_blank">이용약관</a> 및 <a href="/privacy" target="_blank">개인정보처리방침</a>에 동의합니다</span></label>
<button class="btn btn-gold btn-block btn-lg">가입하기</button></form>
<p class="auth-alt">이미 회원이신가요? <a href="/login">로그인</a></p></div>`;
  }
  return layout({ title: (mode === 'login' ? '로그인' : '회원가입') + ' | 오토가이드', path: '/' + mode, body, user, noindex: true });
}

// ── 수출회원 광고 접수창 (로그인 직후 첫 화면) ──
// ── 아이디·비밀번호 찾기 / 비밀번호 변경 ──
function acctBar(user) {
  return `<div class="acct-bar">${user.mustChange ? '<b class="acct-warn">임시 비밀번호로 로그인했습니다. 새 비밀번호로 바꿔 주세요.</b>' : `<span>${esc(user.loginId)}</span>`}<a class="btn btn-xs ${user.mustChange ? 'btn-gold' : 'btn-ghost'}" href="/my/password">비밀번호 변경</a></div>`;
}
function maskId(id) {
  const s = String(id);
  if (s.length <= 3) return s[0] + '**';
  return s.slice(0, 2) + '*'.repeat(Math.max(2, s.length - 3)) + s.slice(-1);
}
function findPage({ mode = 'id', msg = '', error = '', found = null, values = {} } = {}, user) {
  const v = k => esc(values[k] || '');
  const tab = (m, n) => `<a class="find-tab ${mode === m ? 'on' : ''}" href="/find?mode=${m}">${n}</a>`;
  const form = mode === 'pw'
    ? `<form method="post" action="/find" class="form card"><input type="hidden" name="mode" value="pw"><p class="muted">아이디와 가입할 때 입력한 이름·연락처를 넣어 주세요. 정보가 맞으면 담당자가 확인 후 등록된 연락처로 임시 비밀번호를 알려 드립니다.</p>
<label>아이디<input name="loginId" required autocomplete="username" value="${v('loginId')}"></label>
<label>이름<input name="name" required value="${v('name')}"></label>
<label>연락처<input name="phone" type="tel" required value="${v('phone')}" placeholder="가입할 때 입력한 번호"></label>
<button class="btn btn-gold btn-block btn-lg">임시 비밀번호 요청</button></form>`
    : `<form method="post" action="/find" class="form card"><input type="hidden" name="mode" value="id"><p class="muted">가입할 때 입력한 이름과 연락처를 넣어 주세요.</p>
<label>이름<input name="name" required value="${v('name')}"></label>
<label>연락처<input name="phone" type="tel" required value="${v('phone')}" placeholder="가입할 때 입력한 번호"></label>
<button class="btn btn-gold btn-block btn-lg">아이디 찾기</button></form>`;
  const res = found ? `<div class="card find-res"><p>입력하신 정보로 가입된 아이디입니다.</p><ul>${found.map(u => `<li><b>${esc(maskId(u.loginId))}</b><small>${esc(MEMBER[u.type] || '')} · ${fmtDate(u.createdAt)} 가입</small></li>`).join('')}</ul><p class="muted">개인정보 보호를 위해 아이디 일부를 *로 가렸습니다.</p><a class="btn btn-gold btn-block" href="/login">로그인</a><a class="btn btn-ghost btn-block" href="/find?mode=pw">비밀번호 찾기</a></div>` : '';
  const body = `<div class="auth wrap"><h1>${mode === 'pw' ? '비밀번호 찾기' : '아이디 찾기'}</h1><div class="find-tabs">${tab('id', '아이디 찾기')}${tab('pw', '비밀번호 찾기')}</div>
${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}${error ? `<p class="alert">${esc(error)}</p>` : ''}${res || (msg ? '' : form)}
<p class="auth-alt">고객센터 <a href="tel:${esc(db.get().settings.phone || '1551-9335')}"><b>${esc(db.get().settings.phone || '1551-9335')}</b></a> · <a href="/login">로그인</a></p></div>`;
  return layout({ title: '아이디·비밀번호 찾기 | 오토가이드', path: '/find', body, user, noindex: true });
}
function pwPage(user, { error = '' } = {}) {
  const body = `<div class="auth wrap"><h1>비밀번호 변경</h1>${user.mustChange ? '<p class="alert">임시 비밀번호로 로그인했습니다. 안전을 위해 새 비밀번호로 바꿔 주세요.</p>' : ''}${error ? `<p class="alert">${esc(error)}</p>` : ''}
<form method="post" action="/my/password" class="form card">
<label>${user.mustChange ? '임시 비밀번호' : '현재 비밀번호'}<input name="current" type="password" required autocomplete="current-password"></label>
<label>새 비밀번호 <small>(6자 이상)</small><input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
<label>새 비밀번호 확인<input name="password2" type="password" required minlength="6" autocomplete="new-password"></label>
<button class="btn btn-gold btn-block btn-lg">변경하기</button></form><p class="auth-alt"><a href="/my">마이페이지로</a></p></div>`;
  return layout({ title: '비밀번호 변경 | 오토가이드', path: '/my/password', body, user, noindex: true });
}
function myPage(user, { msg = '', error = '', edit = null, prefill = {} } = {}) {
  if (user.type === 'partner') return require('./partners').dashboard(module.exports, user, msg);
  if (user.type !== 'exporter') {
    const qs = (db.get().quotes || []).filter(q => q.userId === user.id).sort((a, b) => b.createdAt - a.createdAt);
    const ST = ['요청 접수', '수출업자 전달', '확정 매입가 제시', '업체 선택', '거래 완료'];
    const stepOf = q => (q.status === 'done' ? 5 : q.selected ? 4 : q.offers.length ? 3 : 2);
    const body = `<div class="wrap my">${acctBar(user)}<div class="welcome card"><h1>${esc(user.name)}님, 환영합니다 <span class="tag">${MEMBER[user.type]}</span></h1><p>${esc(T('member_welcome'))}</p></div>
${qs.length ? `<section class="card"><h2>내 가격확정 요청</h2><div class="qlist">${qs.map(q => `<a class="qitem" href="/quote/${q.token}">${q.photos[0] ? `<img src="${q.photos[0]}" alt="">` : '<span class="noimg"></span>'}<div><b>${esc(q.genName)} ${q.year}년식</b><small>${fmtDate(q.createdAt)} · 제시 ${q.offers.length}/${q.targets.length}곳</small></div><span class="st ${stepOf(q) >= 4 ? 'on' : 'wait'}">${q.status === 'cancel' ? '취소됨' : ST[stepOf(q) - 1]}</span></a>`).join('')}</div></section>` : ''}</div>${catalogBlock('domestic', true)}`;
    return layout({ title: '내 정보 | 오토가이드', path: '/my', body, user, noindex: true });
  }
  if (user.status === 'pending') {
    return layout({ title: '승인 대기 | 오토가이드', path: '/my', user, noindex: true, body: `<div class="wrap my"><div class="card welcome"><h1>가입 승인 대기 중</h1><p>관리자 승인 후 광고 접수가 가능합니다. 빠르게 확인해 드리겠습니다.</p></div></div>` });
  }
  const mine = db.get().ads.filter(a => a.userId === user.id).sort((a, b) => b.updatedAt - a.updatedAt);
  const lastAd = mine[0];
  const catalog = db.get().catalog.map(m => ({ s: m.slug, n: m.name, mk: m.maker, c: m.category, g: m.generations.map(g => ({ id: g.id, n: g.name, y: g.years })) }));
  const e = edit;
  const val = (k, d = '') => esc(e ? (e.src && e.src.lang === i18n.cur() && e.src[k] != null ? e.src[k] : e[k]) : (prefill[k] != null ? prefill[k] : d));
  const chips = {
    buyCond: ['무사고', '자동변속기', '수동변속기', '디젤', '가솔린', 'LPG', '4WD', '시동·주행 가능', '주행 20만km 이하', '주행 무관', '1인 소유', '압류·저당 없는 차량', '사고차 가능', '부품차 가능'],
    addCond: ['+20 썬루프', '+10 스마트키', '+10 네비게이션', '+20 가죽시트', '+10 알루미늄휠', '+30 저주행(10만km 이하)', '+10 1인 소유', '+20 4WD'],
    deductCond: ['-20 판금 1판당', '-30 교환 1판당', '-50 엔진 누유', '-50 미션 이상', '-10 타이어 마모', '-20 에어백 터짐', '침수차 매입불가', '전손차 매입불가', '-30 하부 부식'],
  };
  const chipRow = k => `<div class="chips" data-target="${k}">${chips[k].map(c => `<button type="button" class="chip">${esc(c)}</button>`).join('')}</div>`;
  const body = `<div class="wrap my">
${acctBar(user)}${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}${error ? `<p class="alert">${esc(error)}</p>` : ''}
<section class="adform card" id="adform">
<h1>${e ? '광고 수정' : esc(T('form_title'))}</h1><p class="sub form-steps">${esc(T('form_sub')).replace(/([①-⑨])([^→←.]*?)(?=\s*[→←.])/g, (m, c, w) => `<span class="fs-i"><span class="num">${c.charCodeAt(0) - 0x245F}</span>${w}</span>`)}</p><p class="ad-warn"><b>(주의)</b> ${esc(T('ad_warn'))}</p>
<form method="post" action="${e ? `/my/ads/${esc(e.id)}` : '/my/ads'}" id="adForm" autocomplete="off"><input type="hidden" name="lang" value="${i18n.cur()}">
<script type="application/json" id="catalogData">${JSON.stringify(catalog).replace(/</g, '\\u003c')}</script>
<input type="hidden" name="modelId" id="f_model" value="${val('modelId', prefill.model || '')}">
<input type="hidden" name="genId" id="f_gen" value="${val('genId', prefill.gen || '')}">
<input type="hidden" name="preYears" id="f_preyears" value="${e ? e.year : esc(prefill.year || '')}">

<div class="step"><div class="step-h"><span class="num">1</span>차종</div>
<div class="model-pick"><input type="search" id="modelInput" placeholder="차종명 검색 (예: 팰리세이드)" aria-label="차종 검색" autocomplete="off"></div>
<div class="all-models" id="quickModels"></div>
<p class="picked" id="pickedModel"></p></div>

<div class="step" id="stepGen" hidden><div class="step-h"><span class="num">2</span>세대</div><div class="gen-btns" id="genBtns"></div></div>

<div class="step" id="stepYear" hidden><div class="step-h"><span class="num">3</span>년식 <small>${e ? '(수정 시 1개 년식)' : '여러 개 선택 가능'}</small></div>
${e ? '' : '<div class="year-tools"><button type="button" class="link-btn" id="yearAll">전체 선택</button><button type="button" class="link-btn" id="yearNone">선택 해제</button></div>'}
<div class="year-btns" id="yearBtns" data-single="${e ? 1 : 0}"></div></div>

<div class="step" id="stepPrice" hidden><div class="step-h"><span class="num">4</span>매입 가격 <small>(단위: 만원, 0 = 협의)</small></div>
${e ? '' : '<div class="bulk"><input type="number" id="bulkPrice" min="0" step="1" inputmode="numeric" placeholder="모든 년식에 같은 가격 일괄 입력"><button type="button" class="btn btn-sm" id="bulkApply">일괄 적용</button><button type="button" class="btn btn-sm btn-ghost" id="bulkStep" title="첫 년식 가격에서 년식마다 자동 증감">년식별 자동 ±</button></div>'}
<div class="price-grid" id="priceGrid" data-edit="${e ? esc(e.price) : ''}"></div></div>

<div class="step"><div class="step-h"><span class="num">5</span>조건 <small class="step-hint">칩을 누르면 자동 입력 · 자유 입력 가능</small>${lastAd && !e ? ` <button type="button" class="link-btn" id="loadLast" data-last='${esc(JSON.stringify({ buyCond: lastAd.buyCond, addCond: lastAd.addCond, deductCond: lastAd.deductCond, memo: lastAd.memo, region: lastAd.region, country: lastAd.country }))}'>↺ 지난 광고 조건 불러오기</button>` : ''}</div>
<label class="lbl">매입 조건</label>${chipRow('buyCond')}<textarea name="buyCond" id="buyCond" rows="3" placeholder="예) 자동변속기 / 주행 25만km 이하 / 시동 가능">${val('buyCond')}</textarea>
<label class="lbl lbl-add">가산 조건 (+) <small class="lbl-hint">칩을 누르면 아래에 추가되고, 금액은 칸에서 바로 고칠 수 있습니다</small></label>${chipRow('addCond')}<div class="cond-rows add" id="rows_addCond"></div><textarea name="addCond" id="addCond" rows="2" placeholder="직접 입력 (예: +15 블랙박스)">${val('addCond')}</textarea>
<label class="lbl lbl-ded">감가 조건 (−) <small class="lbl-hint">칩을 누르면 아래에 추가되고, 금액은 칸에서 바로 고칠 수 있습니다</small></label>${chipRow('deductCond')}<div class="cond-rows ded" id="rows_deductCond"></div><textarea name="deductCond" id="deductCond" rows="2" placeholder="직접 입력 (예: -20 판금 1판당, 침수차 불가)">${val('deductCond')}</textarea>
<label class="lbl">매집 지역<input name="region" value="${val('region', '전국')}" placeholder="전국 / 경기·인천"></label>
<label class="lbl">기타 메모 <small>(선택)</small><textarea name="memo" rows="2" placeholder="탁송 지원, 당일 입금 등">${val('memo')}</textarea></label>
</div>

<div class="step"><div class="step-h"><span class="num">6</span>광고에 표시될 연락처</div>
<div class="two"><label class="lbl">상호<input name="company" required value="${esc(e ? e.company : user.company || user.name)}"></label><label class="lbl">연락처<input name="contact" required type="tel" value="${esc(e ? e.contact : user.phone)}"></label></div>
<label class="lbl">담당자<input name="manager" value="${esc(e ? e.manager : user.name)}"></label></div>

<div class="submit-bar"><span id="summary">차종과 년식을 선택하세요</span><button class="btn btn-gold btn-lg" id="submitBtn" disabled>${e ? '수정 완료' : '광고 등록하기'}</button></div>
</form></section>

<section class="myads card"><h2>내 광고 <small>${mine.length}건</small></h2>${quotaBox(user)}
${mine.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>차량</th><th>매입가</th><th>상태</th><th>전화클릭</th><th>노출 기한</th><th></th></tr></thead><tbody>${mine.map(a => { const m = db.model(a.modelId); const g = db.genOf(m, a.genId); return `<tr><td>${m && g ? `<a href="/car/${m.slug}/${g.id}/${a.year}">${esc(g.name)} ${a.year}</a>` : '(삭제된 차종)'}</td><td><b>${won(a.price)}</b></td><td>${a.status !== 'active' ? '<span class="st off">숨김</span>' : db.isExpired(a) ? '<span class="st off">기간 만료</span>' : '<span class="st on">노출중</span>'}</td><td>${a.views || 0}</td><td>${expiryCell(a)}</td><td class="acts"><form method="post" action="/my/ads/${a.id}/bump" class="inline"><button class="btn btn-xs" title="오늘 날짜로 갱신하고 노출 기간 연장">갱신·연장</button></form><a class="btn btn-xs btn-ghost" href="/my?edit=${a.id}#adform">수정</a><form method="post" action="/my/ads/${a.id}/toggle" class="inline"><button class="btn btn-xs btn-ghost">${a.status === 'active' ? '숨김' : '노출'}</button></form><form method="post" action="/my/ads/${a.id}/delete" class="inline" data-confirm="이 광고를 삭제할까요?"><button class="btn btn-xs btn-danger">삭제</button></form></td></tr>`; }).join('')}</tbody></table></div>
<form method="post" action="/my/ads/bump-all" class="inline"><button class="btn btn-sm">내 광고 전체 갱신 · 노출 기간 연장</button></form><p class="muted small">${expNote()}</p>` : '<p class="muted">아직 등록한 광고가 없습니다. 위 접수창에서 첫 광고를 올려보세요!</p>'}
</section>
<section class="card profile"><h2>내 정보</h2><p>${esc(user.name)} · ${esc(user.company || '')} · ${esc(user.phone)} <span class="tag">${MEMBER[user.type]}</span></p></section>
</div>`;
  return layout({ title: '광고 접수 | 오토가이드', path: '/my', body, user, noindex: true, bodyClass: 'page-my' });
}

function inquiryPage(type, user, { msg = '', error = '', values = {} } = {}) {
  const [name, desc, who] = INQ[type] || INQ.etc;
  const v = k => esc(values[k] != null ? values[k] : (k === 'name' && user ? user.name : k === 'phone' && user ? user.phone : ''));
  const blocked = who === 'exporter' ? (!user || user.type !== 'exporter') : who === 'member' ? !user : false;
  const body = `<div class="auth wrap"><h1>${esc(name)}</h1><p class="muted">${esc(desc)}</p>${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}${error ? `<p class="alert">${esc(error)}</p>` : ''}
${blocked ? `<div class="card center"><p>${who === 'exporter' ? '수출회원만 신청할 수 있습니다.' : '로그인 후 이용할 수 있습니다.'}</p><a class="btn btn-gold" href="/login?next=/inquiry?type=${type}">로그인</a> <a class="btn btn-ghost" href="/register${who === 'exporter' ? '?type=exporter' : ''}">회원가입</a></div>` : `<form method="post" action="/inquiry" class="form card${type === 'scrap' ? ' scrap-form' : ''}"><input type="hidden" name="type" value="${esc(type)}">
<label>이름<input name="name" required value="${v('name')}"></label><label>연락처<input name="phone" type="tel" required value="${v('phone')}"></label>
${type === 'scrap' ? scrapForm(v, values) : type === 'partner' ? `<label>회사명 · 브랜드<input name="car" required value="${v('car')}" placeholder="예: ○○캐피탈, ○○오토"></label>
<fieldset class="kind-pick"><legend>문의 종류</legend>${PARTNER_KINDS.map((k, i) => `<label class="kind-opt"><input type="radio" name="kind" value="${esc(k)}"${(values.kind ? values.kind === k : i === 0) ? ' checked' : ''}><span>${esc(k)}</span></label>`).join('')}</fieldset>
<label>이메일 <small class="muted">(선택)</small><input name="email" type="email" value="${v('email')}" placeholder="회신받을 이메일"></label>` : `<label>${type === 'addmodel' ? '추가할 차종 · 세대 · 년식' : '차종 · 년식'}<input name="car" required value="${v('car')}" placeholder="${type === 'addmodel' ? '예: 캐스퍼 2021~2024' : '예: 쏘렌토 2015년식'}"></label>`}
${type === 'scrap' ? '' : `<label>내용<textarea name="content" rows="5" required placeholder="${type === 'unfair' ? '어느 업체가, 처음 약속한 가격과 실제 감가 내용을 적어주세요' : type === 'partner' ? '제휴 내용, 원하는 광고 위치·기간, 예산 등을 자유롭게 적어주세요' : '차량 상태, 주행거리, 지역 등'}">${v('content')}</textarea></label>`}
<label class="check"><input type="checkbox" name="agree" value="1" required> <span>상담을 위한 개인정보 수집·이용에 동의합니다${type === 'scrap' ? ' <small class="muted">(견적을 위해 제휴 폐차장(자동차해체재활용업체)에 차량 정보·지역·연락처가 전달될 수 있습니다)</small>' : ''}</span></label>
<button class="btn btn-gold btn-block btn-lg">접수하기</button></form>`}</div>`;
  return layout({ title: `${name} | 오토가이드`, desc: `${name} — ${desc}. 오토가이드 수출 중고차 플랫폼.`, path: `/inquiry?type=${type}`, body, user });
}

function textPage(title, key, user, path) {
  return layout({ title: `${title} | 오토가이드`, path, user, body: `<div class="wrap doc card"><h1>${esc(title)}</h1><div>${nl(T(key))}</div></div>` });
}

function errorPage(code, msg, user) {
  return layout({ title: `${code} | 오토가이드`, user, noindex: true, body: `<div class="wrap doc card center"><h1>${code}</h1><p>${esc(msg)}</p><a class="btn btn-gold" href="/">홈으로</a></div>` });
}

function maintenancePage(phone, err) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>오토가이드 | 수출 중고차 바이어 매입가 공개 플랫폼</title><meta property="og:type" content="website"><meta property="og:site_name" content="오토가이드"><meta property="og:title" content="오토가이드 | 수출 중고차 바이어 매입가 공개 플랫폼"><meta property="og:description" content="최고가 수출 견적? 무조건 미끼입니다! 바이어(수출업자) 매입가를 바로 확인하세요."><meta property="og:url" content="${esc(abs('/'))}"><meta property="og:image" content="${esc(abs(OG_IMG))}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/img/favicon.svg"><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif;background:linear-gradient(165deg,#0a1430,#0f2150 60%,#0b1838);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px}
.bg{position:fixed;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:44px 44px;pointer-events:none}
.modal{position:relative;background:#fffdf8;color:#14213d;border-radius:20px;max-width:440px;width:100%;padding:40px 32px 32px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.45);border-top:6px solid #d6af5c}
.modal img{height:34px;margin-bottom:22px}.ic{width:64px;height:64px;border-radius:50%;background:#fff4dc;color:#b88a2e;font-size:32px;font-weight:900;line-height:64px;margin:0 auto 18px}
h1{font-size:26px;margin:0 0 12px}p{margin:0 0 8px;color:#4a5468;line-height:1.6;font-size:16px}.en{font-size:13px;color:#8a92a6;margin-top:16px;line-height:1.7}
.staff{margin-top:22px;padding-top:18px;border-top:1px solid #ece6d8;text-align:left}.staff label{display:block;font-size:14px;font-weight:700;color:#14213d;margin-bottom:8px}
.staff-row{display:flex;gap:8px}.staff input{flex:1;min-width:0;font-size:16px;padding:11px 14px;border:1px solid #d5d9e2;border-radius:10px}.staff button{background:#d6af5c;color:#14213d;border:0;border-radius:10px;font-weight:800;font-size:15px;padding:0 18px;cursor:pointer}
.staff .err{color:#c0392b;font-size:14px;margin:8px 0 0}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.tel{display:inline-block;margin-top:20px;background:#0f2150;color:#fff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:999px}
.ov{position:fixed;inset:0;background:rgba(6,12,28,.55);backdrop-filter:blur(2px)}
.pop{position:relative;width:100%;max-width:360px;padding:34px 26px 26px}
.pop h1{font-size:28px;margin:0 0 22px}
.pop form{margin:0}.pop input{width:100%;font-size:18px;padding:14px 16px;border:1.5px solid #cfd5df;border-radius:12px;text-align:center;letter-spacing:.2em}
.pop input::placeholder{letter-spacing:0;color:#8a92a6}
.pop button{width:100%;margin-top:12px;background:#d6af5c;color:#14213d;border:0;border-radius:12px;font-weight:800;font-size:17px;padding:14px;cursor:pointer}
.pop .err{color:#c0392b;font-size:15px;margin:12px 0 0}
</style></head><body><div class="bg"></div><div class="ov"></div><div class="modal pop" role="dialog" aria-modal="true" aria-labelledby="mt"><img src="/img/logo-navy.png" alt="오토가이드">
<h1 id="mt">준비중입니다</h1>
<form method="post" action="/staff-login"><label for="spw" class="sr">비밀번호 입력</label><input id="spw" name="password" type="password" inputmode="numeric" autocomplete="current-password" placeholder="비밀번호 입력" required maxlength="100" autofocus><button>입장</button>${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}</form></div></body></html>`;
}
function manifest() {
  return {
    name: '오토가이드 — 내 차 수출 매입가 비교', short_name: '오토가이드', id: '/', lang: 'ko', dir: 'ltr',
    description: '수출업자가 직접 공개한 차종·연식별 중고차 매입가를 비교하고, 연락처를 가린 채 가격확정을 요청하세요.',
    start_url: '/?utm_source=pwa', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#ffffff', theme_color: '#0f2150', categories: ['auto', 'business', 'shopping'],
    icons: [
      { src: '/img/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/img/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/img/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: '국산차 매입가', url: '/cars/domestic?utm_source=pwa', icons: [{ src: '/img/icon-192.png', sizes: '192x192' }] },
      { name: '수입차 매입가', url: '/cars/import?utm_source=pwa', icons: [{ src: '/img/icon-192.png', sizes: '192x192' }] },
      { name: '상담 · 신청', url: '/#inquiry', icons: [{ src: '/img/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
function offlinePage() {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>연결 끊김 | 오토가이드</title><link rel="stylesheet" href="/style.css?v=${VERSION}"></head><body><main class="wrap doc card center" style="margin-top:12vh"><img src="/img/logo-navy.png" alt="오토가이드" style="height:32px"><h1>인터넷 연결이 끊겼습니다</h1><p>연결되면 최신 매입가를 다시 보여 드립니다.</p><button class="btn btn-gold" onclick="location.reload()">다시 시도</button></main></body></html>`;
}
module.exports = { SCRAP, infoListPage, infoPage, manifest, offlinePage, VERSION, INS, insDonePage, maintenancePage, acctBar, findPage, pwPage, scamPage, COUNTRIES, INQ, inquiryPage, layout, home, carsPage, modelPage, yearPage, authPage, myPage, textPage, errorPage, esc, nl, won, fmtDate, CAT, MEMBER, T, S, abs };
