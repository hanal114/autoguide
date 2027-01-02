// 관리자 페이지 — 코딩 몰라도 클릭·입력만으로 관리
const fs = require('fs');
const path = require('path');
const db = require('./db');
const { layout, esc, won, fmtDate, CAT, MEMBER, INQ, INS, COUNTRIES } = require('./views');
const { TEXT_FIELDS } = require('./defaults');

const TABS = [['home', '대시보드'], ['cars', '차종·세대·년식'], ['ads', '광고 관리'], ['quotes', '가격확정 요청'], ['users', '회원 관리'], ['partners', '영업파트너'], ['deals', '거래수수료'], ['inq', '상담·신청'], ['scams', '수출사기 예방'], ['texts', '문구 수정'], ['settings', '사이트 설정·인증서']];

function shell(tab, inner, msg) {
  const body = `<div class="admin wrap"><div class="admin-head"><h1>관리자 페이지</h1><form method="post" action="/admin/logout" class="inline"><button class="link-btn">관리자 로그아웃</button></form></div>
<nav class="admin-tabs">${TABS.map(([k, n]) => `<a href="/admin?tab=${k}" class="${k === tab ? 'on' : ''}">${n}</a>`).join('')}</nav>
${db.get().settings.maintenance ? '<p class="alert"><b>준비중 모드 켜짐</b> — 지금 일반 방문자는 사이트에 들어올 수 없습니다. [사이트 설정·인증서] 탭에서 끌 수 있습니다.</p>' : ''}${msg ? `<p class="alert ok">${esc(msg)}</p>` : ''}${inner}</div>`;
  return layout({ title: '관리자 | 오토가이드', path: '/admin', body, noindex: true, bodyClass: 'page-admin' });
}

function loginPage(error, first) {
  const body = `<div class="auth wrap"><h1>관리자 로그인</h1>${error ? `<p class="alert">${esc(error)}</p>` : ''}
${first ? '<p class="alert ok">처음 접속입니다. 아래에 사용할 관리자 비밀번호를 정해 입력하세요 (8자 이상). 이 비밀번호가 앞으로 관리자 비밀번호가 됩니다.</p>' : ''}
<form method="post" action="/admin/login" class="form card"><label>관리자 비밀번호<input type="password" name="password" required minlength="${first ? 8 : 1}" autocomplete="current-password"></label><button class="btn btn-gold btn-block btn-lg">${first ? '비밀번호 정하고 들어가기' : '로그인'}</button></form></div>`;
  return layout({ title: '관리자 로그인', path: '/admin', body, noindex: true });
}

function page(tab, q, msg) {
  const d = db.get();
  if (tab === 'cars') return shell(tab, carsTab(q), msg);
  if (tab === 'ads') return shell(tab, adsTab(q), msg);
  if (tab === 'users') return shell(tab, usersTab(q), msg);
  if (tab === 'deals') return shell(tab, require('./deals').adminTab(require('./views'), q), msg);
  if (tab === 'partners') return shell(tab, require('./partners').adminTab(require('./views'), q), msg);
  if (tab === 'texts') return shell(tab, textsTab(), msg);
  if (tab === 'inq') return shell(tab, inqTab(), msg);
  if (tab === 'quotes') return shell(tab, quotesTab(), msg);
  if (tab === 'scams') return shell(tab, scamsTab(), msg);
  if (tab === 'settings') return shell(tab, settingsTab(), msg);
  const exp = d.users.filter(u => u.type === 'exporter');
  const pending = d.users.filter(u => u.status === 'pending');
  const totalYears = d.catalog.reduce((s, m) => s + m.generations.reduce((t, g) => t + g.years.length, 0), 0);
  const filled = new Set(db.activeAds().map(a => `${a.genId}|${a.year}`)).size;
  return shell('home', `<div class="stat-grid">
<div class="stat"><b>${db.activeAds().length}</b><span>노출중 광고</span></div>
<div class="stat"><b>${exp.length}</b><span>수출회원</span></div>
<div class="stat"><b>${d.users.length}</b><span>전체 회원</span></div>
<div class="stat"><b>${filled} / ${totalYears}</b><span>광고 채워진 년식 칸</span></div></div>
${(d.inquiries || []).filter(i => i.status === 'new').length ? `<p class="alert">새 상담·신청 ${(d.inquiries || []).filter(i => i.status === 'new').length}건 → <a href="/admin?tab=inq">상담·신청</a></p>` : ''}
${(d.pwResets || []).filter(r => r.status === 'new').length ? `<p class="alert">비밀번호 찾기 요청 ${(d.pwResets || []).filter(r => r.status === 'new').length}건 → <a href="/admin?tab=users">회원 관리</a></p>` : ''}
${pending.length ? `<p class="alert">승인 대기 수출회원 ${pending.length}명 → <a href="/admin?tab=users">회원 관리</a></p>` : ''}
<div class="card help"><h2>자주 하는 작업</h2><ul>
<li><b>차종 추가/삭제</b>: [차종·세대·년식] 탭 → 맨 아래 "새 차종 추가" 또는 차종 옆 삭제</li>
<li><b>년식 추가</b>: [차종·세대·년식] 탭 → 차종 펼치기 → 세대 옆 칸에 <code>2026</code> 또는 <code>2020-2026</code> 입력 후 추가</li>
<li><b>문장 바꾸기</b>: [문구 수정] 탭에서 고치고 저장 → 즉시 반영</li>
<li><b>벤처인증서·SNS 주소·네이버/구글 인증코드</b>: [사이트 설정·인증서] 탭</li>
<li><b>허위 광고 내리기</b>: [광고 관리] 탭 → 숨김 또는 삭제</li></ul></div>
<div class="card"><h2>최근 광고</h2>${adsTable(db.get().ads.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 10))}</div>`, msg);
}

