// 거래 성사 수수료 — 수출업자 적립금에서 거래 완료 시 수수료 차감, 본사·영업 파트너 배분
// settings.dealOn 이 꺼져 있으면(기본) 회원 화면에는 아무것도 보이지 않음. 관리자 화면에서만 설정·확인.
const db = require('./db');

const DEF = { dealDeposit: 300000, dealFee: 100000, dealSplit: 50 };
const cfg = k => { const v = Number(db.get().settings[k]); return Number.isFinite(v) && v >= 0 && db.get().settings[k] !== '' && db.get().settings[k] != null ? v : DEF[k]; };
const on = () => !!db.get().settings.dealOn;
const krw = n => Number(n || 0).toLocaleString('ko-KR') + '원';
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
const ledger = () => { const d = db.get(); d.ledger = d.ledger || []; return d.ledger; };
const balance = uid => ledger().filter(x => x.userId === uid).reduce((a, x) => a + x.amount, 0);
const ym = t => { const x = new Date(t + 9 * 3600e3); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; };

// 판매자가 적은 차량 위치가 어느 파트너의 담당 동인지 확인
// 담당 동 "서울 강남구 역삼1동" ↔ 위치 "강남구 역삼동 123" / "역삼1동" 모두 매칭. 위치에 구·군이 적혀 있으면 구·군도 같아야 함.
function partnerForRegion(region) {
  const r = norm(region).replace(/[,.]/g, ' '); if (!r) return null;
  const rt = r.split(' ');
  const rGu = rt.find(t => /(구|군)$/.test(t) && t.length > 1);
  for (const p of db.get().users.filter(u => u.type === 'partner' && u.status === 'active')) {
    for (const dg of p.dongs || []) {
      const t = norm(dg).split(' '); const dong = t[t.length - 1]; if (!dong) continue;
      const base = dong.replace(/\d+(?:\.\d+)?(가|동)$/, '$1');
      const gu = t.find(x => /(구|군)$/.test(x) && x !== dong);
      const hit = rt.some(x => x === dong || x === base || x.replace(/\d+(가|동)$/, '$1') === base);
      if (hit && (!rGu || !gu || rGu === gu)) return p;
    }
  }
  return null;
}

function exporterOf(q) { const o = q.selected && q.offers.find(x => x.id === q.selected); return o ? db.user(o.userId) : null; }

// 거래 완료 — 판매자 또는 선택된 수출업자가 누름. 한 번만 처리.
function complete(q, by) {
  if (!q.selected || q.status === 'done') return '';
  q.status = 'done'; q.doneBy = by; q.doneAt = Date.now(); q.updatedAt = Date.now();
  if (!q.partnerId) { const p = partnerForRegion(q.region); if (p) q.partnerId = p.id; }
  if (!on() || q.fee) return '';
  const ex = exporterOf(q); if (!ex) return '';
  const fee = cfg('dealFee'), split = q.partnerId ? cfg('dealSplit') : 0;
  const pAmt = Math.round(fee * split / 100);
  q.fee = { amount: fee, partnerId: q.partnerId || null, partnerAmt: pAmt, hqAmt: fee - pAmt, exporterId: ex.id, at: Date.now() };
  ledger().push({ id: db.id(), userId: ex.id, kind: 'fee', amount: -fee, quoteId: q.id, memo: `${q.genName} ${q.year} 거래 수수료`, at: Date.now() });
  if (q.partnerId && pAmt) {
    const d = db.get(); d.settlements = d.settlements || [];
    d.settlements.push({ id: db.id(), partnerId: q.partnerId, month: ym(Date.now()), kind: '거래수수료', basis: fee, rate: split, amount: pAmt, memo: `${q.genName} ${q.year} (${q.region})`, refId: q.id, status: 'due', createdAt: Date.now() });
  }
  return fee;
}

function ratingOf(uid) {
  const rs = (db.get().quotes || []).filter(q => q.review && (exporterOf(q) || {}).id === uid).map(q => q.review.rating);
  return rs.length ? { avg: rs.reduce((a, b) => a + b, 0) / rs.length, n: rs.length } : null;
}

