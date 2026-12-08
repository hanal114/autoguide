// 영업 파트너(지역 대리점) — 고유 링크로 들어온 회원·요청을 파트너 실적으로 구분하고 정산
const db = require('./db');

const DEF = { partnerCookieDays: 90 };
const set = k => { const v = Number(db.get().settings[k]); return Number.isFinite(v) && v > 0 ? v : DEF[k]; };
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
const SITE = () => (db.get().settings.siteUrl || 'https://autoguide.co.kr').replace(/\/+$/, '');

function partners() { return db.get().users.filter(u => u.type === 'partner'); }
function byCode(code) {
  const c = String(code || '').trim().toLowerCase(); if (!c) return null;
  return partners().find(u => u.status === 'active' && u.pcode && u.pcode.toLowerCase() === c) || null;
}
function newCode(u) {
  const base = (u.loginId || 'p').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8) || 'p';
  let c = base, i = 1; while (partners().some(x => x !== u && (x.pcode || '').toLowerCase() === c)) c = base + (++i);
  return c;
}
const link = u => `${SITE()}/?p=${encodeURIComponent(u.pcode || '')}`;
const qr = u => `https://api.qrserver.com/v1/create-qr-code/?size=480x480&margin=12&data=${encodeURIComponent(link(u))}`;

function stats(u, since = 0) {
  const d = db.get(); const code = (u.pcode || '').toLowerCase();
  const mine = x => code && (x.ref || '').toLowerCase() === code && (x.createdAt || 0) >= since;
  const users = d.users.filter(mine); const quotes = (d.quotes || []).filter(x => (x.partnerId ? x.partnerId === u.id : mine(x)) && (x.createdAt || 0) >= since);
  const st = (d.settlements || []).filter(s => s.partnerId === u.id);
  return {
    clicks: since ? (u.clickLog || []).filter(t => t >= since).length : u.clicks || 0,
    users: users.length, exporters: users.filter(x => x.type === 'exporter').length,
    quotes: quotes.length, done: quotes.filter(q => q.status === 'done').length,
    due: st.filter(s => s.status !== 'paid').reduce((a, s) => a + s.amount, 0), paid: st.filter(s => s.status === 'paid').reduce((a, s) => a + s.amount, 0),
    userList: users, quoteList: quotes, settlements: st,
  };
}

// 방문 기록: ?p=코드 로 들어오면 쿠키 저장(처음 데려온 파트너 우선), 방문 수 증가
function track(q, cookieVal) {
  if (!q.p) return null;
  const u = byCode(q.p); if (!u) return null;
  if (cookieVal && byCode(cookieVal)) return null; // 이미 다른(또는 같은) 파트너 쿠키가 있으면 유지
  u.clicks = (u.clicks || 0) + 1; u.clickLog = (u.clickLog || []).concat(Date.now()).slice(-3000); db.save();
  return { code: u.pcode, days: set('partnerCookieDays') };
}
// 회원·요청에 붙일 파트너 코드 (직접 입력 > 쿠키 > 가입 회원의 추천 코드)
function refOf(...cands) { for (const c of cands) { const u = byCode(c); if (u) return u.pcode; } return ''; }

const ym = t => { const x = new Date(t + 9 * 3600e3); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; };
const krw = n => Number(n || 0).toLocaleString('ko-KR') + '원';

// ── 공개 모집 페이지 ──
function landing(V, user) {
  const { layout, esc } = V;
  const body = `<div class="wrap pt-land">
<section class="pt-hero"><p class="pill">영업 파트너 모집</p><h1>우리 동네 중고차,<br><em>오토가이드 파트너</em>가 연결합니다</h1>
<p>가입비·교육비 없이 시작하는 지역 영업 파트너입니다. 내 동네에 오토가이드를 알리고, 내 링크로 들어온 거래만큼 수수료를 받습니다.</p>
<a class="btn btn-gold btn-lg" href="/register?type=partner">파트너 신청하기 →</a></section>
<div class="pt-grid">
<div class="pt-card"><b>1. 신청 · 승인</b><p>총판(시·군·구 또는 도 단위) 또는 대리점(동네 단위)으로 영업 구역을 골라 신청하면 담당자가 확인 후 승인합니다. 한 구역은 한 파트너만 맡습니다.</p></div>
<div class="pt-card"><b>2. 나만의 링크 · QR</b><p>승인되면 전용 링크와 QR코드가 나옵니다. 당근 비즈프로필·지역 광고, 전단에 그대로 쓰세요.</p></div>
<div class="pt-card"><b>3. 실적 자동 집계</b><p>내 링크·QR로 들어온 판매자의 가격확정 요청이 내 실적으로 자동 기록됩니다.</p></div>
<div class="pt-card"><b>4. 매월 정산</b><p>내 링크에서 나온 거래 실적에 따라 약정한 수수료를 매월 정산합니다.</p></div></div>
<p class="muted pt-note">※ 가입비·보증금·월회비는 없습니다. 수수료율과 정산 조건은 승인 시 파트너 약정으로 안내합니다. 허위·과장 광고(예: "최고가 보장")는 즉시 파트너 해지 사유입니다.</p></div>`;
  return layout({ title: '영업 파트너 모집 | 오토가이드', desc: '가입비 없이 시작하는 오토가이드 지역 영업 파트너. 내 동네 중고차 수출 거래를 연결하고 수수료를 받으세요.', path: '/partner', body, user });
}

// ── 파트너 마이페이지 ──
const AD_COPY = [
  ['폐차 전에 수출가 먼저 확인하세요', '키로수 많은 차, 연식 오래된 차도 해외 바이어가 삽니다. 수출업자가 직접 올린 실제 매입가를 무료로 확인하세요.'],
  ['사고차, 보험 전손처리 전에 수출가격 확인', '보험사 보상액보다 수출 매입가가 높은 경우가 많습니다. 사진만 올리면 수출업자들이 확정 매입가를 제시합니다.'],
  ['우리 동네 중고차 수출, 오토가이드', '바이어 매입가 공개 · 가격확정 요청 무료 · 완불 전 차량 인도 금지 원칙으로 안전하게.'],
];
const BANNED = ['최고가 보장', '무조건 최고가', '업계 최고가', '100% 매입', '전국 1등', '확정 수익'];