function carsTab(q) {
  const cat = CAT[q.cat] ? q.cat : 'domestic';
  const models = db.get().catalog.filter(m => m.category === cat).sort((a, b) => a.order - b.order);
  const catOpts = sel => Object.entries(CAT).map(([k, c]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${c.name}</option>`).join('');
  return `<div class="sub-tabs">${Object.entries(CAT).map(([k, c]) => `<a href="/admin?tab=cars&cat=${k}" class="${k === cat ? 'on' : ''}">${c.name} (${db.get().catalog.filter(m => m.category === k).length})</a>`).join('')}</div>
<p class="muted">차종을 눌러 펼치면 세대와 년식을 수정할 수 있습니다. 년식 칩의 ✕를 누르면 그 년식이 삭제됩니다.</p>
${models.map(m => `<details class="car-admin" ${q.open === m.id ? 'open' : ''}><summary><b>${esc(m.name)}</b> <span class="muted">${esc(m.maker)} · ${m.generations.length}세대 · 주소 /car/${esc(m.slug)}</span></summary>
<form method="post" action="/admin/do" class="row-form"><input type="hidden" name="do" value="model_update"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="back" value="cars&cat=${cat}&open=${esc(m.id)}">
<label>차종명<input name="name" value="${esc(m.name)}" required></label><label>제조사<input name="maker" value="${esc(m.maker)}" required></label>
<label>분류<select name="category">${catOpts(m.category)}</select></label><label>순서<input name="order" type="number" value="${m.order}" class="w80"></label>
<button class="btn btn-sm">저장</button></form>
${m.generations.map(g => `<div class="gen-admin">
<form method="post" action="/admin/do" class="row-form"><input type="hidden" name="do" value="gen_update"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="gen" value="${esc(g.id)}"><input type="hidden" name="back" value="cars&cat=${cat}&open=${esc(m.id)}">
<label>세대명<input name="name" value="${esc(g.name)}" required></label><button class="btn btn-sm">이름 저장</button></form>
<div class="year-chips">${g.years.map(y => `<form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="year_del"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="gen" value="${esc(g.id)}"><input type="hidden" name="year" value="${y}"><input type="hidden" name="back" value="cars&cat=${cat}&open=${esc(m.id)}"><button class="ychip" title="${y}년식 삭제">${y} ✕</button></form>`).join('')}</div>
<form method="post" action="/admin/do" class="row-form"><input type="hidden" name="do" value="year_add"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="gen" value="${esc(g.id)}"><input type="hidden" name="back" value="cars&cat=${cat}&open=${esc(m.id)}">
<input name="years" placeholder="년식 추가: 2026 또는 2020-2026" required><button class="btn btn-sm">년식 추가</button></form>
<form method="post" action="/admin/do" class="inline" data-confirm="'${esc(g.name)}' 세대를 삭제할까요? (이 세대의 광고도 함께 숨겨집니다)"><input type="hidden" name="do" value="gen_del"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="gen" value="${esc(g.id)}"><input type="hidden" name="back" value="cars&cat=${cat}&open=${esc(m.id)}"><button class="btn btn-xs btn-danger">세대 삭제</button></form>
</div>`).join('')}
<form method="post" action="/admin/do" class="row-form add-gen"><input type="hidden" name="do" value="gen_add"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="back" value="cars&cat=${cat}&open=${esc(m.id)}">
<b>세대 추가</b><label>세대명<input name="name" required placeholder="예: 아반떼 (CN8)"></label><label>시작 년식<input name="from" type="number" required class="w80" value="${new Date().getFullYear()}"></label><label>끝 년식<input name="to" type="number" required class="w80" value="${new Date().getFullYear()}"></label><button class="btn btn-sm btn-gold">세대 추가</button></form>
<form method="post" action="/admin/do" class="inline" data-confirm="'${esc(m.name)}' 차종 전체를 삭제할까요?"><input type="hidden" name="do" value="model_del"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="back" value="cars&cat=${cat}"><button class="btn btn-sm btn-danger">차종 삭제</button></form>
</details>`).join('')}
<div class="card"><h2>새 차종 추가</h2><form method="post" action="/admin/do" class="row-form"><input type="hidden" name="do" value="model_add"><input type="hidden" name="back" value="cars&cat=${cat}">
<label>분류<select name="category">${catOpts(cat)}</select></label><label>제조사<input name="maker" required placeholder="현대"></label><label>차종명<input name="name" required placeholder="캐스퍼"></label><label>주소(영문)<input name="slug" required pattern="[a-z0-9-]+" placeholder="casper"></label>
<label>첫 세대명<input name="gname" required placeholder="캐스퍼 (AX1)"></label><label>시작 년식<input name="from" type="number" required class="w80" value="2021"></label><label>끝 년식<input name="to" type="number" required class="w80" value="${new Date().getFullYear()}"></label>
<button class="btn btn-gold">차종 추가</button></form></div>`;
}

function adsTable(ads, withActions = true) {
  if (!ads.length) return '<p class="muted">광고가 없습니다.</p>';
  return `<div class="table-wrap"><table class="tbl"><thead><tr><th>차량</th><th>매입가</th><th>업체 / 연락처</th><th>상태</th><th>전화클릭</th><th>등록 / 노출 기한</th>${withActions ? '<th></th>' : ''}</tr></thead><tbody>${ads.map(a => {
    const m = db.model(a.modelId); const g = db.genOf(m, a.genId);
    return `<tr><td>${m && g ? `<a href="/car/${m.slug}/${g.id}/${a.year}" target="_blank">${esc(g.name)} ${a.year}</a>` : '(삭제된 차종)'}${a.sample ? ' <em class="sample">샘플</em>' : ''}${a.src ? ` <em class="sample">🌐 ${esc(a.src.lang.toUpperCase())}${a.src.full ? '' : ' 번역대기'}</em>` : ''}</td><td><b>${won(a.price)}</b></td><td>${esc(a.company)}<br><small>${esc(a.contact)}</small></td><td>${a.status !== 'active' ? '<span class="st off">숨김</span>' : db.isExpired(a) ? '<span class="st off">기간 만료</span>' : '<span class="st on">노출</span>'}</td><td>${a.views || 0}</td><td>${fmtDate(a.createdAt)}<br><small>${a.expiresAt ? '~' + fmtDate(a.expiresAt) : '기한 없음'}</small></td>
${withActions ? `<td class="acts"><form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="ad_toggle"><input type="hidden" name="id" value="${esc(a.id)}"><input type="hidden" name="back" value="ads"><button class="btn btn-xs btn-ghost">${a.status === 'active' ? '숨김' : '노출'}</button></form><form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="ad_extend"><input type="hidden" name="id" value="${esc(a.id)}"><input type="hidden" name="back" value="ads"><button class="btn btn-xs btn-ghost" title="오늘부터 노출 기간만큼 연장">연장</button></form><form method="post" action="/admin/do" class="inline" data-confirm="광고를 삭제할까요?"><input type="hidden" name="do" value="ad_del"><input type="hidden" name="id" value="${esc(a.id)}"><input type="hidden" name="back" value="ads"><button class="btn btn-xs btn-danger">삭제</button></form></td>` : ''}</tr>`;
  }).join('')}</tbody></table></div>`;
}

function adsTab(q) {
  const showRef = q.ref === '1';
  const refN = db.get().ads.filter(a => a.sample).length;
  let ads = db.get().ads.filter(a => !!a.sample === showRef).sort((a, b) => b.createdAt - a.createdAt);
  const s = (q.s || '').trim();
  if (s) ads = ads.filter(a => { const m = db.model(a.modelId); return [a.company, a.contact, m && m.name, a.year].join(' ').includes(s); });
  return `<form method="get" action="/admin" class="row-form"><input type="hidden" name="tab" value="ads">${showRef ? '<input type="hidden" name="ref" value="1">' : ''}<input name="s" value="${esc(s)}" placeholder="업체명·연락처·차종 검색"><button class="btn btn-sm">검색</button></form>
<div class="sub-tabs"><a href="/admin?tab=ads" class="${showRef ? '' : 'on'}">수출업자 광고 (${db.get().ads.filter(a => !a.sample).length})</a><a href="/admin?tab=ads&ref=1" class="${showRef ? 'on' : ''}">참고 시세 (${refN})</a></div>
${showRef ? `<div class="card"><p class="muted">참고 시세는 모든 차종·년식 칸에 자동으로 채운 수출 매입 참고가입니다. 사이트에는 '참고 시세'로 표시되고 전화번호는 나오지 않습니다. 같은 칸에 실제 수출업자 광고가 올라오면 그 칸의 참고 시세는 자동으로 숨겨집니다.</p>
<form method="post" action="/admin/do" class="inline" data-confirm="참고 시세를 처음 값으로 다시 만들까요? (직접 고친 참고 시세는 사라집니다)"><input type="hidden" name="do" value="ref_reseed"><input type="hidden" name="back" value="ads&ref=1"><button class="btn btn-sm">참고 시세 다시 만들기</button></form>
<form method="post" action="/admin/do" class="inline" data-confirm="참고 시세를 모두 삭제할까요?"><input type="hidden" name="do" value="ref_clear"><input type="hidden" name="back" value="ads&ref=1"><button class="btn btn-sm btn-danger">참고 시세 전체 삭제</button></form></div>` : ''}
<p class="muted">총 ${ads.length}건</p>${adsTable(ads.slice(0, showRef && !s ? 300 : ads.length))}${showRef && !s && ads.length > 300 ? '<p class="muted">처음 300건만 표시합니다. 위 검색창으로 차종을 찾으세요.</p>' : ''}`;
}

function usersTab(q) {
  let users = db.get().users.slice().sort((a, b) => b.createdAt - a.createdAt);
  if (q.type && MEMBER[q.type]) users = users.filter(u => u.type === q.type);
  const resets = (db.get().pwResets || []).filter(r => r.status === 'new').map(r => ({ r, u: db.user(r.userId) })).filter(x => x.u);
  const resetBox = resets.length ? `<div class="card reset-box"><h2>비밀번호 찾기 요청 ${resets.length}건</h2><p class="muted">회원이 아이디·이름·연락처를 맞게 입력한 요청입니다. 회원 연락처로 전화해 본인인지 확인한 뒤 [임시 비밀번호 발급]을 누르고, 화면 위에 나오는 임시 비밀번호를 알려 주세요. 회원은 로그인하면 새 비밀번호로 바꾸게 됩니다.</p>
<div class="table-wrap"><table class="tbl"><thead><tr><th>아이디</th><th>이름 / 상호</th><th>연락처</th><th>요청일</th><th></th></tr></thead><tbody>${resets.map(({ r, u }) => `<tr><td>${esc(u.loginId)}</td><td>${esc(u.name)}<br><small>${esc(u.company || '')}</small></td><td><a href="tel:${esc(u.phone)}">${esc(u.phone)}</a></td><td>${fmtDate(r.createdAt)}</td>
<td class="acts"><form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="pw_temp"><input type="hidden" name="id" value="${esc(r.id)}"><input type="hidden" name="back" value="users"><button class="btn btn-xs btn-gold">임시 비밀번호 발급</button></form><form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="pw_reset_del"><input type="hidden" name="id" value="${esc(r.id)}"><input type="hidden" name="back" value="users"><button class="btn btn-xs btn-ghost">요청 삭제</button></form></td></tr>`).join('')}</tbody></table></div></div>` : '';
  return `${resetBox}<div class="sub-tabs"><a href="/admin?tab=users" class="${!q.type ? 'on' : ''}">전체</a>${Object.entries(MEMBER).map(([k, n]) => `<a href="/admin?tab=users&type=${k}" class="${q.type === k ? 'on' : ''}">${n} (${db.get().users.filter(u => u.type === k).length})</a>`).join('')}</div>
${users.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>아이디</th><th>이름 / 상호</th><th>연락처</th><th>구분</th><th>상태</th><th>가입일</th><th></th></tr></thead><tbody>${users.map(u => `<tr><td>${esc(u.loginId)}</td><td>${esc(u.name)}<br><small>${esc(u.company || '')} ${esc(u.bizNo || '')}</small></td><td>${esc(u.phone)}${u.country && u.country !== 'KR' ? `<br><small>🌐 ${esc(COUNTRIES[u.country] || u.country)}</small>` : ''}</td>
<td><form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="user_type"><input type="hidden" name="id" value="${esc(u.id)}"><input type="hidden" name="back" value="users"><select name="type" onchange="this.form.submit()">${Object.entries(MEMBER).map(([k, n]) => `<option value="${k}" ${u.type === k ? 'selected' : ''}>${n}</option>`).join('')}</select></form></td>
<td>${u.status === 'active' ? '<span class="st on">정상</span>' : u.status === 'pending' ? '<span class="st wait">승인대기</span>' : '<span class="st off">정지</span>'}</td><td>${fmtDate(u.createdAt)}</td>
<td class="acts">${u.status !== 'active' ? `<form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="user_status"><input type="hidden" name="status" value="active"><input type="hidden" name="id" value="${esc(u.id)}"><input type="hidden" name="back" value="users"><button class="btn btn-xs btn-gold">승인/해제</button></form>` : `<form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="user_status"><input type="hidden" name="status" value="blocked"><input type="hidden" name="id" value="${esc(u.id)}"><input type="hidden" name="back" value="users"><button class="btn btn-xs btn-ghost">정지</button></form>`}
${u.type === 'exporter' ? `<form method="post" action="/admin/do" class="inline" title="입금 확인 후 쿠폰 지급"><input type="hidden" name="do" value="user_coupon"><input type="hidden" name="id" value="${esc(u.id)}"><input type="hidden" name="back" value="users"><input name="ads" type="number" min="1" class="w60" value="${esc(String(db.get().settings.couponAds || 10))}" title="광고 건수">건 <input name="days" type="number" min="1" class="w60" value="${esc(String(db.get().settings.couponDays || 30))}" title="기간(일)">일 <select name="mode"><option value="new">새 쿠폰</option><option value="extend">기간 연장</option></select><button class="btn btn-xs btn-ghost">쿠폰 지급</button>${u.coupon ? `<small class="muted"> 현재 ${u.coupon.used || 0}/${u.coupon.ads}건 · ~${fmtDate(u.coupon.until)}${u.coupon.until < Date.now() ? ' (만료)' : ''}</small>` : ''}</form>` : ''}
<form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="user_pw"><input type="hidden" name="id" value="${esc(u.id)}"><input type="hidden" name="back" value="users"><input name="pw" placeholder="새 비번" class="w80" minlength="6" required><button class="btn btn-xs btn-ghost">비번변경</button></form>
<form method="post" action="/admin/do" class="inline" data-confirm="회원과 그 회원의 광고를 모두 삭제할까요?"><input type="hidden" name="do" value="user_del"><input type="hidden" name="id" value="${esc(u.id)}"><input type="hidden" name="back" value="users"><button class="btn btn-xs btn-danger">삭제</button></form></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">회원이 없습니다.</p>'}`;
}

function quotesTab() {
  const list = (db.get().quotes || []).slice().sort((a, b) => b.createdAt - a.createdAt);
  if (!list.length) return '<p class="muted">아직 가격확정 요청이 없습니다.</p>';
  const st = q => q.status === 'cancel' ? '<span class="st off">취소</span>' : q.status === 'done' ? '<span class="st on">거래완료</span>' : q.selected ? '<span class="st on">업체 선택</span>' : q.offers.length ? '<span class="st wait">제시 중</span>' : '<span class="st wait">전달됨</span>';
  return `<p class="muted">판매자가 보낸 요청과 수출업자들이 제시한 확정 매입가입니다. [보기]를 누르면 판매자 진행 화면이 열립니다.</p><div class="table-wrap"><table class="tbl"><thead><tr><th>차량</th><th>판매자</th><th>사진</th><th>제시</th><th>최고가</th><th>상태</th><th>요청일</th><th></th></tr></thead><tbody>${list.map(q => `<tr><td>${esc(q.genName)} ${q.year}<br><small>${Number(q.mileage).toLocaleString('ko-KR')}km · ${esc(q.region)}</small></td><td>${esc(q.name)}<br><small>${esc(q.phone)}</small></td><td>${q.photos.length}장</td><td>${q.targets.length ? `${q.offers.length}/${q.targets.length}` : '<span class="st wait">직접 연결 필요</span>'}</td><td>${q.offers.length ? won(Math.max(...q.offers.map(o => o.price))) : '-'}</td><td>${st(q)}</td><td>${fmtDate(q.createdAt)}</td>
<td class="acts"><a class="btn btn-xs btn-ghost" href="/quote/${q.token}" target="_blank">보기</a><form method="post" action="/admin/do" class="inline" data-confirm="요청과 사진을 삭제할까요?"><input type="hidden" name="do" value="quote_del"><input type="hidden" name="id" value="${esc(q.id)}"><input type="hidden" name="back" value="quotes"><button class="btn btn-xs btn-danger">삭제</button></form></td></tr>`).join('')}</tbody></table></div>`;
}

function scamsTab() {
  const list = db.get().scams || require('./scams').DEFAULT_SCAMS;
  const f = (c, k, label, ta) => `<label class="lbl">${label}${ta ? `<textarea name="${k}" rows="3">${esc(c[k] || '')}</textarea>` : `<input name="${k}" value="${esc(c[k] || '')}">`}</label>`;
  const form = (c, isNew) => `<form method="post" action="/admin/do" class="card"><input type="hidden" name="do" value="${isNew ? 'scam_add' : 'scam_save'}"><input type="hidden" name="id" value="${esc(c.id || '')}"><input type="hidden" name="back" value="scams">
${isNew ? '<h3>새 사례 추가</h3>' : ''}<div class="two">${f(c, 'tag', '분류 (짧게)')}${f(c, 'title', '제목')}</div>${f(c, 'how', '이렇게 당합니다', 1)}${f(c, 'tip', '이렇게 막으세요', 1)}
<div class="two">${f(c, 'source', '출처 이름')}${f(c, 'url', '출처 링크')}</div>${f(c, 'video', '유튜브 영상 링크 (선택)')}
<button class="btn btn-sm btn-gold">${isNew ? '추가' : '저장'}</button></form>${isNew ? '' : `<form method="post" action="/admin/do" class="inline" data-confirm="이 사례를 삭제할까요?"><input type="hidden" name="do" value="scam_del"><input type="hidden" name="id" value="${esc(c.id)}"><input type="hidden" name="back" value="scams"><button class="btn btn-xs btn-danger">위 사례 삭제</button></form>`}`;
  return `<p class="muted">사이트의 [수출사기 예방] 페이지에 보이는 사례입니다. 고치고 [저장]을 누르면 바로 반영됩니다. 유튜브에서 좋은 영상을 찾으면 링크를 넣어주세요.</p>
${list.map((c, i) => `<details class="car-admin"><summary><b>${i + 1}. ${esc(c.title)}</b> <span class="muted">${esc(c.tag)}</span></summary>${form(c)}</details>`).join('')}
${form({}, true)}`;
}

function inqTab() {
  const list = (db.get().inquiries || []).slice().sort((a, b) => b.createdAt - a.createdAt);
  if (!list.length) return '<p class="muted">접수된 상담·신청이 없습니다.</p>';
  return `<div class="table-wrap"><table class="tbl"><thead><tr><th>구분</th><th>이름 / 연락처</th><th>차량</th><th>내용</th><th>접수일</th><th>상태</th><th></th></tr></thead><tbody>${list.map(i => `<tr><td><b>${esc((INQ[i.type] || INS[i.type] || ['기타'])[0])}</b></td><td>${esc(i.name)}<br><a href="tel:${esc(i.phone)}">${esc(i.phone)}</a></td><td>${esc(i.car)}${i.kind ? `<br><span class="st wait">${esc(i.kind)}</span>` : ''}${i.email ? `<br><a href="mailto:${esc(i.email)}">${esc(i.email)}</a>` : ''}</td><td style="max-width:360px;white-space:pre-wrap">${esc(i.content)}${(i.photos || []).length ? `<div class="qphotos">${i.photos.map(ph => `<a href="${esc(ph)}" target="_blank" rel="noopener"><img src="${esc(ph)}" alt="" loading="lazy" style="width:64px;height:64px;object-fit:cover;border-radius:6px;margin:4px 4px 0 0"></a>`).join('')}</div>` : ''}</td><td>${fmtDate(i.createdAt)}</td><td>${i.status === 'new' ? '<span class="st wait">새 접수</span>' : '<span class="st on">처리완료</span>'}</td>
<td class="acts"><form method="post" action="/admin/do" class="inline"><input type="hidden" name="do" value="inq_done"><input type="hidden" name="id" value="${esc(i.id)}"><input type="hidden" name="back" value="inq"><button class="btn btn-xs btn-ghost">${i.status === 'new' ? '처리완료' : '되돌리기'}</button></form><form method="post" action="/admin/do" class="inline" data-confirm="삭제할까요?"><input type="hidden" name="do" value="inq_del"><input type="hidden" name="id" value="${esc(i.id)}"><input type="hidden" name="back" value="inq"><button class="btn btn-xs btn-danger">삭제</button></form></td></tr>`).join('')}</tbody></table></div>`;
}

function textsTab() {
  const t = db.get().texts;
  return `<form method="post" action="/admin/do" class="texts-form"><input type="hidden" name="do" value="texts"><input type="hidden" name="back" value="texts">
<p class="muted">고치고 싶은 문장을 수정한 뒤 맨 아래 [저장]을 누르면 사이트에 바로 반영됩니다. 칸을 비우면 기본 문장으로 돌아갑니다.</p>
${TEXT_FIELDS.map(([group, fields]) => `<fieldset class="card"><legend>${esc(group)}</legend>${fields.map(([k, label, def]) => { const v = t[k] != null ? t[k] : def; const long = def.length > 40 || def.includes('\n'); return `<label class="lbl">${esc(label)}${long ? `<textarea name="t_${k}" rows="${Math.min(10, Math.max(2, v.split('\n').length + 1))}">${esc(v)}</textarea>` : `<input name="t_${k}" value="${esc(v)}">`}</label>`; }).join('')}</fieldset>`).join('')}
<div class="submit-bar"><span>수정 후 저장을 누르세요</span><button class="btn btn-gold btn-lg">저장</button></div></form>`;
}

function settingsTab() {
  const s = db.get().settings;
  const f = (k, label, ph = '', type = 'text') => `<label class="lbl">${label}<input type="${type}" name="s_${k}" value="${esc(s[k] || '')}" placeholder="${esc(ph)}"></label>`;
  return `<form method="post" action="/admin/do" class="texts-form" id="settingsForm"><input type="hidden" name="do" value="settings"><input type="hidden" name="back" value="settings">
<fieldset class="card"><legend>벤처기업 인증서</legend>
${s.ventureCert ? `<p><img src="${esc(s.ventureCert)}" alt="벤처인증서" class="cert-preview"></p>` : '<p class="muted">아직 인증서가 없습니다. 사진(JPG/PNG)을 올려주세요. PDF는 캡처해서 이미지로 올리면 됩니다.</p>'}
<label class="lbl">인증서 이미지 올리기<input type="file" id="certFile" accept="image/*"></label><input type="hidden" name="certData" id="certData">
<p class="muted" id="certInfo"></p>
${f('ventureNo', '벤처확인번호', '예: 20260101234')}${f('ventureUntil', '유효기간', '예: 2026.01.01 ~ 2029.12.31')}</fieldset>
<fieldset class="card"><legend>하단 바로가기 버튼 주소</legend>${f('linkBlog', '네이버 블로그 주소', 'https://blog.naver.com/아이디')}${f('linkInstagram', '인스타그램 주소', 'https://www.instagram.com/아이디')}${f('linkYoutube', '유튜브 주소', 'https://www.youtube.com/@채널')}${f('linkNews', '뉴스 주소', '기사 링크 또는 네이버 뉴스 검색 링크')}</fieldset>
<fieldset class="card"><legend>검색 최적화 (네이버·구글·AI)</legend>
${f('seoTitle', '사이트 제목 (검색결과 제목)')}<label class="lbl">사이트 설명 (검색결과 설명, 80~150자 권장)<textarea name="s_seoDescription" rows="3">${esc(s.seoDescription)}</textarea></label>${f('seoKeywords', '키워드 (쉼표로 구분)')}
${f('naverVerify', '네이버 서치어드바이저 인증코드', 'content="..." 안의 값만')}${f('googleVerify', '구글 서치콘솔 인증코드', 'content="..." 안의 값만')}
${f('siteUrl', '사이트 주소', 'https://autoguide.co.kr')}
<p class="muted">사이트맵 주소: <a href="/sitemap.xml" target="_blank">/sitemap.xml</a> · AI 안내문: <a href="/llms.txt" target="_blank">/llms.txt</a> — 네이버 서치어드바이저와 구글 서치콘솔에 사이트맵 주소를 제출하세요.</p></fieldset>
<fieldset class="card"><legend>자동 번역 (외국어 광고 → 한국어)</legend>
<p class="muted">외국인 수출회원이 영어·러시아어·아랍어로 광고를 올리면 한국어로 자동 번역됩니다. 조건 버튼(칩) 문장은 키 없이도 번역되고, 직접 쓴 문장까지 번역하려면 Google 번역 API 키를 넣어주세요. (Google Cloud → Cloud Translation API → API 키 발급, 매월 50만 자 무료)</p>
${f('translateKey', 'Google 번역 API 키', 'AIza...')}<p class="muted">현재 상태: ${s.translateKey || process.env.GOOGLE_TRANSLATE_KEY ? '✅ 자동 번역 켜짐' : '⚠️ 키 없음 — 칩 문장만 번역됩니다'}</p></fieldset>
<fieldset class="card"><legend>광고 노출 기간 · 광고 상품</legend>
<label class="lbl">광고 노출 기간 (일)<input type="number" name="s_adDays" min="1" max="3650" value="${esc(String(s.adDays || 30))}"></label>
<p class="muted">수출업자가 등록·갱신한 날부터 이 기간 동안 노출됩니다. 수출업자가 [갱신·연장]을 누르면 다시 이 기간만큼 연장되고, 기간이 지나면 자동으로 사이트에서 내려갑니다(삭제되지는 않음). 바꾸면 이후 등록·갱신분부터 적용됩니다.</p>
<label class="check"><input type="checkbox" name="s_billingOn" value="1" ${s.billingOn ? 'checked' : ''}> 유료화 켜기 (쿠폰제)</label>
<p class="muted">꺼져 있는 동안에는 사이트 어디에도 광고비·쿠폰 이야기가 나오지 않고 누구나 무제한 등록합니다. 켜면 [회원 관리]에서 쿠폰을 지급받은 수출업자만 쿠폰 건수만큼 등록할 수 있고, 광고는 쿠폰 기간이 끝나면 내려갑니다(재입금 후 쿠폰을 다시 지급하면 연장).</p>
<label class="lbl">쿠폰 기본 가격 (원)<input type="number" name="s_couponPrice" min="0" value="${esc(String(s.couponPrice || 100000))}"></label>
<label class="lbl">쿠폰 1장당 광고 건수<input type="number" name="s_couponAds" min="1" value="${esc(String(s.couponAds || 10))}"></label>
<label class="lbl">쿠폰 기간 (일)<input type="number" name="s_couponDays" min="1" value="${esc(String(s.couponDays || 30))}"></label>
</fieldset>
<fieldset class="card"><legend>회사 정보 (하단 표시)</legend>${f('companyName', '상호')}${f('ceo', '대표자')}${f('bizNo', '사업자등록번호')}${f('address', '주소')}${f('phone', '고객센터 전화')}${f('email', '이메일')}</fieldset>
<fieldset class="card"><legend>사이트 운영</legend><label class="check"><input type="checkbox" name="s_maintenance" value="1" ${s.maintenance ? 'checked' : ''}> <b>준비중 모드</b> — 관리자 외에는 사이트에 들어올 수 없고 "서비스 준비중" 안내만 보입니다</label>
<label class="check"><input type="checkbox" name="s_showCar114" value="1" ${s.showCar114 ? 'checked' : ''}> <b>CAR114 제휴 카드 보이기</b> — 홈 화면 상담·신청 아래의 "반값 차수리 CAR114" 카드를 켜고 끕니다</label>
<label>관계자 입장 비밀번호 <small class="muted">(준비중 화면에서 이 번호를 넣으면 30일간 사이트를 볼 수 있습니다. 바꾸면 기존 입장도 모두 해제)</small><input name="s_staffPw" maxlength="100" value="${esc((s.staffPw && s.staffPw !== '3944') ? s.staffPw : '4430')}"></label>
<label>보험 비교견적 — 개인정보를 제공받는 곳 <small class="muted">(실제 제휴한 보험대리점 상호로 바꿔 주세요. 동의 문구에 그대로 표시됩니다)</small><input name="s_insPartner" maxlength="60" value="${esc(s.insPartner || '')}"></label>
<label>보험 비교견적 — 카드 아래 고지 문구 <small class="muted">(줄바꿈 그대로 표시, 비우면 숨김)</small><textarea name="s_insNotice1" rows="3" maxlength="2000">${esc(s.insNotice1 || '')}</textarea></label>
<label>보험 비교견적 — 신청서 아래 고지 문구 <small class="muted">(자동차보험·운전자보험 신청서 2곳 모두)</small><textarea name="s_insNotice2" rows="10" maxlength="4000">${esc(s.insNotice2 || '')}</textarea></label></fieldset>
<fieldset class="card"><legend>회원 설정</legend><label class="check"><input type="checkbox" name="s_requireApproval" value="1" ${s.requireApproval ? 'checked' : ''}> 수출회원 가입 시 관리자 승인 후 광고 등록 가능</label></fieldset>
<div class="submit-bar"><span>저장을 눌러야 반영됩니다</span><button class="btn btn-gold btn-lg">저장</button></div></form>
<div class="card"><h2>관리자 비밀번호 변경</h2><form method="post" action="/admin/do" class="row-form"><input type="hidden" name="do" value="admin_pw"><input type="hidden" name="back" value="settings"><input type="password" name="pw" minlength="8" required placeholder="새 비밀번호 8자 이상"><button class="btn btn-sm">변경</button></form></div>
<div class="card"><h2>데이터 백업</h2><p class="muted">모든 차종·광고·회원·문구 데이터를 파일로 내려받습니다. (매일 자동 백업도 됩니다)</p><a class="btn btn-sm" href="/admin/backup">백업 파일 받기</a></div>`;
}

// ── 관리 동작 처리 ──
function parseYears(str) {
  const out = new Set();
  for (const part of String(str).split(/[,\s]+/)) {
    const m = part.match(/^(\d{4})(?:[-~](\d{4}))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let y = Math.min(a, b); y <= Math.max(a, b) && y - Math.min(a, b) < 60; y++) if (y > 1950 && y < 2100) out.add(y);
  }
  return [...out];
}

function act(b) {
  const pr = require('./partners').act(b) || require('./deals').act(b); if (pr) return pr;
  const d = db.get();
  const m = b.id ? d.catalog.find(x => x.id === b.id) : null;
  const g = m && b.gen ? m.generations.find(x => x.id === b.gen) : null;
  switch (b.do) {
    case 'model_add': {
      const slug = String(b.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!slug || d.catalog.some(x => x.slug === slug)) return '이미 있는 주소(영문)이거나 올바르지 않습니다.';
      const years = parseYears(`${b.from}-${b.to}`);
      d.catalog.push({ id: slug, slug, category: CAT[b.category] ? b.category : 'domestic', maker: b.maker.trim(), name: b.name.trim(), order: d.catalog.length, generations: [{ id: `${slug}-g1`, name: b.gname.trim(), years }] });
      return `'${b.name}' 차종을 추가했습니다.`;
    }
    case 'model_update':
      if (!m) return '차종을 찾을 수 없습니다.';
      Object.assign(m, { name: b.name.trim(), maker: b.maker.trim(), category: CAT[b.category] ? b.category : m.category, order: Number(b.order) || 0 });
      return '저장했습니다.';
    case 'model_del':
      if (!m) return '차종을 찾을 수 없습니다.';
      d.catalog = d.catalog.filter(x => x !== m);
      d.ads.forEach(a => { if (a.modelId === m.id) a.status = 'hidden'; });
      return `'${m.name}' 차종을 삭제했습니다.`;
    case 'gen_add': {
      if (!m) return '차종을 찾을 수 없습니다.';
      let n = m.generations.length + 1; while (m.generations.some(x => x.id === `${m.id}-g${n}`)) n++;
      m.generations.push({ id: `${m.id}-g${n}`, name: b.name.trim(), years: parseYears(`${b.from}-${b.to}`) });
      return '세대를 추가했습니다.';
    }
    case 'gen_update': if (g) { g.name = b.name.trim(); return '저장했습니다.'; } return '세대를 찾을 수 없습니다.';
    case 'gen_del':
      if (!g) return '세대를 찾을 수 없습니다.';
      m.generations = m.generations.filter(x => x !== g);
      d.ads.forEach(a => { if (a.genId === g.id) a.status = 'hidden'; });
      return '세대를 삭제했습니다.';
    case 'year_add':
      if (!g) return '세대를 찾을 수 없습니다.';
      g.years = [...new Set([...g.years, ...parseYears(b.years)])].sort((x, y) => x - y);
      return '년식을 추가했습니다.';
    case 'year_del':
      if (!g) return '세대를 찾을 수 없습니다.';
      g.years = g.years.filter(y => y !== Number(b.year));
      return `${b.year}년식을 삭제했습니다.`;
    case 'ad_toggle': { const a = d.ads.find(x => x.id === b.id); if (a) a.status = a.status === 'active' ? 'hidden' : 'active'; return '변경했습니다.'; }
    case 'ad_del': d.ads = d.ads.filter(x => x.id !== b.id); return '광고를 삭제했습니다.';
    case 'user_type': { const u = db.user(b.id); if (u && MEMBER[b.type]) u.type = b.type; return '회원 구분을 변경했습니다.'; }
    case 'user_status': { const u = db.user(b.id); if (u) { u.status = b.status === 'active' ? 'active' : 'blocked'; if (u.type === 'partner' && !u.pcode) u.pcode = require('./partners').newCode(u); } d.ads.forEach(a => { if (a.userId === b.id && b.status !== 'active') a.status = 'hidden'; }); return '변경했습니다.'; }
    case 'ref_reseed': { d.settings.samplesOff = false; const n = require('./sampleprices').seed(d); return `참고 시세 ${n}건을 다시 만들었습니다.`; }
    case 'ref_clear': d.ads = d.ads.filter(a => !a.sample); d.settings.samplesOff = true; return '참고 시세를 모두 삭제했습니다.';
    case 'ad_extend': { const a = d.ads.find(x => x.id === b.id); if (!a) return '광고가 없습니다.'; a.expiresAt = Date.now() + db.adDays() * db.DAY; a.updatedAt = Date.now(); return `노출 기간을 ${db.adDays()}일 연장했습니다.`; }
    case 'user_coupon': {
      const u = db.user(b.id); if (!u) return '회원이 없습니다.';
      const ads = Math.max(1, parseInt(b.ads, 10) || d.settings.couponAds || 10);
      const days = Math.max(1, parseInt(b.days, 10) || d.settings.couponDays || 30);
      const base = u.coupon && u.coupon.until > Date.now() && b.mode === 'extend' ? u.coupon.until : Date.now();
      u.coupon = { ads, used: b.mode === 'extend' && u.coupon ? (u.coupon.used || 0) : 0, until: base + days * db.DAY, at: Date.now() };
      // 기존 광고도 쿠폰 기간까지 노출
      d.ads.forEach(a => { if (a.userId === u.id && a.status === 'active') a.expiresAt = u.coupon.until; });
      const pmsg = '';
      return `쿠폰을 지급했습니다: ${ads}건, ${fmtDate(u.coupon.until)}까지.${pmsg}`;
    }
    case 'pw_temp': {
      const r = (d.pwResets || []).find(x => x.id === b.id); const u = r && db.user(r.userId);
      if (!u) return '요청을 찾을 수 없습니다.';
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; const tmp = Array.from(require('crypto').randomBytes(8), x => A[x % A.length]).join('');
      u.pw = db.hashPw(tmp); u.mustChange = true; r.status = 'done'; r.doneAt = Date.now();
      return `임시 비밀번호: ${tmp}  →  ${u.name}(${u.loginId}) 회원 연락처 ${u.phone}로 알려 주세요. 이 번호는 다시 볼 수 없습니다.`;
    }
    case 'pw_reset_del': d.pwResets = (d.pwResets || []).filter(x => x.id !== b.id); return '요청을 삭제했습니다.';
    case 'user_pw': { const u = db.user(b.id); if (u && b.pw && b.pw.length >= 6) { u.pw = db.hashPw(b.pw); return '비밀번호를 변경했습니다.'; } return '6자 이상 입력하세요.'; }
    case 'user_del': d.users = d.users.filter(u => u.id !== b.id); d.ads = d.ads.filter(a => a.userId !== b.id); return '회원을 삭제했습니다.';
    case 'texts':
      for (const [, fields] of TEXT_FIELDS) for (const [k, , def] of fields) if (b['t_' + k] != null) d.texts[k] = String(b['t_' + k]).replace(/\r\n/g, '\n').trim() || def;
      return '문구를 저장했습니다. 사이트에 바로 반영됩니다.';
    case 'settings': {
      const keys = ['translateKey', 'ventureNo', 'ventureUntil', 'linkBlog', 'linkInstagram', 'linkYoutube', 'linkNews', 'seoTitle', 'seoDescription', 'seoKeywords', 'naverVerify', 'googleVerify', 'siteUrl', 'companyName', 'ceo', 'bizNo', 'address', 'phone', 'email'];
      for (const k of keys) if (b['s_' + k] != null) d.settings[k] = String(b['s_' + k]).trim();
      // 인증코드에 태그 전체를 붙여넣어도 값만 추출
      for (const k of ['naverVerify', 'googleVerify']) { const mm = d.settings[k].match(/content="([^"]+)"/); if (mm) d.settings[k] = mm[1]; }
      d.settings.requireApproval = b.s_requireApproval === '1';
      d.settings.maintenance = b.s_maintenance === '1';
      d.settings.showCar114 = b.s_showCar114 === '1';
      if (b.s_staffPw != null) d.settings.staffPw = String(b.s_staffPw).trim().slice(0, 100) || '4430';
      if (b.s_insPartner != null) d.settings.insPartner = String(b.s_insPartner).trim().slice(0, 60) || '(주)엠금융서비스';
      if (b.s_insNotice1 != null) d.settings.insNotice1 = String(b.s_insNotice1).replace(/\r/g, '').trim().slice(0, 2000);
      if (b.s_insNotice2 != null) d.settings.insNotice2 = String(b.s_insNotice2).replace(/\r/g, '').trim().slice(0, 4000);
      if (b.s_adDays != null) d.settings.adDays = Math.max(1, Math.min(3650, parseInt(b.s_adDays, 10) || 30));
      d.settings.billingOn = b.s_billingOn === '1';
      for (const k of ['couponPrice', 'couponAds', 'couponDays']) if (b['s_' + k] != null) d.settings[k] = Math.max(k === 'couponPrice' ? 0 : 1, parseInt(b['s_' + k], 10) || 0);
      if (b.certData) {
        const mm = String(b.certData).match(/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/);
        if (!mm) return '이미지 파일만 올릴 수 있습니다.';
        const name = `venture-cert-${Date.now()}.${mm[1].replace('jpeg', 'jpg')}`;
        fs.writeFileSync(path.join(db.UPLOAD_DIR, name), Buffer.from(mm[2], 'base64'));
        d.settings.ventureCert = '/uploads/' + name;
      }
      return '설정을 저장했습니다.';
    }
    case 'inq_done': { const i = (d.inquiries || []).find(x => x.id === b.id); if (i) i.status = i.status === 'new' ? 'done' : 'new'; return '변경했습니다.'; }
    case 'inq_del': { const i = (d.inquiries || []).find(x => x.id === b.id); for (const ph of (i && i.photos) || []) { try { fs.unlinkSync(path.join(db.UPLOAD_DIR, 'q', path.basename(ph))); } catch (e) {} } d.inquiries = (d.inquiries || []).filter(x => x.id !== b.id); return '삭제했습니다.'; }
    case 'quote_del': { const q = (d.quotes || []).find(x => x.id === b.id); if (q) { require('./quotes').removeFiles(q); d.quotes = d.quotes.filter(x => x !== q); } return '요청을 삭제했습니다.'; }
    case 'scam_save': case 'scam_add': case 'scam_del': {
      d.scams = d.scams || require('./scams').DEFAULT_SCAMS.map(x => ({ ...x }));
      if (b.do === 'scam_del') { d.scams = d.scams.filter(x => x.id !== b.id); return '사례를 삭제했습니다.'; }
      const v = {}; for (const k of ['tag', 'title', 'how', 'tip', 'source', 'url', 'video']) v[k] = String(b[k] || '').replace(/\r\n/g, '\n').trim();
      if (!v.title) return '제목을 입력하세요.';
      if (b.do === 'scam_add') { d.scams.push({ id: 's' + Date.now().toString(36), ...v }); return '사례를 추가했습니다.'; }
      const c = d.scams.find(x => x.id === b.id); if (c) Object.assign(c, v); return '저장했습니다.';
    }
    case 'admin_pw': if (b.pw && b.pw.length >= 8) { d.settings.adminPw = db.hashPw(b.pw); return '관리자 비밀번호를 변경했습니다.'; } return '8자 이상 입력하세요.';
  }
  return '알 수 없는 요청입니다.';
}

module.exports = { page, loginPage, act };