// ── 회원 화면 조각 (dealOn 일 때만) ──
const STARS = n => '★'.repeat(n) + '☆'.repeat(5 - n);
function sellerBlock(q, esc) {
  if (!on() || q.status !== 'done') return '';
  const ex = exporterOf(q);
  if (q.review) return `<section class="card"><h2>내가 남긴 거래 후기</h2><p class="stars">${STARS(q.review.rating)}</p>${q.review.text ? `<p>${esc(q.review.text)}</p>` : ''}<p class="muted">소중한 후기 감사합니다.</p></section>`;
  return `<section class="card review-box"><h2>거래 후기와 업체 평점</h2><p class="muted">${esc(ex ? ex.company || ex.name : '수출업자')}와의 거래는 어떠셨나요? 평점은 다른 판매자가 업체를 고를 때 도움이 됩니다.</p>
<form method="post" action="/quote/${q.token}/review" class="form"><fieldset class="star-pick"><legend>평점</legend>${[5, 4, 3, 2, 1].map(n => `<label><input type="radio" name="rating" value="${n}" required${n === 5 ? ' checked' : ''}><span>${STARS(n)}</span></label>`).join('')}</fieldset>
<label>후기 <small>(선택)</small><textarea name="text" rows="3" maxlength="500" placeholder="약속한 가격대로 매입했는지, 입금은 빨랐는지 등"></textarea></label><button class="btn btn-gold btn-block">후기 남기기</button></form></section>`;
}
function exporterDoneBlock(q, user) {
  if (!on()) return '';
  const ex = exporterOf(q); if (!ex || ex.id !== user.id) return '';
  if (q.status === 'done') return `<section class="card"><h2>거래 완료</h2><p>${q.fee ? `거래 수수료 <b>${krw(q.fee.amount)}</b>이 적립금에서 차감되었습니다.` : '완료된 거래입니다.'} 현재 적립금 <b>${krw(balance(user.id))}</b></p></section>`;
  return `<section class="card"><h2>거래가 끝났나요?</h2><p class="muted">차량 인도와 대금 완불이 끝나면 거래 완료를 눌러 주세요. 거래 수수료 ${krw(cfg('dealFee'))}이 적립금에서 차감됩니다.</p><form method="post" action="/my/quotes/${q.id}/done" data-confirm="거래 완료 처리할까요? 수수료가 적립금에서 차감됩니다."><button class="btn btn-dark">거래 완료</button></form></section>`;
}
function exporterBalanceBox(user) {
  if (!on() || user.type !== 'exporter') return '';
  const b = balance(user.id), need = cfg('dealFee');
  return `<section class="card deal-bal ${b < need ? 'low' : ''}"><h2>거래 적립금</h2><p>현재 적립금 <b>${krw(b)}</b> · 거래 1건 수수료 ${krw(need)}</p>${b < need ? `<p class="alert">적립금이 부족하면 판매자에게 확정 매입가를 보낼 수 없습니다. 기본 적립액 ${krw(cfg('dealDeposit'))}을 입금하신 뒤 고객센터로 알려 주세요.</p>` : ''}</section>`;
}
function canOffer(user) { return !on() || balance(user.id) >= cfg('dealFee'); }

