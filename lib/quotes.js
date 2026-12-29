// 가격확정 요청 — 판매자가 차량 정보·사진을 올리면 그 년식에 광고한 수출업자 전원에게 전달,
// 수출업자가 확정 매입가를 제시하고 판매자가 한 곳을 선택한다.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');
const V = require('./views');
const { layout, esc, nl, won, fmtDate } = V;

const QDIR = path.join(db.UPLOAD_DIR, 'q');
fs.mkdirSync(QDIR, { recursive: true });

const STEPS = ['요청 접수', '수출업자 전달', '확정 매입가 제시', '업체 선택', '거래 완료'];
const OPTIONS = ['썬루프', '스마트키', '네비게이션', '가죽시트', '후방카메라', '4WD', '알루미늄휠', '열선시트'];
const ACCIDENT = ['무사고', '단순교환', '사고 있음', '모름'];
const FUEL = ['가솔린', '디젤', 'LPG', '하이브리드', '전기'];
const TRANS = ['자동변속기', '수동변속기'];

const list = () => { const d = db.get(); d.quotes = d.quotes || []; return d.quotes; };
const byToken = t => list().find(q => q.token === t);
const byId = id => list().find(q => q.id === id);
function stepOf(q) {
  if (q.status === 'done') return 5;
  if (q.selected) return 4;
  if (q.offers.length) return 3;
  return 2;
}
function stepper(q, compact = false) {
  const cur = q ? stepOf(q) : 0;
  return `<ol class="stepper ${compact ? 'compact' : ''}">${STEPS.map((s, i) => {
    const n = i + 1; const st = !q ? '' : n < cur || (n === cur && n === 5) ? 'done' : n === cur ? 'now' : '';
    let sub = '';
    if (q && n === 2) sub = `${q.targets.length}곳`;
    if (q && n === 3) sub = `${q.offers.length}/${q.targets.length}곳 제시`;
    return `<li class="${st}"><span class="dot">${st === 'done' ? '✓' : n}</span><b>${s}</b>${sub ? `<small>${sub}</small>` : ''}</li>`;
  }).join('')}</ol>`;
}

// ── 년식 페이지에 들어가는 안내 박스 ──
function yearBox(m, g, year, ads, myTokens) {
  const exporters = new Set(ads.filter(a => a.userId).map(a => a.userId)).size;
  if (!ads.length) return '';
  const mine = list().filter(q => myTokens.includes(q.token) && q.modelId === m.id && q.genId === g.id && q.year === year);
  return `<section class="qbox"><div class="qbox-head"><div><h2>가격확정 요청</h2><p>${exporters ? '사진과 차량 정보를 보내면 이 년식에 광고한 <b>수출업자 모두에게</b> 순위 관계없이 동시에 전달되고, 각 업체가 <b>확정 매입가</b>를 제시합니다.' : '사진과 차량 정보를 보내면 <b>오토가이드가 수출업자들에게 확인</b>해 <b>확정 매입가</b>를 받아 드립니다.'}</p></div>
<a class="btn btn-gold btn-lg" href="/quote/new?model=${m.slug}&gen=${g.id}&year=${year}">가격확정 요청</a></div>
${stepper(null)}
<div class="qwarn" role="alert"><span class="qwarn-tag">${({ ko: '주의', en: 'Warning', ru: 'Внимание', ar: 'تنبيه' })[require('./i18n').cur()] || '주의'}</span><div><b>${V.esc(V.T('q_warn1'))}</b><span>${V.esc(V.T('q_warn2'))}</span></div></div>
<div class="qwarn" role="note"><span class="qwarn-tag">${({ ko: '주의', en: 'Warning', ru: 'Внимание', ar: 'تنبيه' })[require('./i18n').cur()] || '주의'}</span><div><b>${V.esc(V.T('q_warn3'))}</b><span>${V.esc(V.T('q_warn4'))}</span></div></div>
${mine.length ? `<div class="qmine"><b>내 요청 진행상황</b>${mine.map(q => `<a href="/quote/${q.token}">${fmtDate(q.createdAt)} 요청 · ${STEPS[stepOf(q) - 1]} ›</a>`).join('')}</div>` : ''}
</section>`;
}

