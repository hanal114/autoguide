// 영업 파트너(지역 대리점) — 고유 링크로 들어온 회원·요청을 파트너 실적으로 구분하고 정산
const db = require('./db');

const DEF = { partnerAdRate: 25, partnerCarRate: 30, partnerAdMonths: 12, partnerCookieDays: 90 };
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
  const users = d.users.filter(mine); const quotes = (d.quotes || []).filter(mine);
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

// 쿠폰(광고비) 지급 시 데려온 파트너 몫 자동 기록
function onAdPayment(user, amount) {
  if (!user || !user.ref) return '';
  const p = byCode(user.ref); if (!p) return '';
  if (Date.now() - user.createdAt > set('partnerAdMonths') * 30 * db.DAY) return '';
  const d = db.get(); d.settlements = d.settlements || [];
  const rate = set('partnerAdRate'); const amt = Math.round(amount * rate / 100);
  d.settlements.push({ id: db.id(), partnerId: p.id, month: ym(Date.now()), kind: '광고', basis: amount, rate, amount: amt, memo: `${user.company || user.name} 광고 쿠폰`, refId: user.id, status: 'due', createdAt: Date.now() });
  return ` 파트너 ${p.name}(${p.pcode}) 정산 ${amt.toLocaleString('ko-KR')}원 기록.`;
}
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
<div class="pt-card"><b>1. 신청 · 승인</b><p>활동할 동네를 적어 신청하면 담당자가 확인 후 승인합니다. 한 동네는 한 파트너만 맡습니다.</p></div>
<div class="pt-card"><b>2. 나만의 링크 · QR</b><p>승인되면 전용 링크와 QR코드가 나옵니다. 당근 비즈프로필·지역 광고, 전단에 그대로 쓰세요.</p></div>
<div class="pt-card"><b>3. 실적 자동 집계</b><p>내 링크로 들어온 판매자의 가격확정 요청과 수출업자 가입이 내 실적으로 자동 기록됩니다.</p></div>
<div class="pt-card"><b>4. 매월 정산</b><p>거래 완료 차량과 내가 데려온 수출업자의 광고 결제에 대해 약정한 수수료를 매월 정산합니다.</p></div></div>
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
function dashboard(V, user, msg) {
  const { layout, esc, fmtDate } = V;
  if (user.status !== 'active') {
    return layout({ title: '파트너 | 오토가이드', path: '/my', user, noindex: true, body: `<div class="wrap my">${V.acctBar(user)}<div class="card center"><h1>파트너 신청이 접수되었습니다</h1><p>담당자가 활동 지역을 확인한 뒤 승인해 드립니다. 승인되면 이 화면에 전용 링크와 QR코드가 나옵니다.</p><p class="muted">희망 지역: ${esc(user.region || '-')} ${esc(user.wishDongs || '')}</p></div></div>` });
  }
  const now = new Date(Date.now() + 9 * 3600e3); const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 9 * 3600e3;
  const s = stats(user), m = stats(user, monthStart);
  const STQ = q => q.status === 'done' ? '<span class="st on">거래완료</span>' : q.status === 'cancel' ? '<span class="st off">취소</span>' : q.selected ? '<span class="st on">업체 선택</span>' : '<span class="st wait">진행 중</span>';
  const mask = n => String(n || '').slice(0, 1) + '**';
  const body = `<div class="wrap my pt-dash">${V.acctBar(user)}${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}
<div class="welcome card"><h1>${esc(user.name)} 파트너님 <span class="tag">영업파트너</span></h1><p>담당 지역: <b>${(user.dongs || []).length ? (user.dongs || []).map(esc).join(', ') : '배정 전 (담당자가 배정해 드립니다)'}</b></p></div>
<section class="card pt-link"><div><h2>내 전용 링크</h2><p class="muted">이 링크나 QR로 들어온 방문자는 ${set('partnerCookieDays')}일 동안 내 실적으로 기록됩니다. 판매자가 가격확정 요청 화면에서 코드 <b>${esc(user.pcode)}</b>를 직접 입력해도 됩니다.</p>
<div class="copy-row"><input readonly value="${esc(link(user))}" id="ptLink" onclick="this.select()"><button type="button" class="btn btn-dark" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('ptLink').value);this.textContent='복사됨'">복사</button></div>
<p class="pt-code">파트너 코드 <b>${esc(user.pcode)}</b></p></div>
<div class="pt-qr"><img src="${qr(user)}" alt="내 전용 링크 QR코드" width="180" height="180" loading="lazy"><a href="${qr(user)}" target="_blank" rel="noopener" class="btn btn-xs btn-ghost">QR 크게 보기·저장</a></div></section>
<div class="stat-grid pt-stats">
<div class="stat"><b>${m.clicks}</b><span>이번 달 방문</span></div><div class="stat"><b>${m.quotes}</b><span>이번 달 가격확정 요청</span></div>
<div class="stat"><b>${m.done}</b><span>이번 달 거래완료</span></div><div class="stat"><b>${s.exporters}</b><span>내가 데려온 수출업자</span></div></div>
<section class="card"><h2>정산</h2><p>지급 예정 <b class="pt-due">${krw(s.due)}</b> · 지급 완료 ${krw(s.paid)}</p>
${s.settlements.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>월</th><th>구분</th><th>내용</th><th>기준액</th><th>요율</th><th>수수료</th><th>상태</th></tr></thead><tbody>${s.settlements.slice().reverse().map(x => `<tr><td>${esc(x.month)}</td><td>${esc(x.kind)}</td><td>${esc(x.memo || '')}</td><td>${krw(x.basis)}</td><td>${x.rate}%</td><td><b>${krw(x.amount)}</b></td><td>${x.status === 'paid' ? '<span class="st on">지급완료</span>' : '<span class="st wait">지급예정</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">아직 정산 내역이 없습니다.</p>'}</section>
<section class="card"><h2>내 링크로 들어온 가격확정 요청</h2>${s.quoteList.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>차량</th><th>판매자</th><th>지역</th><th>요청일</th><th>상태</th></tr></thead><tbody>${s.quoteList.slice().reverse().slice(0, 50).map(q => `<tr><td>${esc(q.genName)} ${q.year}</td><td>${esc(mask(q.name))}</td><td>${esc(q.region)}</td><td>${fmtDate(q.createdAt)}</td><td>${STQ(q)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">아직 없습니다. 당근 지역 광고에 내 링크를 넣어 보세요.</p>'}
<p class="muted">가입 회원 ${s.users}명 (수출업자 ${s.exporters}명) · 누적 방문 ${s.clicks}회</p></section>
<section class="card pt-guide"><h2>당근 광고 가이드</h2><p>당근에서는 개인 중고거래 글이 아니라 <b>비즈프로필 · 지역 광고</b>로 홍보하세요. 광고 지역은 배정받은 동네로만 설정합니다.</p>
<h3>승인된 광고 문구 (그대로 써도 됩니다)</h3><ul class="pt-copy">${AD_COPY.map(([t, b]) => `<li><b>${esc(t)}</b><p>${esc(b)}</p><small>링크: ${esc(link(user))}</small></li>`).join('')}</ul>
<h3>쓰면 안 되는 표현</h3><p class="pt-banned">${BANNED.map(b => `<span>${esc(b)}</span>`).join('')}</p><p class="muted">허위·과장 광고와 배정받지 않은 동네 광고는 파트너 해지 사유입니다.</p></section></div>`;
  return layout({ title: '파트너 대시보드 | 오토가이드', path: '/my', body, user, noindex: true });
}

// ── 관리자 탭 ──
function adminTab(V, q) {
  const { esc, fmtDate } = V; const d = db.get();
  const list = partners().sort((a, b) => b.createdAt - a.createdAt);
  const owner = new Map(); list.forEach(p => (p.dongs || []).forEach(x => owner.set(norm(x), p)));
  const unsettled = (d.quotes || []).filter(x => x.status === 'done' && x.ref && byCode(x.ref) && !(d.settlements || []).some(s => s.refId === x.id));
  const month = /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : '';
  const sts = (d.settlements || []).filter(s => !month || s.month === month).slice().sort((a, b) => b.createdAt - a.createdAt);
  const pname = id => { const p = db.user(id); return p ? `${p.name} (${p.pcode || '-'})` : '삭제된 파트너'; };
  const sums = {}; sts.forEach(s => { sums[s.partnerId] = sums[s.partnerId] || { due: 0, paid: 0 }; sums[s.partnerId][s.status === 'paid' ? 'paid' : 'due'] += s.amount; });
  const months = [...new Set((d.settlements || []).map(s => s.month))].sort().reverse();
  const hid = (k, v) => `<input type="hidden" name="${k}" value="${esc(v)}">`;
  return `<div class="card"><h2>영업 파트너</h2><p class="muted">파트너 모집 페이지: <a href="/partner" target="_blank">/partner</a> · 파트너는 승인되면 전용 링크(?p=코드)와 QR을 받습니다. 링크로 들어온 방문자의 회원가입·가격확정 요청에 파트너 코드가 자동으로 붙습니다(처음 데려온 파트너 우선, ${set('partnerCookieDays')}일).</p>
<form method="post" action="/admin/do" class="pt-set">${hid('do', 'pt_settings')}${hid('back', 'partners')}
<label>광고비 수수료 <input name="partnerAdRate" type="number" min="0" max="100" class="w60" value="${set('partnerAdRate')}">%</label>
<label>광고비 지급 기간 <input name="partnerAdMonths" type="number" min="1" class="w60" value="${set('partnerAdMonths')}">개월</label>
<label>차량 순마진 수수료 <input name="partnerCarRate" type="number" min="0" max="100" class="w60" value="${set('partnerCarRate')}">%</label>
<label>링크 유효 기간 <input name="partnerCookieDays" type="number" min="1" class="w60" value="${set('partnerCookieDays')}">일</label>
<button class="btn btn-sm btn-gold">저장</button></form>
<p class="muted">수출업자 쿠폰을 지급하면(회원 관리 → 쿠폰 지급) 그 수출업자를 데려온 파트너의 광고비 수수료가 자동으로 정산 내역에 기록됩니다.</p></div>

<section class="card"><h2>파트너 목록 ${list.length}명</h2>${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>파트너</th><th>코드</th><th>담당 동</th><th>실적 (방문/가입/수출업자/요청/거래)</th><th>정산 예정</th><th>상태</th><th></th></tr></thead><tbody>${list.map(p => { const s = stats(p); return `<tr><td><b>${esc(p.name)}</b><br><a href="tel:${esc(p.phone)}">${esc(p.phone)}</a><br><small>${esc(p.loginId)} · ${fmtDate(p.createdAt)}</small><br><small class="muted">희망: ${esc(p.region || '')} ${esc(p.wishDongs || '')}</small></td>
<td>${esc(p.pcode || '-')}</td><td>${(p.dongs || []).map(esc).join('<br>') || '<span class="muted">미배정</span>'}</td><td>${s.clicks} / ${s.users} / ${s.exporters} / ${s.quotes} / <b>${s.done}</b></td><td>${krw(s.due)}</td>
<td>${p.status === 'active' ? '<span class="st on">활동</span>' : p.status === 'pending' ? '<span class="st wait">승인대기</span>' : '<span class="st off">정지</span>'}</td>
<td class="acts"><details><summary class="btn btn-xs btn-ghost">편집</summary><form method="post" action="/admin/do" class="pt-edit">${hid('do', 'pt_save')}${hid('id', p.id)}${hid('back', 'partners')}
<label>파트너 코드 <small>(영문·숫자)</small><input name="pcode" value="${esc(p.pcode || newCode(p))}" pattern="[A-Za-z0-9_-]{2,20}" required></label>
<label>담당 동 <small>(한 줄에 하나, 예: 서울 강남구 역삼1동)</small><textarea name="dongs" rows="4">${esc((p.dongs || []).join('\n'))}</textarea></label>
<label>상태 <select name="status"><option value="active" ${p.status === 'active' ? 'selected' : ''}>활동 (승인)</option><option value="pending" ${p.status === 'pending' ? 'selected' : ''}>승인대기</option><option value="blocked" ${p.status === 'blocked' ? 'selected' : ''}>정지</option></select></label>
<button class="btn btn-sm btn-gold">저장</button></form></details></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">아직 파트너가 없습니다. /partner 페이지 링크를 당근·지인에게 공유하세요.</p>'}</section>

<section class="card"><h2>동 배정 현황 ${owner.size}곳</h2>${owner.size ? `<p class="pt-dongs">${[...owner.entries()].sort().map(([dg, p]) => `<span>${esc(dg)} <b>${esc(p.name)}</b></span>`).join('')}</p>` : '<p class="muted">배정된 동이 없습니다. 파트너 [편집]에서 담당 동을 입력하세요. 한 동은 한 파트너만 맡을 수 있습니다.</p>'}</section>

<section class="card"><h2>정산 대상 거래 ${unsettled.length}건</h2><p class="muted">파트너 링크로 들어와 거래완료된 차량입니다. 순마진(매입가·운송·통관비 등을 뺀 금액, 부가세 환급액 제외)을 넣으면 수수료(${set('partnerCarRate')}%)가 정산 내역에 기록됩니다.</p>
${unsettled.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>차량</th><th>판매자</th><th>파트너</th><th>요청일</th><th>순마진 입력</th></tr></thead><tbody>${unsettled.map(x => `<tr><td>${esc(x.genName)} ${x.year}<br><small>${esc(x.region)}</small></td><td>${esc(x.name)}<br><small>${esc(x.phone)}</small></td><td>${esc(pname(byCode(x.ref).id))}</td><td>${fmtDate(x.createdAt)}</td>
<td><form method="post" action="/admin/do" class="inline">${hid('do', 'pt_car')}${hid('id', x.id)}${hid('back', 'partners')}<input name="basis" type="number" min="0" step="1000" class="w100" placeholder="순마진(원)" required> <input name="rate" type="number" min="0" max="100" class="w60" value="${set('partnerCarRate')}">% <button class="btn btn-xs btn-gold">정산 기록</button></form>
<form method="post" action="/admin/do" class="inline">${hid('do', 'pt_car')}${hid('id', x.id)}${hid('basis', '0')}${hid('rate', '0')}${hid('back', 'partners')}<button class="btn btn-xs btn-ghost" title="수수료 없이 정산 대상에서 제외">제외</button></form></td></tr>`).join('')}</tbody></table></div>` : ''}</section>

<section class="card"><h2>정산 내역</h2><div class="sub-tabs"><a href="/admin?tab=partners" class="${!month ? 'on' : ''}">전체</a>${months.map(mo => `<a href="/admin?tab=partners&month=${mo}" class="${month === mo ? 'on' : ''}">${mo}</a>`).join('')}</div>
${Object.keys(sums).length ? `<p>${Object.entries(sums).map(([id, v]) => `<span class="pt-sum">${esc(pname(id))}: 지급예정 <b>${krw(v.due)}</b> · 지급완료 ${krw(v.paid)}</span>`).join('')}</p>` : ''}
<form method="post" action="/admin/do" class="pt-set">${hid('do', 'pt_manual')}${hid('back', 'partners')}<select name="partnerId" required><option value="">파트너 선택</option>${list.filter(p => p.status === 'active').map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.pcode || '')})</option>`).join('')}</select>
<select name="kind"><option>광고</option><option>차량</option><option>기타</option></select><input name="basis" type="number" min="0" class="w100" placeholder="기준액(원)" required><input name="rate" type="number" min="0" max="100" class="w60" value="${set('partnerAdRate')}">%<input name="memo" placeholder="내용" class="w160"><button class="btn btn-sm btn-ghost">직접 추가</button></form>
${sts.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>월</th><th>파트너</th><th>구분</th><th>내용</th><th>기준액</th><th>요율</th><th>수수료</th><th>상태</th><th></th></tr></thead><tbody>${sts.map(s => `<tr><td>${esc(s.month)}</td><td>${esc(pname(s.partnerId))}</td><td>${esc(s.kind)}</td><td>${esc(s.memo || '')}</td><td>${krw(s.basis)}</td><td>${s.rate}%</td><td><b>${krw(s.amount)}</b></td><td>${s.status === 'paid' ? `<span class="st on">지급완료</span><br><small>${fmtDate(s.paidAt)}</small>` : '<span class="st wait">지급예정</span>'}</td>
<td class="acts"><form method="post" action="/admin/do" class="inline">${hid('do', 'pt_paid')}${hid('id', s.id)}${hid('back', 'partners' + (month ? '&month=' + month : ''))}<button class="btn btn-xs ${s.status === 'paid' ? 'btn-ghost' : 'btn-gold'}">${s.status === 'paid' ? '되돌리기' : '지급완료'}</button></form><form method="post" action="/admin/do" class="inline" data-confirm="정산 내역을 삭제할까요?">${hid('do', 'pt_sdel')}${hid('id', s.id)}${hid('back', 'partners')}<button class="btn btn-xs btn-danger">삭제</button></form></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">정산 내역이 없습니다.</p>'}</section>`;
}

function act(b) {
  const d = db.get(); d.settlements = d.settlements || [];
  const num = (v, min = 0, max = 1e12) => Math.min(max, Math.max(min, Number(v) || 0));
  switch (b.do) {
    case 'pt_settings': for (const k of Object.keys(DEF)) if (b[k] !== undefined) d.settings[k] = num(b[k], k.endsWith('Rate') ? 0 : 1, k.endsWith('Rate') ? 100 : 3650); return '파트너 설정을 저장했습니다.';
    case 'pt_save': {
      const p = db.user(b.id); if (!p || p.type !== 'partner') return '파트너를 찾을 수 없습니다.';
      const code = String(b.pcode || '').trim();
      if (!/^[A-Za-z0-9_-]{2,20}$/.test(code)) return '코드는 영문·숫자 2~20자입니다.';
      if (partners().some(x => x !== p && (x.pcode || '').toLowerCase() === code.toLowerCase())) return '이미 쓰는 코드입니다.';
      const dongs = [...new Set(String(b.dongs || '').split('\n').map(norm).filter(Boolean))].slice(0, 50);
      const clash = dongs.map(x => [x, partners().find(o => o !== p && (o.dongs || []).map(norm).includes(x))]).filter(([, o]) => o);
      if (clash.length) return `이미 다른 파트너가 맡은 동입니다: ${clash.map(([x, o]) => `${x}(${o.name})`).join(', ')}`;
      const old = p.pcode;
      if (old && old.toLowerCase() !== code.toLowerCase()) { d.users.forEach(u => { if ((u.ref || '').toLowerCase() === old.toLowerCase()) u.ref = code; }); (d.quotes || []).forEach(x => { if ((x.ref || '').toLowerCase() === old.toLowerCase()) x.ref = code; }); }
      p.pcode = code; p.dongs = dongs; if (['active', 'pending', 'blocked'].includes(b.status)) p.status = b.status;
      return `${p.name} 파트너를 저장했습니다.`;
    }
    case 'pt_car': {
      const x = (d.quotes || []).find(y => y.id === b.id); const p = x && byCode(x.ref); if (!p) return '거래를 찾을 수 없습니다.';
      const basis = num(b.basis), rate = num(b.rate, 0, 100);
      d.settlements.push({ id: db.id(), partnerId: p.id, month: ym(Date.now()), kind: '차량', basis, rate, amount: Math.round(basis * rate / 100), memo: `${x.genName} ${x.year} (${x.region})${basis ? '' : ' — 제외'}`, refId: x.id, status: basis ? 'due' : 'paid', paidAt: Date.now(), createdAt: Date.now() });
      return basis ? '정산 내역에 기록했습니다.' : '정산 대상에서 제외했습니다.';
    }
    case 'pt_manual': {
      const p = db.user(b.partnerId); if (!p || p.type !== 'partner') return '파트너를 선택하세요.';
      const basis = num(b.basis), rate = num(b.rate, 0, 100);
      d.settlements.push({ id: db.id(), partnerId: p.id, month: ym(Date.now()), kind: ['광고', '차량', '기타'].includes(b.kind) ? b.kind : '기타', basis, rate, amount: Math.round(basis * rate / 100), memo: String(b.memo || '').slice(0, 100), status: 'due', createdAt: Date.now() });
      return '정산 내역을 추가했습니다.';
    }
    case 'pt_paid': { const s = d.settlements.find(y => y.id === b.id); if (s) { s.status = s.status === 'paid' ? 'due' : 'paid'; s.paidAt = Date.now(); } return '변경했습니다.'; }
    case 'pt_sdel': d.settlements = d.settlements.filter(y => y.id !== b.id); return '삭제했습니다.';
  }
  return null;
}

module.exports = { byCode, newCode, track, refOf, onAdPayment, stats, landing, dashboard, adminTab, act, link };