// ── 관리자 탭 ──
function adminTab(V, q) {
  const { esc, fmtDate } = V; const d = db.get();
  const exps = d.users.filter(u => u.type === 'exporter').map(u => ({ u, bal: balance(u.id), r: ratingOf(u.id), dep: ledger().filter(x => x.userId === u.id && x.amount > 0).reduce((a, x) => a + x.amount, 0), fees: -ledger().filter(x => x.userId === u.id && x.kind === 'fee').reduce((a, x) => a + x.amount, 0) })).sort((a, b) => b.dep - a.dep || a.u.createdAt - b.u.createdAt);
  const deals = (d.quotes || []).filter(x => x.status === 'done').sort((a, b) => (b.doneAt || b.updatedAt) - (a.doneAt || a.updatedAt));
  const feeSum = deals.reduce((a, x) => a + (x.fee ? x.fee.amount : 0), 0), hq = deals.reduce((a, x) => a + (x.fee ? x.fee.hqAmt : 0), 0);
  const hid = (k, v) => `<input type="hidden" name="${k}" value="${esc(v)}">`;
  const pn = id => { const p = id && db.user(id); return p ? `${esc(p.name)} <small>(${esc(p.pcode || '')})</small>` : '<span class="muted">없음(본사)</span>'; };
  const by = { seller: '판매자', exporter: '수출업자', admin: '관리자' };
  return `<div class="card ${on() ? '' : 'deal-off'}"><h2>거래 수수료 · 적립금 <span class="st ${on() ? 'on' : 'off'}">${on() ? '회원에게 공개 중' : '비공개 (관리자만 보임)'}</span></h2>
<p class="muted">켜면: 수출업자 마이페이지에 적립금이 보이고, 적립금이 수수료보다 적으면 확정 매입가를 보낼 수 없습니다. 판매자·선택된 수출업자 누구나 [거래 완료]를 누를 수 있고, 완료되면 수수료가 적립금에서 차감됩니다. 판매자는 거래 후기와 업체 평점을 남깁니다. 차감된 수수료는 차량 위치가 영업 파트너 담당 동이면 배분율대로 파트너 정산에 기록됩니다.</p>
<form method="post" action="/admin/do" class="pt-set">${hid('do', 'deal_settings')}${hid('back', 'deals')}
<label><input type="checkbox" name="dealOn" value="1" ${on() ? 'checked' : ''}> 회원에게 공개</label>
<label>기본 적립액 <input name="dealDeposit" type="number" min="0" step="10000" class="w100" value="${cfg('dealDeposit')}">원</label>
<label>거래 성사 수수료 <input name="dealFee" type="number" min="0" step="10000" class="w100" value="${cfg('dealFee')}">원</label>
<label>파트너 배분율 <input name="dealSplit" type="number" min="0" max="100" class="w60" value="${cfg('dealSplit')}">% <small class="muted">(본사 ${100 - cfg('dealSplit')}%)</small></label>
<button class="btn btn-sm btn-gold">저장</button></form></div>

<div class="stat-grid"><div class="stat"><b>${deals.length}</b><span>거래 완료</span></div><div class="stat"><b>${krw(feeSum)}</b><span>수수료 합계</span></div><div class="stat"><b>${krw(hq)}</b><span>본사 몫</span></div><div class="stat"><b>${krw(feeSum - hq)}</b><span>파트너 몫</span></div></div>

<section class="card"><h2>수출업자 적립금</h2>${exps.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>업체</th><th>적립금 잔액</th><th>입금 합계</th><th>차감 합계</th><th>평점</th><th>적립금 입금·조정</th></tr></thead><tbody>${exps.map(({ u, bal, r, dep, fees }) => `<tr><td><b>${esc(u.company || u.name)}</b><br><small>${esc(u.name)} · ${esc(u.phone)}</small></td><td><b class="${bal < cfg('dealFee') ? 'neg' : ''}">${krw(bal)}</b></td><td>${krw(dep)}</td><td>${krw(fees)}</td><td>${r ? `${r.avg.toFixed(1)} ★ <small>(${r.n})</small>` : '-'}</td>
<td><form method="post" action="/admin/do" class="inline">${hid('do', 'deal_deposit')}${hid('id', u.id)}${hid('back', 'deals')}<input name="amount" type="number" step="10000" class="w100" value="${cfg('dealDeposit')}" required> <input name="memo" class="w100" placeholder="메모(입금자명 등)"> <button class="btn btn-xs btn-gold">기록</button></form><br><small class="muted">차감·환불은 금액 앞에 - 를 붙여 기록</small></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">수출업자가 없습니다.</p>'}</section>

<section class="card"><h2>거래 완료 내역 ${deals.length}건</h2>${deals.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>차량 / 위치</th><th>판매자</th><th>수출업자</th><th>완료</th><th>영업 파트너</th><th>수수료 (본사/파트너)</th><th>후기</th></tr></thead><tbody>${deals.map(x => { const ex = exporterOf(x); return `<tr><td>${esc(x.genName)} ${x.year}<br><small>${esc(x.region)}</small></td><td>${esc(x.name)}<br><small>${esc(x.phone)}</small></td><td>${esc(ex ? ex.company || ex.name : '-')}</td><td>${fmtDate(x.doneAt || x.updatedAt)}<br><small>${by[x.doneBy] || '-'}</small></td><td>${pn(x.partnerId)}</td>
<td>${x.fee ? `<b>${krw(x.fee.amount)}</b><br><small>${krw(x.fee.hqAmt)} / ${krw(x.fee.partnerAmt)}</small>` : `<span class="muted">미부과</span>${ex ? `<form method="post" action="/admin/do" class="inline">${hid('do', 'deal_charge')}${hid('id', x.id)}${hid('back', 'deals')}<button class="btn btn-xs btn-ghost">수수료 부과</button></form>` : ''}`}</td>
<td>${x.review ? `<span class="stars">${STARS(x.review.rating)}</span>${x.review.text ? `<br><small>${esc(x.review.text)}</small>` : ''}` : '-'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">아직 없습니다.</p>'}</section>

<section class="card"><h2>적립금 기록 (최근 100건)</h2>${ledger().length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>일시</th><th>업체</th><th>구분</th><th>금액</th><th>내용</th></tr></thead><tbody>${ledger().slice(-100).reverse().map(l => { const u = db.user(l.userId) || {}; return `<tr><td>${fmtDate(l.at)}</td><td>${esc(u.company || u.name || '-')}</td><td>${l.kind === 'fee' ? '수수료 차감' : l.amount < 0 ? '차감·환불' : '입금'}</td><td class="${l.amount < 0 ? 'neg' : ''}">${krw(l.amount)}</td><td>${esc(l.memo || '')}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">기록이 없습니다.</p>'}</section>`;
}

function act(b) {
  const d = db.get();
  switch (b.do) {
    case 'deal_settings':
      d.settings.dealOn = b.dealOn === '1';
      for (const k of ['dealDeposit', 'dealFee']) d.settings[k] = Math.max(0, Math.round(Number(b[k]) || 0));
      d.settings.dealSplit = Math.min(100, Math.max(0, Math.round(Number(b.dealSplit) || 0)));
      return `저장했습니다. ${d.settings.dealOn ? '회원에게 공개됩니다.' : '회원에게는 보이지 않습니다.'}`;
    case 'deal_deposit': {
      const u = db.user(b.id); const amt = Math.round(Number(b.amount) || 0);
      if (!u || !amt) return '금액을 입력하세요.';
      ledger().push({ id: db.id(), userId: u.id, kind: amt > 0 ? 'deposit' : 'adjust', amount: amt, memo: String(b.memo || '').slice(0, 100) || (amt > 0 ? '적립금 입금' : '차감·환불'), at: Date.now() });
      return `${u.company || u.name}: ${krw(amt)} 기록, 잔액 ${krw(balance(u.id))}`;
    }
    case 'deal_charge': {
      const x = (d.quotes || []).find(y => y.id === b.id); if (!x || x.fee) return '이미 처리되었거나 없는 거래입니다.';
      const wasOn = d.settings.dealOn, doneAt = x.doneAt; d.settings.dealOn = true; x.status = 'selected';
      const fee = complete(x, x.doneBy || 'admin'); d.settings.dealOn = wasOn; if (doneAt) x.doneAt = doneAt;
      return fee ? `수수료 ${krw(fee)}를 부과했습니다.` : '부과하지 못했습니다.';
    }
  }
  return null;
}

module.exports = { on, cfg, balance, partnerForRegion, complete, sellerBlock, exporterDoneBlock, exporterBalanceBox, canOffer, ratingOf, adminTab, act, krw };