// ── 등급 · 영업 구역 (행정단위) ──
// 총판(master) / 대리점(agent). 구역 단위는 관리자 설정: 특별·광역시와 도를 따로.
const R = require('./regions');
const TIER = { master: '총판', agent: '대리점' };
const UNIT = { sido: '시·도', sigungu: '시·군·구', dong: '읍·면·동' };
const PDEF = { ptMasterRate: 20, ptAgentRate: 40, ptAgentMax: 5, ptDirect: 'master', unitMetroMaster: 'sigungu', unitMetroAgent: 'dong', unitProvMaster: 'sido', unitProvAgent: 'sigungu' };
const pset = k => { const v = db.get().settings[k]; if (v === undefined || v === null || v === '') return PDEF[k]; return typeof PDEF[k] === 'number' ? Number(v) : v; };
const unitOf = (tier, sido) => { const s = R.byName(sido); const metro = !s || s.type === 'metro'; return pset((metro ? 'unitMetro' : 'unitProv') + (tier === 'master' ? 'Master' : 'Agent')); };
// 구역 문자열: 단위가 시·도 → '' / 시·군·구 → '김포시' / 읍·면·동 → '강남구 역삼1동'
const areaKey = (sido, a) => norm(`${(R.byName(sido) || {}).name || sido} ${a || ''}`);
const keysOf = p => !p.sido ? [] : unitOf(p.tier, p.sido) === 'sido' ? [areaKey(p.sido, '')] : (p.areas || []).map(a => areaKey(p.sido, a));
const terrText = p => !p.sido ? '' : unitOf(p.tier, p.sido) === 'sido' ? (R.byName(p.sido) || {}).name || p.sido : `${(R.byName(p.sido) || {}).short || p.sido} ${(p.areas || []).join(', ')}`;
const masters = () => partners().filter(p => p.tier === 'master');
// 대리점 구역이 총판 구역 안에 있는지
function inside(master, sido, area) {
  if (!master.sido || (R.byName(master.sido) || {}).name !== (R.byName(sido) || {}).name) return false;
  const mu = unitOf('master', master.sido); if (mu === 'sido') return true;
  const sg = String(area || '').split(' ')[0];
  return (master.areas || []).some(a => a.split(' ')[0] === sg && (mu === 'sigungu' || a === area));
}
function parentFor(p) { return masters().find(m => m.status === 'active' && (p.areas || []).length && p.areas.every(a => inside(m, p.sido, a))) || null; }

// 영업 구역 검증 — 오류 문구 또는 '' 반환
function checkTerr(p, tier, sidoIn, areasIn) {
  const s = R.byName(sidoIn); if (!s) return '시·도를 선택하세요.';
  const unit = unitOf(tier, s.name);
  let areas = [...new Set((areasIn || []).map(norm).filter(Boolean))];
  if (unit === 'sido') areas = [];
  else {
    if (!areas.length) return `${TIER[tier]} 구역(${UNIT[unit]})을 입력하세요.`;
    const max = tier === 'master' ? 1 : Math.max(1, pset('ptAgentMax'));
    if (areas.length > max) return `${TIER[tier]}은 구역을 ${max}개까지 맡을 수 있습니다.`;
    for (const a of areas) {
      const parts = a.split(' ');
      if (!s.sgg.includes(parts[0])) return `${s.name}에 '${parts[0]}'이 없습니다. 시·군·구 이름을 확인하세요.`;
      if (unit === 'dong' && parts.length < 2) return `'${a}' — 읍·면·동까지 입력하세요. (예: ${parts[0]} ${s.dongs[parts[0]][0]})`;
      if (unit === 'dong' && !s.dongs[parts[0]].includes(parts.slice(1).join(' '))) return `${parts[0]}에 '${parts.slice(1).join(' ')}'이 없습니다. 행정동 이름을 확인하세요. (예: ${s.dongs[parts[0]].slice(0, 3).join(', ')})`;
      if (unit === 'sigungu' && parts.length > 1) return `'${a}' — 이 구역은 시·군·구 단위입니다.`;
    }
  }
  const keys = unit === 'sido' ? [areaKey(s.name, '')] : areas.map(a => areaKey(s.name, a));
  for (const o of partners()) {
    if (o === p || o.tier !== tier || o.status !== 'active') continue;
    const hit = keysOf(o).find(k => keys.includes(k));
    if (hit) return `이미 다른 ${TIER[tier]}(${o.name})이 맡은 구역입니다: ${hit}`;
  }
  return { sido: s.name, areas };
}

// 거래 수수료 배분: 대리점 → 대리점 몫 + 상위 총판 몫 / 총판 직접 → 총판 몫(+설정에 따라 대리점 몫) / 나머지 본사
function split(partnerId, fee) {
  const p = partnerId && db.user(partnerId); const out = [];
  const mr = pset('ptMasterRate'), ar = pset('ptAgentRate');
  if (p && p.type === 'partner' && p.status === 'active') {
    if (p.tier === 'master') out.push({ partnerId: p.id, tier: 'master', rate: mr + (pset('ptDirect') === 'master' ? ar : 0) });
    else {
      out.push({ partnerId: p.id, tier: 'agent', rate: ar });
      const m = p.parentId && db.user(p.parentId);
      if (m && m.status === 'active') out.push({ partnerId: m.id, tier: 'master', rate: mr, via: p.id });
    }
  }
  out.forEach(x => { x.amt = Math.round(fee * x.rate / 100); });
  return { shares: out, hqAmt: fee - out.reduce((a, x) => a + x.amt, 0) };
}