// ── 판매자: 요청서 작성 ──
function newPage(m, g, year, user, targets, ref = '') {
  const i18n = require('./i18n');
  const opt = (name, arr, req) => `<div class="seg" role="radiogroup">${arr.map((v, i) => `<label><input type="radio" name="${name}" value="${v}" ${i === 0 && req ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>`;
  const body = `<div class="page-head"><div class="wrap"><nav class="crumbs"><a href="/">홈</a> › <a href="/car/${m.slug}">${esc(m.name)}</a> › <a href="/car/${m.slug}/${g.id}/${year}">${esc(g.name)} ${year}</a> › 가격확정 요청</nav>
<h1>${esc(g.name)} <span class="gold">${year}년식</span> 가격확정 요청</h1><p>이 년식에 광고한 <b>수출업자 모두에게</b> 동시에 전달됩니다. 🔒 연락처는 <b>실제 거래를 하기 위해 선택한 업체에만</b> 공개됩니다.</p></div></div>
<div class="wrap qform-wrap"><form id="quoteForm" class="card qform" data-action="/quote" autocomplete="on">
<input type="hidden" name="modelId" value="${m.id}"><input type="hidden" name="genId" value="${g.id}"><input type="hidden" name="year" value="${year}">
<div class="step"><div class="step-h"><span class="num">1</span>차량 사진 <small>최대 10장 · 앞/뒤/옆/실내/계기판(주행거리)/엔진룸 권장</small></div>
<label class="photo-drop"><input type="file" id="qPhotos" accept="image/*" multiple><span>📷 사진 선택 (최대 10장)</span></label>
<div class="thumbs" id="qThumbs"></div><p class="muted" id="qPhotoInfo">0 / 10장</p></div>
<div class="step"><div class="step-h"><span class="num">2</span>차량 정보</div>
<div class="two"><label class="lbl">차량번호<input name="carNo" required placeholder="12가 3456"></label><label class="lbl">주행거리 (km)<input name="mileage" type="number" inputmode="numeric" required placeholder="185000"></label></div>
<label class="lbl">연료</label>${opt('fuel', FUEL, true)}
<label class="lbl">변속기</label>${opt('trans', TRANS, true)}
<label class="lbl">사고 이력</label>${opt('accident', ACCIDENT, true)}
<label class="lbl">옵션</label><div class="seg multi">${OPTIONS.map(o => `<label><input type="checkbox" name="options" value="${o}"><span>${o}</span></label>`).join('')}</div>
<div class="two"><label class="lbl">색상<input name="color" placeholder="흰색"></label><label class="lbl">차량 위치 (지역)<input name="region" required placeholder="경기 김포"></label></div>
<label class="lbl">차량 상태 설명<textarea name="condition" rows="3" placeholder="시동·주행 가능, 엔진 소음 없음, 앞범퍼 긁힘 등"></textarea></label>
<label class="lbl">희망 가격 (만원, 선택)<input name="wish" type="number" inputmode="numeric" placeholder="예: 300"></label></div>
<div class="step"><div class="step-h"><span class="num">3</span>연락처</div>
<div class="privacy-note"><span class="pn-ic" aria-hidden="true">🔒</span><p><b>실제 거래를 하기 위해 선택한 업체에만 공개됩니다.</b><small>선택하기 전까지 어떤 수출업자도 이름·연락처를 볼 수 없습니다.</small></p></div>
<div class="two"><label class="lbl">이름<input name="name" required value="${esc(user ? user.name : '')}"></label><label class="lbl">연락처<input name="phone" type="tel" required value="${esc(user ? user.phone : '')}" placeholder="010-0000-0000"></label></div>
${i18n.cur() === 'ko' ? `<label class="lbl">추천 파트너 코드 <small class="muted">(선택 · 파트너에게 받은 코드)</small><input name="ref" maxlength="20" autocomplete="off" value="${esc(ref || '')}"></label>` : ''}
<div class="consent">
<label class="consent-all"><input type="checkbox" id="agreeAll"> <b>아래 내용에 모두 동의합니다</b></label>
<div class="consent-item"><label class="check"><input type="checkbox" name="agree" value="1" required class="agree-one"> <span><em class="req">[필수]</em> 개인정보 수집·이용 동의</span></label>
<details><summary>내용 보기</summary><table class="consent-tbl"><tr><th>수집 항목</th><td>이름, 연락처, 차량번호, 차량 위치, 차량 사진·정보</td></tr><tr><th>이용 목적</th><td>가격확정 요청 처리, 수출업자 매입가 안내, 선택한 업체와의 거래 연결</td></tr><tr><th>보유 기간</th><td>요청일로부터 1년 (삭제를 요청하면 즉시 파기)</td></tr></table><p class="muted">동의를 거부할 수 있으며, 거부하면 가격확정 요청을 이용할 수 없습니다.</p></details></div>
<div class="consent-item"><label class="check"><input type="checkbox" name="agree2" value="1" required class="agree-one"> <span><em class="req">[필수]</em> 개인정보 제3자 제공 동의</span></label>
<details><summary>내용 보기</summary><table class="consent-tbl"><tr><th>제공받는 자</th><td>① 이 년식에 광고한 수출업자 전원<br>② 내가 선택한 수출업자 1곳</td></tr><tr><th>제공 항목</th><td>① 차량 사진·정보, 차량 위치, 차량번호(끝 2자리 가림)<br>② 위 항목 + 이름, 연락처, 차량번호 전체</td></tr><tr><th>제공 목적</th><td>① 확정 매입가 산정 ② 실제 차량 거래</td></tr><tr><th>보유 기간</th><td>거래 목적 달성 시까지 (관계 법령에 따른 보관 기간 예외)</td></tr></table><p class="muted">동의를 거부할 수 있으며, 거부하면 가격확정 요청을 이용할 수 없습니다. 이름·연락처는 업체를 선택하기 전까지 어느 업체에도 제공되지 않습니다.</p></details></div>
</div></div>
<div class="submit-bar"><span id="qStatus">사진과 정보를 입력하세요</span><button class="btn btn-gold btn-lg" id="qSubmit">요청 보내기</button></div>
</form></div>`;
  return layout({ title: `${g.name} ${year}년식 가격확정 요청 | 오토가이드`, path: '/quote/new', body, user, noindex: true });
}

function vehicleInfo(q, showContact) {
  const rows = [['차량', `${q.genName} ${q.year}년식`], ['차량번호', showContact ? q.carNo : q.carNo.replace(/\d{2}$/, '**')], ['주행거리', `${Number(q.mileage).toLocaleString('ko-KR')} km`], ['연료 · 변속기', `${q.fuel} · ${q.trans}`], ['사고 이력', q.accident], ['옵션', q.options.join(', ') || '-'], ['색상', q.color || '-'], ['차량 위치', q.region], ['희망 가격', q.wish ? `${won(q.wish)}만원` : '-']];
  return `<div class="qinfo"><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${q.condition ? `<p class="qcond">${nl(q.condition)}</p>` : ''}</div>
<div class="qphotos">${q.photos.map((p, i) => `<a href="${p}" target="_blank" rel="noopener"><img src="${p}" alt="차량 사진 ${i + 1}" loading="lazy"></a>`).join('')}</div>`;
}

// ── 판매자: 진행상황 ──
function statusPage(q, user, msg) {
  const exp = uid => db.user(uid) || {};
  const offers = q.offers.slice().sort((a, b) => b.price - a.price);
  const sel = q.selected && q.offers.find(o => o.id === q.selected);
  const body = `<div class="page-head"><div class="wrap"><nav class="crumbs"><a href="/">홈</a> › <a href="/car/${q.modelSlug}/${q.genId}/${q.year}">${esc(q.genName)} ${q.year}</a> › 가격확정 진행상황</nav>
<h1>${esc(q.genName)} <span class="gold">${q.year}년식</span> 가격확정 진행상황</h1><p>요청일 ${fmtDate(q.createdAt)} · 이 페이지 주소를 저장해 두면 언제든 진행상황을 볼 수 있습니다.</p></div></div>
<div class="wrap qstatus">${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}
${stepper(q)}
<section class="card"><h2>확정 매입가 <small>${offers.length}/${q.targets.length}곳</small></h2>
${offers.length ? offers.map((o, i) => { const u = exp(o.userId); const isSel = q.selected === o.id; return `<div class="offer ${isSel ? 'sel' : ''} ${i === 0 ? 'best' : ''}"><div class="offer-l"><b>${esc(u.company || u.name || '수출업자')}</b><span class="offer-price">${won(o.price)}<small>만원</small></span>${o.comment ? `<p>${nl(o.comment)}</p>` : ''}<small class="muted">${fmtDate(o.createdAt)} 제시 · ${o.validDays || 3}일간 유효</small></div>
<div class="offer-r">${isSel ? `<span class="tag">선택한 업체</span><a class="btn btn-call" href="tel:${esc((u.phone || '').replace(/[^0-9+]/g, ''))}">📞 ${esc(u.phone || '')}</a>` : !q.selected && q.status === 'open' ? `<form method="post" action="/quote/${q.token}/select" data-confirm="이 업체를 선택할까요? 선택하면 서로 연락처가 공개됩니다."><input type="hidden" name="offer" value="${o.id}"><button class="btn btn-gold">이 업체 선택</button></form>` : ''}</div></div>`; }).join('') : `<p class="muted">수출업자에게 전달되었습니다. 확정 매입가가 도착하면 여기에 표시됩니다.</p>`}
</section>
${sel && q.status !== 'done' ? `<section class="card"><h2>거래 진행</h2><p>선택한 업체가 연락드립니다. 직접 전화하셔도 됩니다. 차량을 넘기기 전에 <a href="/scam">수출사기 예방 체크리스트</a>를 꼭 확인하세요.</p><form method="post" action="/quote/${q.token}/done" data-confirm="거래를 완료 처리할까요?"><button class="btn btn-dark">거래 완료</button></form></section>` : ''}
${require('./deals').sellerBlock(q, esc)}
<section class="card"><h2>보낸 차량 정보</h2>${vehicleInfo(q, true)}</section>
${q.status === 'open' && !q.selected ? `<form method="post" action="/quote/${q.token}/cancel" data-confirm="요청을 취소할까요?" class="center"><button class="link-btn">요청 취소</button></form>` : ''}
</div>`;
  return layout({ title: '가격확정 진행상황 | 오토가이드', path: '/quote', body, user, noindex: true });
}

// ── 수출업자: 요청함 ──
function pendingCount(uid) { return list().filter(q => q.targets.includes(uid) && q.status === 'open' && !q.selected && !q.offers.some(o => o.userId === uid)).length; }
function inboxPage(user) {
  const mine = list().filter(q => q.targets.includes(user.id)).sort((a, b) => b.createdAt - a.createdAt);
  const label = q => { const o = q.offers.find(x => x.userId === user.id); if (q.status === 'cancel') return '<span class="st off">취소됨</span>'; if (q.selected) return q.offers.find(x => x.id === q.selected).userId === user.id ? '<span class="st on">선택됨!</span>' : '<span class="st off">다른 업체 선택</span>'; return o ? `<span class="st on">제시함 ${won(o.price)}</span>` : '<span class="st wait">제시 필요</span>'; };
  const body = `<div class="wrap my">${require('./deals').exporterBalanceBox(user)}<section class="card"><h1>가격확정 요청함</h1><p class="muted">내 광고 년식에 들어온 판매자 요청입니다. 사진과 정보를 보고 확정 매입가를 제시하세요. 판매자가 선택하면 연락처가 공개됩니다.</p>
${mine.length ? `<div class="qlist">${mine.map(q => `<a class="qitem" href="/my/quotes/${q.id}">${q.photos[0] ? `<img src="${q.photos[0]}" alt="">` : '<span class="noimg"></span>'}<div><b>${esc(q.genName)} ${q.year}년식</b><small>${Number(q.mileage).toLocaleString('ko-KR')}km · ${esc(q.accident)} · ${esc(q.region)}</small><small>${fmtDate(q.createdAt)}</small></div>${label(q)}</a>`).join('')}</div>` : '<p class="muted">아직 들어온 요청이 없습니다.</p>'}
</section><p><a href="/my">← 광고 접수로 돌아가기</a></p></div>`;
  return layout({ title: '가격확정 요청함 | 오토가이드', path: '/my/quotes', body, user, noindex: true });
}
function exporterView(q, user, msg) {
  const o = q.offers.find(x => x.userId === user.id);
  const chosen = q.selected && o && q.selected === o.id;
  const body = `<div class="wrap my">${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}<p><a href="/my/quotes">← 요청함</a></p>
<section class="card"><h1>${esc(q.genName)} ${q.year}년식 <small class="muted">${fmtDate(q.createdAt)} 요청</small></h1>${stepper(q, true)}${vehicleInfo(q, chosen)}</section>
${chosen ? `<section class="card qwin"><h2>🎉 판매자가 귀사를 선택했습니다</h2><p>판매자: <b>${esc(q.name)}</b> · <a class="btn btn-call" href="tel:${esc(q.phone.replace(/[^0-9+]/g, ''))}">📞 ${esc(q.phone)}</a></p><p class="muted">차량번호 전체: ${esc(q.carNo)}</p></section>${require('./deals').exporterDoneBlock(q, user)}` :
  q.selected ? '<section class="card"><p class="muted">판매자가 다른 업체를 선택했습니다.</p></section>' :
  q.status !== 'open' ? '<section class="card"><p class="muted">종료된 요청입니다.</p></section>' :
  `${require('./deals').exporterBalanceBox(user)}<section class="card"><h2>${o ? '확정 매입가 수정' : '확정 매입가 제시'}</h2><form method="post" action="/my/quotes/${q.id}/offer" class="form">
<label>확정 매입가 (만원)<input name="price" type="number" inputmode="numeric" min="0" required value="${o ? o.price : ''}" placeholder="예: 280"></label>
<label>유효기간<select name="validDays">${[1, 3, 7].map(d => `<option value="${d}" ${(o ? o.validDays : 3) === d ? 'selected' : ''}>${d}일</option>`).join('')}</select></label>
<label>판매자에게 한마디 <small>(선택)</small><textarea name="comment" rows="3" placeholder="사진 기준 확정가, 현장 감가 없음 / 당일 입금 / 무료 탁송">${esc(o ? o.comment : '')}</textarea></label>
<button class="btn btn-gold btn-lg btn-block">${o ? '수정하기' : '확정 매입가 보내기'}</button></form></section>`}
</div>`;
  return layout({ title: '가격확정 요청 | 오토가이드', path: '/my/quotes', body, user, noindex: true });
}

// ── 처리 ──
async function create(b, user, ip) {
  const m = db.model(String(b.modelId || '')); const g = db.genOf(m, String(b.genId || '')); const year = Number(b.year);
  if (!m || !g || !g.years.includes(year)) return { error: '차종 정보가 올바르지 않습니다.' };
  const s = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
  if (!s(b.name) || !s(b.phone) || !s(b.carNo) || !s(b.region) || !b.mileage) return { error: '필수 항목을 입력하세요.' };
  if (b.agree !== '1' || b.agree2 !== '1') return { error: '개인정보 수집·이용 및 제3자 제공에 동의해 주세요.' };
  const imgs = (Array.isArray(b.photos) ? b.photos : []).slice(0, 10);
  if (!imgs.length) return { error: '사진을 1장 이상 올려주세요.' };
  const ads = db.adsFor(m.id, g.id, year);
  const targets = [...new Set(ads.filter(a => a.userId).map(a => a.userId))];
  const id = db.id(); const token = crypto.randomBytes(12).toString('base64url');
  const photos = [];
  for (const d of imgs) {
    const mm = String(d).match(/^data:image\/(jpeg|png|webp);base64,(.+)$/); if (!mm) continue;
    const buf = Buffer.from(mm[2], 'base64'); if (buf.length > 4 * 1024 * 1024) continue;
    const name = `${id}-${crypto.randomBytes(8).toString('hex')}.${mm[1] === 'jpeg' ? 'jpg' : mm[1]}`;
    fs.writeFileSync(path.join(QDIR, name), buf); photos.push('/uploads/q/' + name);
  }
  if (!photos.length) return { error: '사진 형식이 올바르지 않습니다.' };
  const opts = [].concat(b.options || []).filter(o => OPTIONS.includes(o));
  const q = {
    id, token, modelId: m.id, modelSlug: m.slug, genId: g.id, genName: g.name, year,
    userId: user ? user.id : null, name: s(b.name, 40), phone: s(b.phone, 30), carNo: s(b.carNo, 20), mileage: Math.max(0, parseInt(b.mileage, 10) || 0),
    fuel: FUEL.includes(b.fuel) ? b.fuel : '', trans: TRANS.includes(b.trans) ? b.trans : '', accident: ACCIDENT.includes(b.accident) ? b.accident : '모름',
    options: opts, color: s(b.color, 20), region: s(b.region, 60), condition: s(b.condition, 1500), wish: Math.max(0, parseInt(b.wish, 10) || 0),
    ref: b._ref || '', partnerId: (require('./partners').byCode(b._ref) || {}).id || null, photos, targets, offers: [], selected: null, status: 'open', ip, consent: { collect: true, thirdParty: true, ver: '2026-11', at: Date.now() }, createdAt: Date.now(), updatedAt: Date.now(),
  };
  list().push(q); db.save();
  return { q };
}
function removeFiles(q) { for (const p of q.photos) { try { fs.unlinkSync(path.join(QDIR, path.basename(p))); } catch (e) {} } }

module.exports = { STEPS, yearBox, newPage, statusPage, inboxPage, exporterView, create, byToken, byId, list, pendingCount, stepOf, removeFiles, stepper };