// ── 파트너 마이페이지 ──
function dashboard(V, user, msg) {
  const { layout, esc, fmtDate } = V;
  const tierTag = `<span class="tag">${TIER[user.tier] || '파트너'}</span>`;
  if (user.status !== 'active') {
    return layout({ title: '파트너 | 오토가이드', path: '/my', user, noindex: true, body: `<div class="wrap my">${V.acctBar(user)}<div class="card center"><h1>파트너 신청이 접수되었습니다</h1><p>담당자가 영업 구역을 확인한 뒤 승인해 드립니다. 승인되면 이 화면에 전용 링크와 QR코드가 나옵니다.</p><p class="muted">신청: ${TIER[user.tier] || ''} · ${esc(terrText(user) || user.region || '-')}</p></div></div>` });
  }
  const now = new Date(Date.now() + 9 * 3600e3); const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 9 * 3600e3;
  const s = stats(user), m = stats(user, monthStart);
  const parent = user.parentId && db.user(user.parentId);
  const kids = user.tier === 'master' ? partners().filter(p => p.parentId === user.id) : [];
  const STQ = q => q.status === 'done' ? '<span class="st on">거래완료</span>' : q.status === 'cancel' ? '<span class="st off">취소</span>' : q.selected ? '<span class="st on">업체 선택</span>' : '<span class="st wait">진행 중</span>';
  const mask = n => String(n || '').slice(0, 1) + '**';
  const body = `<div class="wrap my pt-dash">${V.acctBar(user)}${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}
<div class="welcome card"><h1>${esc(user.name)} 파트너님 ${tierTag}</h1><p>영업 구역: <b>${esc(terrText(user) || '배정 전 (담당자가 배정해 드립니다)')}</b>${parent ? ` · 상위 총판: <b>${esc(parent.name)}</b>` : ''}</p></div>
<section class="card pt-link"><div><h2>내 전용 링크</h2><p class="muted">이 링크나 QR로 들어온 방문자의 가격확정 요청·회원가입이 내 실적으로 확정됩니다 (${set('partnerCookieDays')}일 유지). 판매자가 요청 화면에 코드 <b>${esc(user.pcode)}</b>를 직접 입력해도 됩니다.</p>
<div class="copy-row"><input readonly value="${esc(link(user))}" id="ptLink" onclick="this.select()"><button type="button" class="btn btn-dark" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('ptLink').value);this.textContent='복사됨'">복사</button></div>
<p class="pt-code">파트너 코드 <b>${esc(user.pcode)}</b></p></div>
<div class="pt-qr"><img src="${qr(user)}" alt="내 전용 링크 QR코드" width="180" height="180" loading="lazy"><a href="${qr(user)}" target="_blank" rel="noopener" class="btn btn-xs btn-ghost">QR 크게 보기·저장</a></div></section>
<div class="stat-grid pt-stats">
<div class="stat"><b>${m.clicks}</b><span>이번 달 방문</span></div><div class="stat"><b>${m.quotes}</b><span>이번 달 가격확정 요청</span></div>
<div class="stat"><b>${m.done}</b><span>이번 달 거래완료</span></div><div class="stat"><b>${user.tier === 'master' ? kids.length : s.exporters}</b><span>${user.tier === 'master' ? '소속 대리점' : '내가 데려온 수출업자'}</span></div></div>
${user.tier === 'master' ? `<section class="card"><h2>소속 대리점 ${kids.length}곳</h2>${kids.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>대리점</th><th>구역</th><th>요청</th><th>거래완료</th><th>상태</th></tr></thead><tbody>${kids.map(k => { const ks = stats(k); return `<tr><td>${esc(k.name)}<br><small>${esc(k.pcode || '')}</small></td><td>${esc(terrText(k))}</td><td>${ks.quotes}</td><td><b>${ks.done}</b></td><td>${k.status === 'active' ? '<span class="st on">활동</span>' : '<span class="st wait">대기·정지</span>'}</td></tr>`; }).join('')}</tbody></table></div><p class="muted">소속 대리점의 거래가 완료되면 총판 몫이 내 정산에 함께 기록됩니다.</p>` : '<p class="muted">아직 소속 대리점이 없습니다.</p>'}</section>` : ''}
<section class="card"><h2>정산</h2><p>지급 예정 <b class="pt-due">${krw(s.due)}</b> · 지급 완료 ${krw(s.paid)}</p>
${s.settlements.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>월</th><th>구분</th><th>내용</th><th>기준액</th><th>요율</th><th>수수료</th><th>상태</th></tr></thead><tbody>${s.settlements.slice().reverse().map(x => `<tr><td>${esc(x.month)}</td><td>${esc(x.kind)}</td><td>${esc(x.memo || '')}</td><td>${krw(x.basis)}</td><td>${x.rate}%</td><td><b>${krw(x.amount)}</b></td><td>${x.status === 'paid' ? '<span class="st on">지급완료</span>' : '<span class="st wait">지급예정</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">아직 정산 내역이 없습니다.</p>'}</section>
<section class="card"><h2>내 링크로 들어온 가격확정 요청</h2>${s.quoteList.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>차량</th><th>판매자</th><th>지역</th><th>요청일</th><th>상태</th></tr></thead><tbody>${s.quoteList.slice().reverse().slice(0, 50).map(q => `<tr><td>${esc(q.genName)} ${q.year}</td><td>${esc(mask(q.name))}</td><td>${esc(q.region)}</td><td>${fmtDate(q.createdAt)}</td><td>${STQ(q)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">아직 없습니다. 당근 지역 광고에 내 링크를 넣어 보세요.</p>'}
<p class="muted">가입 회원 ${s.users}명 (수출업자 ${s.exporters}명) · 누적 방문 ${s.clicks}회</p></section>
<section class="card pt-guide"><h2>당근 광고 가이드</h2><p>당근에서는 개인 중고거래 글이 아니라 <b>비즈프로필 · 지역 광고</b>로 홍보하세요. 광고 지역은 배정받은 영업 구역으로만 설정합니다.</p>
<h3>승인된 광고 문구 (그대로 써도 됩니다)</h3><ul class="pt-copy">${AD_COPY.map(([t, b]) => `<li><b>${esc(t)}</b><p>${esc(b)}</p><small>링크: ${esc(link(user))}</small></li>`).join('')}</ul>
<h3>쓰면 안 되는 표현</h3><p class="pt-banned">${BANNED.map(b => `<span>${esc(b)}</span>`).join('')}</p><p class="muted">허위·과장 광고와 배정받지 않은 지역 광고는 파트너 해지 사유입니다.</p></section></div>`;
  return layout({ title: '파트너 대시보드 | 오토가이드', path: '/my', body, user, noindex: true });
}

// 가입·편집 폼의 영업 구역 입력 (시·도 / 시·군·구 선택 + 읍·면·동 입력, app.js 가 채움)
function terrFields(esc, v = {}, prefix = '') {
  return `<div class="terr" data-terr data-max="${pset('ptAgentMax')}" data-units='${esc(JSON.stringify({ mm: pset('unitMetroMaster'), ma: pset('unitMetroAgent'), pm: pset('unitProvMaster'), pa: pset('unitProvAgent') }))}'>
<label>등급<select name="${prefix}tier" data-tier><option value="agent" ${v.tier !== 'master' ? 'selected' : ''}>대리점</option><option value="master" ${v.tier === 'master' ? 'selected' : ''}>총판</option></select></label>
<label>시·도<select name="${prefix}sido" data-sido><option value="">선택</option>${R.SIDO.map(s => `<option ${s.name === v.sido ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
<input type="hidden" name="${prefix}areas" data-areas value="${esc((v.areas || []).join('\n'))}">
<div class="terr-areas" data-area-box></div><p class="terr-hint muted" data-hint></p></div>`;
}
const regionJson = () => `<script type="application/json" id="regionData">${R.json()}</script>`;

// ── 관리자 탭 ──
function adminTab(V, q) {
  const { esc, fmtDate } = V; const d = db.get();
  const all = partners().sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'master' ? -1 : 1) || String(a.sido || '').localeCompare(String(b.sido || '')) || b.createdAt - a.createdAt);
  const f = ['master', 'agent', 'pending'].includes(q.f) ? q.f : ''; const fs = R.byName(q.sido) ? R.byName(q.sido).name : '';
  const list = all.filter(p => (!f || (f === 'pending' ? p.status === 'pending' : p.tier === f)) && (!fs || p.sido === fs));
  const month = /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : '';
  const sts = (d.settlements || []).filter(s => !month || s.month === month).slice().sort((a, b) => b.createdAt - a.createdAt);
  const pname = id => { const p = db.user(id); return p ? `${p.name} (${p.pcode || '-'})` : '삭제된 파트너'; };
  const sums = {}; sts.forEach(s => { sums[s.partnerId] = sums[s.partnerId] || { due: 0, paid: 0 }; sums[s.partnerId][s.status === 'paid' ? 'paid' : 'due'] += s.amount; });
  const months = [...new Set((d.settlements || []).map(s => s.month))].sort().reverse();
  const hid = (k, v) => `<input type="hidden" name="${k}" value="${esc(v)}">`;
  const UEX = { sido: '시·도 전체 (예: 경기도)', sigungu: '시·군·구 (예: 강남구, 김포시)', dong: '읍·면·동 (예: 역삼1동)' };
  const usel = (k) => `<select name="${k}">${Object.entries(UEX).map(([u, n]) => `<option value="${u}" ${pset(k) === u ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const mopts = sel => `<option value="">없음</option>${masters().map(m => `<option value="${m.id}" ${sel === m.id ? 'selected' : ''}>${esc(m.name)} · ${esc(terrText(m))}</option>`).join('')}`;
  const hq = 100 - pset('ptMasterRate') - pset('ptAgentRate');
  const stTag = p => p.status === 'active' ? '<span class="st on">활동</span>' : p.status === 'pending' ? '<span class="st wait">승인대기</span>' : '<span class="st off">정지</span>';
  const tab = (k, n) => `<a href="/admin?tab=partners${k ? '&f=' + k : ''}${fs ? '&sido=' + encodeURIComponent(fs) : ''}" class="${f === k ? 'on' : ''}">${n}</a>`;
  return `${regionJson()}
<div class="card"><h2>영업 파트너 · 총판 / 대리점</h2><p class="muted">실적은 <b>파트너 전용 링크·QR(또는 판매자가 입력한 파트너 코드)</b>로만 확정합니다. 링크로 들어온 방문자는 ${set('partnerCookieDays')}일 동안 처음 데려온 파트너로 기록됩니다. 모집 페이지: <a href="/partner" target="_blank">/partner</a></p>
<form method="post" action="/admin/do" class="pt-cfg">${hid('do', 'pt_settings')}${hid('back', 'partners')}
<fieldset><legend>수수료 배분 (거래 성사 수수료 기준)</legend>
<label>총판 <input name="ptMasterRate" type="number" min="0" max="100" class="w60" value="${pset('ptMasterRate')}">%</label>
<label>대리점 <input name="ptAgentRate" type="number" min="0" max="100" class="w60" value="${pset('ptAgentRate')}">%</label>
<span>본사 <b>${hq}%</b></span>
<label>총판이 직접 영업한 거래의 대리점 몫 <select name="ptDirect"><option value="master" ${pset('ptDirect') === 'master' ? 'selected' : ''}>총판에게</option><option value="hq" ${pset('ptDirect') === 'hq' ? 'selected' : ''}>본사에게</option></select></label></fieldset>
<details class="pt-adv"><summary>영업 구역 단위 · 고급 설정 <small class="muted">(총판·대리점이 맡는 행정구역 크기 — 보통 바꿀 필요 없음)</small></summary><fieldset><legend>영업 구역 단위</legend>
<label>특별·광역시 총판 ${usel('unitMetroMaster')}</label><label>특별·광역시 대리점 ${usel('unitMetroAgent')}</label>
<label>도 지역 총판 ${usel('unitProvMaster')}</label><label>도 지역 대리점 ${usel('unitProvAgent')}</label>
<label>대리점 최대 구역 <input name="ptAgentMax" type="number" min="1" max="50" class="w60" value="${pset('ptAgentMax')}">개</label>
<label>링크 유효 기간 <input name="partnerCookieDays" type="number" min="1" class="w60" value="${set('partnerCookieDays')}">일</label></fieldset></details>
<button class="btn btn-sm btn-gold">설정 저장</button></form>
<p class="muted">예) 대리점 거래 수수료 10만원 → 대리점 ${krw(100000 * pset('ptAgentRate') / 100)} · 상위 총판 ${krw(100000 * pset('ptMasterRate') / 100)} · 본사 ${krw(100000 * hq / 100)}. 상위 총판이 없으면 총판 몫은 본사로 갑니다. 수수료 금액과 적립금은 <a href="/admin?tab=deals">[거래수수료]</a> 탭에서 정합니다.</p></div>

<section class="card" id="ptAssign"><h2>지역으로 배정하기</h2><p class="muted">① 총판/대리점 선택 → ② 파트너 → ③ 지역. 총판: 특별·광역시는 구, 도는 도 전체. 대리점: 특별·광역시는 구 고른 뒤 동, 도는 도 고른 뒤 시·군. 이미 맡은 곳은 회색으로 표시됩니다. (행정동 기준 ${R.asOf})</p>
<script type="application/json" id="ptTaken">${JSON.stringify(Object.fromEntries(all.filter(x => x.status === 'active').flatMap(x => keysOf(x).map(k => [x.tier + '|' + k, x.name]))))}</script>
<script type="application/json" id="ptList">${JSON.stringify(all.filter(x => x.status !== 'blocked').map(x => ({ id: x.id, name: x.name, tier: x.tier || 'agent', sido: x.sido || '', areas: x.areas || [], n: (x.areas || []).length })))}</script>
<form method="post" action="/admin/do" class="pt-assign" data-assign data-units='${esc(JSON.stringify({ mm: pset('unitMetroMaster'), ma: pset('unitMetroAgent'), pm: pset('unitProvMaster'), pa: pset('unitProvAgent') }))}' data-max="${pset('ptAgentMax')}">${hid('do', 'pt_assign')}${hid('back', 'partners')}
<div class="seg tier-seg" role="radiogroup" aria-label="등급"><label><input type="radio" name="atier" value="master" data-atier> 총판 <small>구 · 도 단위</small></label><label><input type="radio" name="atier" value="agent" data-atier checked> 대리점 <small>동 · 시·군 단위</small></label></div>
<label>파트너<select name="id" data-pid required></select></label>
<label>시·도<select name="sido" data-asido><option value="">선택</option>${R.SIDO.map(s => `<option>${s.name}</option>`).join('')}</select></label>
<label data-asgg-wrap>시·군·구<select name="sgg" data-asgg><option value="">시·도 먼저</option></select></label>
<div class="pt-dongs-pick" data-adongs></div><p class="muted" data-ahint></p>
<button class="btn btn-gold">배정</button></form></section>

<section class="card"><h2>전국 영업 구역 지도 <small class="muted">행정동 기준 ${R.asOf} · 시·도를 누르면 펼쳐집니다</small></h2>
<p class="pt-legend"><span class="tier master">총판</span> 배정 <span class="tier agent">대리점</span> 배정 <span class="vac">공석</span></p>
${R.SIDO.map(s => {
  const mu = unitOf('master', s.name), au = unitOf('agent', s.name);
  const ms = all.filter(p => p.tier === 'master' && p.sido === s.name && p.status === 'active'), as = all.filter(p => p.tier === 'agent' && p.sido === s.name && p.status === 'active');
  const owner = (list, key) => list.find(p => keysOf(p).includes(key));
  const sidoMaster = mu === 'sido' ? owner(ms, areaKey(s.name, '')) : null;
  const sggCell = g => {
    const m = sidoMaster || (mu === 'sigungu' ? owner(ms, areaKey(s.name, g)) : null);
    const ds = s.dongs[g];
    const agentOf = au === 'sigungu' ? owner(as, areaKey(s.name, g)) : null;
    const dongAg = au === 'dong' ? ds.map(dg => [dg, owner(as, areaKey(s.name, g + ' ' + dg))]) : [];
    const filled = dongAg.filter(x => x[1]).length;
    return `<details class="sgg"><summary><b>${esc(g)}</b> ${m ? `<span class="tier master">${esc(m.name)}</span>` : mu !== 'sido' ? '<span class="vac">총판 공석</span>' : ''} ${au === 'sigungu' ? (agentOf ? `<span class="tier agent">${esc(agentOf.name)}</span>` : '<span class="vac">대리점 공석</span>') : `<small class="muted">대리점 ${filled}/${ds.length}동</small>`}</summary>
${au === 'dong' ? `<div class="dong-grid">${dongAg.map(([dg, a]) => `<span class="${a ? 'on' : ''}">${esc(dg)}${a ? ` <em>${esc(a.name)}</em><form method="post" action="/admin/do" class="inline" data-confirm="${esc(a.name)}의 ${esc(dg)} 배정을 해제할까요?">${hid('do', 'pt_unassign')}${hid('id', a.id)}${hid('area', g + ' ' + dg)}${hid('back', 'partners&sido=' + encodeURIComponent(s.name))}<button class="x" title="배정 해제">×</button></form>` : ''}</span>`).join('')}</div>` : `<p class="muted dong-list">${ds.length}개 동: ${esc(ds.join(', '))}</p>`}</details>`;
  };
  const cnt = ms.length + as.length;
  return `<details class="terr-sido" ${fs === s.name ? 'open' : ''}><summary><b>${esc(s.name)}</b> <small class="muted">시·군·구 ${s.sgg.length} · 행정동 ${Object.values(s.dongs).reduce((a, x) => a + x.length, 0)} · 총판 ${UNIT[mu]} · 대리점 ${UNIT[au]}</small> ${sidoMaster ? `<span class="tier master">총판 ${esc(sidoMaster.name)}</span>` : ''} ${cnt ? `<span class="st on">파트너 ${cnt}</span>` : '<span class="vac">공석</span>'}</summary><div class="sgg-list">${s.sgg.map(sggCell).join('')}</div></details>`;
}).join('')}</section>

<section class="card"><h2>파트너 일괄 관리</h2>
<div class="sub-tabs">${tab('', `전체 ${all.length}`)}${tab('master', `총판 ${all.filter(p => p.tier === 'master').length}`)}${tab('agent', `대리점 ${all.filter(p => p.tier === 'agent').length}`)}${tab('pending', `승인대기 ${all.filter(p => p.status === 'pending').length}`)}</div>
<form method="get" action="/admin" class="pt-set"><input type="hidden" name="tab" value="partners">${f ? hid('f', f) : ''}<select name="sido" onchange="this.form.submit()"><option value="">시·도 전체</option>${R.SIDO.map(s => `<option ${fs === s.name ? 'selected' : ''}>${s.name}</option>`).join('')}</select></form>
${list.length ? `<form method="post" action="/admin/do" id="ptBulk">${hid('do', 'pt_bulk')}${hid('back', 'partners' + (f ? '&f=' + f : ''))}
<div class="pt-bulkbar"><label><input type="checkbox" onclick="document.querySelectorAll('#ptBulk .pt-chk').forEach(c=>c.checked=this.checked)"> 전체 선택</label>
<select name="bulk"><option value="approve">승인 (활동)</option><option value="block">정지</option><option value="pending">승인대기로</option><option value="tier_agent">대리점으로 변경</option><option value="tier_master">총판으로 변경</option><option value="parent">상위 총판 지정 →</option><option value="parent_auto">상위 총판 자동 연결 (구역 기준)</option></select>
<select name="parentId">${mopts('')}</select><button class="btn btn-sm btn-dark">선택 항목에 적용</button></div>
<div class="table-wrap"><table class="tbl"><thead><tr><th></th><th>파트너</th><th>등급</th><th>영업 구역</th><th>상위 총판</th><th>실적 (방문/요청/거래완료)</th><th>정산 예정</th><th>상태</th></tr></thead><tbody>${list.map(p => { const s = stats(p); const par = p.parentId && db.user(p.parentId); return `<tr><td><input type="checkbox" class="pt-chk" name="ids" value="${p.id}"></td><td><b>${esc(p.name)}</b> <small>${esc(p.pcode || '')}</small><br><a href="tel:${esc(p.phone)}">${esc(p.phone)}</a><br><small>${esc(p.loginId)} · ${fmtDate(p.createdAt)}</small></td>
<td><span class="tier ${p.tier}">${TIER[p.tier] || '-'}</span></td><td>${esc(terrText(p)) || '<span class="muted">미배정</span>'}${p.wish ? `<br><small class="muted">신청: ${esc(p.wish)}</small>` : ''}</td><td>${p.tier === 'agent' ? (par ? esc(par.name) : '<span class="muted">없음</span>') : '-'}</td>
<td>${s.clicks} / ${s.quotes} / <b>${s.done}</b></td><td>${krw(s.due)}</td><td>${stTag(p)}<br><a class="btn btn-xs btn-ghost" href="/admin?tab=partners&edit=${p.id}#ptEdit">편집</a></td></tr>`; }).join('')}</tbody></table></div></form>` : '<p class="muted">해당하는 파트너가 없습니다.</p>'}
</section>

${q.edit && db.user(q.edit) && db.user(q.edit).type === 'partner' ? (() => { const p = db.user(q.edit); return `<section class="card" id="ptEdit"><h2>${esc(p.name)} 편집</h2><form method="post" action="/admin/do" class="form pt-editform">${hid('do', 'pt_save')}${hid('id', p.id)}${hid('back', 'partners')}
<label>파트너 코드 <small>(영문·숫자, 링크에 쓰임)</small><input name="pcode" value="${esc(p.pcode || newCode(p))}" pattern="[A-Za-z0-9_-]{2,20}" required></label>
${terrFields(esc, p)}
<label>상위 총판 <small>(대리점만, 비우면 구역 기준 자동 연결)</small><select name="parentId">${mopts(p.parentId || '')}</select></label>
<label>상태<select name="status"><option value="active" ${p.status === 'active' ? 'selected' : ''}>활동 (승인)</option><option value="pending" ${p.status === 'pending' ? 'selected' : ''}>승인대기</option><option value="blocked" ${p.status === 'blocked' ? 'selected' : ''}>정지</option></select></label>
<button class="btn btn-gold">저장</button> <a href="/admin?tab=partners" class="btn btn-ghost">닫기</a></form></section>`; })() : ''}

<section class="card"><h2>엑셀 일괄 등록·수정</h2><p class="muted">엑셀에서 아래 순서로 열을 만들어 복사해 붙여 넣으세요 (탭 또는 쉼표 구분). 파트너 코드로 기존 파트너를 찾아 수정합니다. 구역이 여러 개면 <b>/</b> 로 구분. 첫 줄 제목은 있어도 됩니다.</p>
<pre class="pt-csvhelp">파트너코드, 등급(총판/대리점), 시도, 구역(시군구 또는 '시군구 동'), 상위총판코드, 상태(활동/대기/정지)
gangnam, 총판, 서울, 강남구, , 활동
yeoksam1, 대리점, 서울, 강남구 역삼1동/강남구 역삼2동, gangnam, 활동
gimpo, 대리점, 경기, 김포시, gyeonggi, 활동
※ 도 지역은 시·군 단위입니다 (예: 수원시, 김포시, 가평군).</pre>
<form method="post" action="/admin/do">${hid('do', 'pt_csv')}${hid('back', 'partners')}<textarea name="csv" rows="6" class="mono" placeholder="여기에 붙여 넣기"></textarea><button class="btn btn-sm btn-gold">일괄 적용</button></form></section>

<section class="card"><h2>정산 내역</h2><div class="sub-tabs"><a href="/admin?tab=partners" class="${!month ? 'on' : ''}">전체</a>${months.map(mo => `<a href="/admin?tab=partners&month=${mo}" class="${month === mo ? 'on' : ''}">${mo}</a>`).join('')}</div>
${Object.keys(sums).length ? `<p>${Object.entries(sums).map(([id, v]) => `<span class="pt-sum">${esc(pname(id))}: 지급예정 <b>${krw(v.due)}</b> · 지급완료 ${krw(v.paid)}</span>`).join('')}</p>` : ''}
<form method="post" action="/admin/do" class="pt-set">${hid('do', 'pt_manual')}${hid('back', 'partners')}<select name="partnerId" required><option value="">파트너 선택</option>${all.filter(p => p.status === 'active').map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${TIER[p.tier] || ''})</option>`).join('')}</select>
<select name="kind"><option>거래수수료</option><option>기타</option></select><input name="basis" type="number" min="0" class="w100" placeholder="기준액(원)" required><input name="rate" type="number" min="0" max="100" class="w60" value="${pset('ptAgentRate')}">%<input name="memo" placeholder="내용" class="w160"><button class="btn btn-sm btn-ghost">직접 추가</button></form>
${sts.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>월</th><th>파트너</th><th>구분</th><th>내용</th><th>기준액</th><th>요율</th><th>수수료</th><th>상태</th><th></th></tr></thead><tbody>${sts.map(s => `<tr><td>${esc(s.month)}</td><td>${esc(pname(s.partnerId))}</td><td>${esc(s.kind)}</td><td>${esc(s.memo || '')}</td><td>${krw(s.basis)}</td><td>${s.rate}%</td><td><b>${krw(s.amount)}</b></td><td>${s.status === 'paid' ? `<span class="st on">지급완료</span><br><small>${fmtDate(s.paidAt)}</small>` : '<span class="st wait">지급예정</span>'}</td>
<td class="acts"><form method="post" action="/admin/do" class="inline">${hid('do', 'pt_paid')}${hid('id', s.id)}${hid('back', 'partners' + (month ? '&month=' + month : ''))}<button class="btn btn-xs ${s.status === 'paid' ? 'btn-ghost' : 'btn-gold'}">${s.status === 'paid' ? '되돌리기' : '지급완료'}</button></form><form method="post" action="/admin/do" class="inline" data-confirm="정산 내역을 삭제할까요?">${hid('do', 'pt_sdel')}${hid('id', s.id)}${hid('back', 'partners')}<button class="btn btn-xs btn-danger">삭제</button></form></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">정산 내역이 없습니다.</p>'}</section>`;
}

// 파트너 저장 공통 (편집 폼·엑셀) — 오류 문구 또는 '' 반환
function savePartner(p, { pcode, tier, sido, areas, parentId, status }) {
  if (pcode !== undefined) {
    const code = String(pcode || '').trim();
    if (!/^[A-Za-z0-9_-]{2,20}$/.test(code)) return '코드는 영문·숫자 2~20자입니다.';
    if (partners().some(x => x !== p && (x.pcode || '').toLowerCase() === code.toLowerCase())) return `이미 쓰는 코드입니다: ${code}`;
    const old = p.pcode; const d = db.get();
    if (old && old.toLowerCase() !== code.toLowerCase()) { d.users.forEach(u => { if ((u.ref || '').toLowerCase() === old.toLowerCase()) u.ref = code; }); (d.quotes || []).forEach(x => { if ((x.ref || '').toLowerCase() === old.toLowerCase()) x.ref = code; }); }
    p.pcode = code;
  }
  const t = tier === 'master' ? 'master' : 'agent';
  if (sido) {
    const r = checkTerr(p, t, sido, areas); if (typeof r === 'string') return r;
    p.tier = t; p.sido = r.sido; p.areas = r.areas;
  } else p.tier = t;
  if (['active', 'pending', 'blocked'].includes(status)) p.status = status;
  if (!p.pcode && p.status === 'active') p.pcode = newCode(p);
  if (p.tier === 'master') delete p.parentId;
  else if (parentId) { const m = db.user(parentId); if (!m || m.tier !== 'master') return '상위 총판을 찾을 수 없습니다.'; p.parentId = m.id; }
  else { const m = parentFor(p); if (m) p.parentId = m.id; else delete p.parentId; }
  return '';
}

function act(b) {
  const d = db.get(); d.settlements = d.settlements || [];
  const num = (v, min = 0, max = 1e12) => Math.min(max, Math.max(min, Number(v) || 0));
  const ids = [].concat(b.ids || []);
  switch (b.do) {
    case 'pt_settings':
      if (b.partnerCookieDays !== undefined) d.settings.partnerCookieDays = num(b.partnerCookieDays, 1, 3650);
      if (b.ptMasterRate !== undefined) {
        const mr = num(b.ptMasterRate, 0, 100), ar = num(b.ptAgentRate, 0, 100);
        if (mr + ar > 100) return '총판 + 대리점 비율이 100%를 넘을 수 없습니다.';
        Object.assign(d.settings, { ptMasterRate: mr, ptAgentRate: ar, ptAgentMax: num(b.ptAgentMax, 1, 50), ptDirect: b.ptDirect === 'hq' ? 'hq' : 'master' });
        for (const k of ['unitMetroMaster', 'unitMetroAgent', 'unitProvMaster', 'unitProvAgent']) if (UNIT[b[k]]) d.settings[k] = b[k];
      }
      return '파트너 설정을 저장했습니다.';
    case 'pt_save': {
      const p = db.user(b.id); if (!p || p.type !== 'partner') return '파트너를 찾을 수 없습니다.';
      const err = savePartner(p, { pcode: b.pcode, tier: b.tier, sido: b.sido, areas: String(b.areas || '').split('\n'), parentId: b.parentId, status: b.status });
      return err || `${p.name} (${TIER[p.tier]})을 저장했습니다.`;
    }
    case 'pt_assign': {
      const pt = db.user(b.id); if (!pt || pt.type !== 'partner') return '파트너를 고르세요.';
      const s = R.byName(b.sido); if (!s) return '시·도를 고르세요.';
      const tier = pt.tier || 'agent'; const unit = unitOf(tier, s.name);
      const sgg = String(b.sgg || ''); const dongs = [].concat(b.dongs || []).filter(Boolean); const sggs = [].concat(b.sggs || []).filter(Boolean);
      const add = unit === 'sido' ? [] : unit === 'sigungu' ? (sggs.length ? sggs : sgg ? [sgg] : []) : sgg ? dongs.map(x => `${sgg} ${x}`) : [];
      if (unit !== 'sido' && !add.length) return unit === 'dong' ? '읍·면·동을 하나 이상 고르세요.' : '시·군·구를 고르세요.';
      const keep = tier === 'agent' && pt.sido === s.name ? (pt.areas || []) : [];
      const err = savePartner(pt, { tier, sido: s.name, areas: [...keep, ...add], parentId: pt.parentId || '', status: pt.status });
      return err || `${pt.name}(${TIER[tier]})에게 배정했습니다: ${terrText(pt)}`;
    }
    case 'pt_unassign': {
      const pt = db.user(b.id); if (!pt || pt.type !== 'partner') return '파트너가 없습니다.';
      pt.areas = (pt.areas || []).filter(a => a !== b.area); if (!pt.areas.length && unitOf(pt.tier, pt.sido) !== 'sido') delete pt.sido;
      if (b.area === '*') { delete pt.sido; pt.areas = []; }
      return `${pt.name}의 구역을 해제했습니다.`;
    }
    case 'pt_bulk': {
      const ps = ids.map(id => db.user(id)).filter(p => p && p.type === 'partner'); if (!ps.length) return '파트너를 선택하세요.';
      const errs = [];
      for (const p of ps) {
        if (b.bulk === 'approve') { if (p.sido) { const r = checkTerr(p, p.tier, p.sido, p.areas); if (typeof r === 'string') { errs.push(`${p.name}: ${r}`); continue; } } p.status = 'active'; if (!p.pcode) p.pcode = newCode(p); if (p.tier === 'agent' && !p.parentId) { const m = parentFor(p); if (m) p.parentId = m.id; } }
        else if (b.bulk === 'block') p.status = 'blocked';
        else if (b.bulk === 'pending') p.status = 'pending';
        else if (b.bulk === 'tier_agent' || b.bulk === 'tier_master') { const e = savePartner(p, { tier: b.bulk === 'tier_master' ? 'master' : 'agent', sido: p.sido, areas: p.areas }); if (e) errs.push(`${p.name}: ${e}`); }
        else if (b.bulk === 'parent') { const m = db.user(b.parentId); if (p.tier === 'agent' && m && m.tier === 'master') p.parentId = m.id; else if (p.tier === 'agent' && !b.parentId) delete p.parentId; }
        else if (b.bulk === 'parent_auto' && p.tier === 'agent') { const m = parentFor(p); if (m) p.parentId = m.id; else errs.push(`${p.name}: 구역을 포함하는 총판 없음`); }
      }
      return `${ps.length - errs.length}곳 적용했습니다.${errs.length ? ' 확인 필요 — ' + errs.join(' / ') : ''}`;
    }
    case 'pt_csv': {
      const rows = String(b.csv || '').split(/\r?\n/).map(l => l.split(/\t|,/).map(x => x.trim())).filter(r => r.length >= 3 && r[0] && !/코드/.test(r[0]));
      const ok = [], errs = [];
      // 총판 먼저 처리해야 대리점의 상위 총판 연결이 됨
      rows.sort((a, c) => (/총판/.test(c[1]) ? 1 : 0) - (/총판/.test(a[1]) ? 1 : 0));
      for (const [code, tierTxt, sido, areaTxt, parentCode, stTxt] of rows) {
        const p = partners().find(x => (x.pcode || '').toLowerCase() === code.toLowerCase() || x.loginId.toLowerCase() === code.toLowerCase());
        if (!p) { errs.push(`${code}: 파트너 없음 (먼저 /partner 에서 가입)`); continue; }
        const par = parentCode ? partners().find(x => (x.pcode || '').toLowerCase() === parentCode.toLowerCase()) : null;
        if (parentCode && !par) { errs.push(`${code}: 상위 총판 코드 ${parentCode} 없음`); continue; }
        const status = /정지/.test(stTxt || '') ? 'blocked' : /대기/.test(stTxt || '') ? 'pending' : /활동|승인/.test(stTxt || '') ? 'active' : undefined;
        const e = savePartner(p, { pcode: p.pcode ? undefined : (/^[A-Za-z0-9_-]{2,20}$/.test(code) ? code : undefined), tier: /총판/.test(tierTxt) ? 'master' : 'agent', sido, areas: String(areaTxt || '').split('/'), parentId: par ? par.id : '', status });
        if (e) errs.push(`${code}: ${e}`); else ok.push(code);
      }
      return `${ok.length}건 적용했습니다.${errs.length ? ' 오류 ' + errs.length + '건 — ' + errs.join(' / ') : ''}`;
    }
    case 'pt_manual': {
      const p = db.user(b.partnerId); if (!p || p.type !== 'partner') return '파트너를 선택하세요.';
      const basis = num(b.basis), rate = num(b.rate, 0, 100);
      d.settlements.push({ id: db.id(), partnerId: p.id, month: ym(Date.now()), kind: ['거래수수료', '기타'].includes(b.kind) ? b.kind : '기타', basis, rate, amount: Math.round(basis * rate / 100), memo: String(b.memo || '').slice(0, 100), status: 'due', createdAt: Date.now() });
      return '정산 내역을 추가했습니다.';
    }
    case 'pt_paid': { const s = d.settlements.find(y => y.id === b.id); if (s) { s.status = s.status === 'paid' ? 'due' : 'paid'; s.paidAt = Date.now(); } return '변경했습니다.'; }
    case 'pt_sdel': d.settlements = d.settlements.filter(y => y.id !== b.id); return '삭제했습니다.';
  }
  return null;
}

module.exports = { byCode, newCode, track, refOf, stats, landing, dashboard, adminTab, act, link, split, TIER, terrFields, regionJson, checkTerr, terrText, pset, ym };
