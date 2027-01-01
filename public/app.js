(function () {
  'use strict';
  const BASE = document.documentElement.dataset.base || '';
  const t = k => (window.AG_T && window.AG_T[k]) || k;
  const tf = (k, v) => t(k).replace(/\{(\w+)\}/g, (m, n) => (v[n] != null ? v[n] : ''));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // ── 외국 브라우저에서 한국어 페이지를 열면 언어 안내 ──
  try {
    const nav = (navigator.language || '').slice(0, 2);
    if (!BASE && nav && nav !== 'ko' && !localStorage.getItem('agLangHint')) {
      const p = location.pathname === '/' ? '' : location.pathname;
      const bar = document.createElement('div'); bar.className = 'lang-hint';
      bar.innerHTML = 'Language: <a href="/en' + p + '">English</a><a href="/ru' + p + '">Русский</a><a href="/ar' + p + '">العربية</a> <button type="button" class="link-btn" aria-label="close">✕</button>';
      bar.querySelector('button').onclick = () => { bar.remove(); try { localStorage.setItem('agLangHint', '1'); } catch (_) {} };
      document.body.insertBefore(bar, document.body.firstChild);
    }
  } catch (_) {}

  // ── 한 줄 맞춤: 제목·버튼·짧은 문장이 좁은 화면(카톡 인앱 브라우저·큰 글꼴 설정)에서 두 줄로 꺾이면
  //    글자를 조금씩 줄여 한 줄에 맞춤. 원래 크기의 60%까지 줄여도 안 맞으면 원래대로 둠.
  const FIT_SEL = ['h1', 'h2', 'h3', '.sec-sub', '.promo-t', '.promo-s', '.btn', '.tab', '.pb-q', '.pb-brand', '.pb-go', '.ins-go',
    '.hero-kicker', '.hero-title', '.calc-head p', '.how-warn', 'summary', '.wide-card b', '.wide-card p', '.ins-card b', '.ins-card summary span',
    '.inq-card b', '.inq-card span', '.scam-list b', '.scam-list span', '.how li p', '.how li b', '.form-steps', '.ad-swipe', '.recruit b', '.recruit p',
    '.venture-badge', '.soc', '.pat-list dd', '.pat-list .warn', '.qbox b', '.qbox p', '.step b', '.ad-cond p', '.search-ph', '.info-card b', '.foot-links a', '.v-no span', '.how-head b', '.how-head span', '.how-steps b', '.how-steps p', '.recruit em', '.faq summary', '.wide-tags em'].join(',');
  const overflows = el => {
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') return true;
    let p = el.parentElement;
    for (let i = 0; p && i < 4; i++, p = p.parentElement) if (p.scrollWidth > p.clientWidth + 1) return true;
    // 글자 자체가 칸(안쪽 여백 제외) 밖으로 나가는지
    const rg = document.createRange(); rg.selectNodeContents(el); const tr = rg.getBoundingClientRect();
    let blk = el; while (blk.parentElement && getComputedStyle(blk).display === 'inline') blk = blk.parentElement;
    const cs = getComputedStyle(blk), br = blk.getBoundingClientRect();
    const L = br.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), R = br.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
    return tr.right > R + 1 || tr.left < L - 1 || tr.right > document.documentElement.clientWidth || tr.left < 0;
  };
  const fitOne = el => {
    if (el.dataset.fit === 'no' || !el.offsetParent) return;
    const t = (el.textContent || '').trim();
    if (!t || t.length > 60 || el.querySelector('div,p,ul,ol,table,input,select,textarea,img,video')) return;
    el.style.removeProperty('font-size'); el.style.removeProperty('white-space');
    const before = el.getBoundingClientRect().height, lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.4;
    const brs = el.querySelectorAll('br').length;
    if (before <= lh * (brs + 1) * 1.25) return; // 이미 한 줄(또는 의도한 줄 수)
    const base = parseFloat(getComputedStyle(el).fontSize);
    el.style.setProperty('white-space', 'nowrap', 'important');
    if (!overflows(el)) return;
    let lo = Math.max(base * 0.6, 10), hi = base, ok = 0;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      el.style.setProperty('font-size', mid + 'px', 'important');
      if (overflows(el)) hi = mid; else { ok = mid; lo = mid; }
    }
    if (ok) el.style.setProperty('font-size', Math.floor(ok * 10) / 10 + 'px', 'important');
    else { el.style.removeProperty('font-size'); el.style.removeProperty('white-space'); }
  };
  const fitAll = () => document.querySelectorAll(FIT_SEL).forEach(fitOne);
  window.AG_fit = fitAll;
  fitAll();
  let fitT; window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitAll, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
  document.addEventListener('toggle', () => setTimeout(fitAll, 30), true);

  // ── 홈 첫 화면: 뒤로가기로는 닫히지 않고 '닫기'를 눌러야 닫힘 ──
  if (document.body.classList.contains('home') && history.pushState) {
    let leaving = false, box = null;
    // '닫기': 카톡이면 카톡 창 닫기 → 아니면 창 닫기 시도 → 이전 사이트로 이동.
    // 그래도 남아 있으면(이 사이트가 첫 페이지라 돌아갈 곳이 없을 때) 보호를 풀고 안내.
    const exitNow = () => {
      leaving = true;
      const ua = navigator.userAgent;
      if (/KAKAOTALK/i.test(ua)) { location.href = /iPhone|iPad|iPod/i.test(ua) ? 'kakaoweb://closeBrowser' : 'kakaotalk://inappbrowser/close'; }
      try { window.close(); } catch (e) {}
      let gone = false;
      window.addEventListener('pagehide', () => { gone = true; }, { once: true });
      setTimeout(() => { if (!gone) history.go(-2); }, 250);
      setTimeout(() => {
        if (gone || document.hidden) return;
        if (box) box.hidden = true;
        if (history.state && history.state.agGuard) history.back();
        const n = document.createElement('div');
        n.className = 'xq-toast'; n.setAttribute('role', 'status');
        n.textContent = t('휴대폰의 뒤로가기 버튼을 한 번 더 누르면 닫힙니다.');
        document.body.appendChild(n);
        setTimeout(() => n.remove(), 4000);
      }, 900);
    };
    const ask = () => {
      if (box) { box.hidden = false; box.querySelector('.xq-stay').focus(); return; }
      box = document.createElement('div');
      box.className = 'xq'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'xqT');
      box.innerHTML = `<div class="xq-card"><b id="xqT">${t('오토가이드를 닫을까요?')}</b><p>${t('닫기 버튼을 눌러야 화면이 닫힙니다.')}</p><div class="xq-btns"><button type="button" class="btn btn-gold xq-stay">${t('계속 보기')}</button><button type="button" class="btn btn-dark xq-close">${t('닫기')}</button></div></div>`;
      document.body.appendChild(box);
      box.querySelector('.xq-stay').onclick = () => { box.hidden = true; };
      box.querySelector('.xq-close').onclick = exitNow;
      box.addEventListener('click', e => { if (e.target === box) box.hidden = true; });
      box.addEventListener('keydown', e => { if (e.key === 'Escape') box.hidden = true; });
      box.querySelector('.xq-stay').focus();
    };
    // 휴대폰 브라우저(크롬·카톡 등)는 사용자가 화면을 누르기 전에 만든 기록을 '뒤로가기'에서 건너뜀.
    // 그래서 화면을 처음 누르고 뗀 순간(터치·클릭이 '사용자 동작'으로 인정되는 때) 보호용 기록을 만든다.
    let armed = !!(history.state && history.state.agGuard), wasGuard = armed;
    const arm = ev => {
      if (armed || leaving) return;
      if (ev && ev.target && ev.target.closest && ev.target.closest('.xq-close')) return; // '닫기'를 누를 때는 다시 막지 않음
      armed = true;
      wasGuard = true;
      if (history.state && history.state.agGuard) { history.pushState({ agGuard: 1 }, ''); return; }
      if (!(history.state && history.state.agBase)) history.replaceState({ agBase: 1 }, '');
      history.pushState({ agGuard: 1 }, '');
    };
    ['click', 'touchend', 'pointerup', 'keydown'].forEach(ev => document.addEventListener(ev, arm, { capture: true, passive: true }));
    window.addEventListener('popstate', e => {
      if (leaving) return;
      // 뒤로가기로 맨 처음 기록에 닿으면: 확인창을 띄우고 보호 기록을 다시 만든다.
      // (뒤로가기는 '사용자 터치'로 치지 않는 브라우저가 있어, 다음 터치 때 한 번 더 만든다)
      if (e.state && e.state.agBase) { armed = false; setTimeout(() => { if (!leaving) history.pushState({ agGuard: 1 }, ''); }, 0); ask(); return; }
      // 보호 기록이 두 겹일 때: 위 기록에서 아래 기록으로 내려와도 확인창을 띄움
      if (e.state && e.state.agGuard && !location.hash && wasGuard) ask();
      wasGuard = !!(e.state && e.state.agGuard);
    });
    window.addEventListener('hashchange', () => { wasGuard = !!(history.state && history.state.agGuard); });
  }

  // ── 홈: 매입가 목록은 버튼을 눌러야 펼쳐짐 ──
  const fold = $('#catFold');
  if (fold) {
    const go = $('.promo-go');
    const open = scroll => {
      fold.classList.add('open'); setTimeout(fitAll, 30);
      if (go) go.setAttribute('aria-expanded', 'true');
      if (scroll) fold.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    };
    if (go) go.addEventListener('click', e => { e.preventDefault(); open(true); });
    if (location.hash === '#catalog') open(true);
    window.addEventListener('hashchange', () => { if (location.hash === '#catalog') open(true); });
  }

  // ── 차종 탭 / 검색 ──
  $$('.catalog').forEach(cat => {
    const tabs = $$('.tab', cat), panes = $$('.pane', cat);
    tabs.forEach(t => t.addEventListener('click', () => {
      tabs.forEach(x => x.classList.toggle('on', x === t));
      panes.forEach(p => p.classList.toggle('on', p.dataset.pane === t.dataset.tab));
    }));
    const s = $('#modelSearch', cat);
    if (s) s.addEventListener('input', () => {
      const q = s.value.trim().toLowerCase().replace(/\s/g, '');
      cat.classList.toggle('searching', !!q);
      let any = 0;
      $$('.model-card', cat).forEach(c => { const hit = !q || c.dataset.name.toLowerCase().replace(/\s/g, '').includes(q); c.hidden = !hit; if (hit) any++; });
      $$('.maker-group', cat).forEach(g => { g.hidden = !!q && !$$('.model-card', g).some(c => !c.hidden); });
      $('.no-result', cat).hidden = !q || any > 0;
    });
  });

  // ── 메인 차종 검색 ──
  const hs = $('#heroSearch');
  if (hs) {
    const models = JSON.parse(hs.dataset.models), hi = $('#heroInput'), box = $('#heroSuggest');
    const nz = s => s.toLowerCase().replace(/[\s()·-]/g, '');
    const find = q => { q = nz(q); return q ? models.filter(m => nz(m[0] + m[2]).includes(q)).slice(0, 8) : []; };
    hi.addEventListener('input', () => {
      const r = find(hi.value);
      box.innerHTML = r.map(m => `<a href="${BASE}/car/${m[1]}"><b>${m[0]}</b><small>${m[2]}</small></a>`).join('') || (hi.value ? '<p>' + t('검색 결과가 없습니다') + '</p>' : '');
      box.classList.toggle('open', !!hi.value);
    });
    hs.addEventListener('submit', e => { const r = find(hi.value); if (r.length) { e.preventDefault(); location.href = BASE + '/car/' + r[0][1]; } else if (!hi.value) { e.preventDefault(); location.hash = 'catalog'; } });
    document.addEventListener('click', e => { if (!hs.contains(e.target)) box.classList.remove('open'); });
  }

  // ── 삭제 확인 ──
  document.addEventListener('submit', e => { const f = e.target; if (f.dataset.confirm && !confirm(f.dataset.confirm)) e.preventDefault(); });

  // ── 전화 클릭 집계 ──
  document.addEventListener('click', e => {
    const a = e.target.closest('.btn-call'); if (!a || !a.dataset.ad) return;
    try { navigator.sendBeacon('/api/call', new Blob([JSON.stringify({ id: a.dataset.ad })], { type: 'application/json' })); } catch (_) {}
  });

  // ── 회원가입: 수출회원이면 상호 필수 ──
  const reg = $('#regForm');
  if (reg) {
    const upd = () => { const t = (reg.querySelector('input[name=type]:checked') || {}).value; reg.classList.toggle('is-exp', t === 'exporter'); reg.company.required = t === 'exporter'; };
    reg.addEventListener('change', upd); upd();
  }

  // ── 벤처인증서 업로드 (자동 축소) ──
  const cf = $('#certFile');
  if (cf) cf.addEventListener('change', () => {
    const f = cf.files[0]; if (!f) return;
    const img = new Image(), r = new FileReader();
    r.onload = () => { img.src = r.result; };
    img.onload = () => {
      const max = 1800, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      $('#certData').value = c.toDataURL('image/jpeg', 0.88);
      $('#certInfo').textContent = '✓ 이미지 준비 완료 — 아래 [저장]을 누르면 반영됩니다.';
    };
    r.readAsDataURL(f);
  });

  // ── 가격확정 요청서 (사진 10장 자동 축소 후 전송) ──
  const qf = $('#quoteForm');
  if (qf) {
    const photos = []; const MAX = 10;
    const thumbs = $('#qThumbs'), info = $('#qPhotoInfo'), status = $('#qStatus'), btn = $('#qSubmit');
    const draw = () => {
      thumbs.innerHTML = photos.map((p, i) => `<div class="th"><img src="${p}" alt=""><button type="button" data-i="${i}" aria-label="삭제">✕</button>${i === 0 ? '<em>대표</em>' : ''}</div>`).join('');
      info.textContent = tf('{n} / {max}장', { n: photos.length, max: MAX });
    };
    thumbs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { photos.splice(+b.dataset.i, 1); draw(); } });
    const shrink = f => new Promise(ok => {
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.82));
      }; img.onerror = () => ok(null); img.src = r.result; };
      r.readAsDataURL(f);
    });
    $('#qPhotos').addEventListener('change', async e => {
      const files = [...e.target.files].slice(0, MAX - photos.length);
      status.textContent = t('사진 준비 중...');
      for (const f of files) { const d = await shrink(f); if (d) photos.push(d); draw(); }
      status.textContent = photos.length ? t('정보를 입력하고 요청을 보내세요') : t('사진을 선택하세요');
      e.target.value = '';
    });
    qf.addEventListener('submit', async e => {
      e.preventDefault();
      if (!photos.length) { status.textContent = t('사진을 1장 이상 올려주세요'); return; }
      const fd = new FormData(qf); const data = { photos };
      for (const [k, v] of fd.entries()) { if (k === 'options') (data.options = data.options || []).push(v); else data[k] = v; }
      btn.disabled = true; status.textContent = tf('보내는 중... (사진 {n}장)', { n: photos.length });
      try {
        const r = await fetch(BASE + qf.dataset.action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const j = await r.json();
        if (j.ok) location.href = j.url; else { status.textContent = j.error || t('오류가 발생했습니다'); btn.disabled = false; }
      } catch (err) { status.textContent = t('전송 실패 — 네트워크를 확인하세요'); btn.disabled = false; }
    });
  }

  // ── 폐차 상담: 지역 선택 · 사진 첨부 ──
  const sSido = $('#scrapSido');
  if (sSido) {
    const REG = JSON.parse($('#scrapRegions').textContent), sSgg = $('#scrapSgg');
    const fill = () => { const list = REG[sSido.value] || []; const keep = sSgg.dataset.v; sSgg.innerHTML = '<option value="">' + (list.length ? t('선택') : t('시·도를 먼저 고르세요')) + '</option>' + list.map(g => '<option' + (g === keep ? ' selected' : '') + '>' + g + '</option>').join(''); sSgg.dataset.v = ''; };
    sSido.addEventListener('change', fill); fill();
    const sp = [], SMAX = 5, th = $('#scrapThumbs'), box = $('#scrapPhotoData');
    const sdraw = () => {
      th.innerHTML = sp.map((p, i) => '<div class="th"><img src="' + p + '" alt=""><button type="button" data-i="' + i + '" aria-label="삭제">✕</button></div>').join('');
      box.innerHTML = ''; sp.forEach(p => { const h = document.createElement('input'); h.type = 'hidden'; h.name = 'photo'; h.value = p; box.appendChild(h); });
    };
    th.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sp.splice(+b.dataset.i, 1); sdraw(); } });
    const sshrink = f => new Promise(ok => {
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.8));
      }; img.onerror = () => ok(null); img.src = r.result; };
      r.readAsDataURL(f);
    });
    $('#scrapPhotos').addEventListener('change', async e => {
      for (const f of [...e.target.files].slice(0, SMAX - sp.length)) { const d = await sshrink(f); if (d) sp.push(d); }
      sdraw(); e.target.value = '';
    });
  }

  // ── 동의 전체 선택 ──
  const all = $('#agreeAll');
  if (all) {
    const ones = $$('.agree-one');
    all.addEventListener('change', () => ones.forEach(o => { o.checked = all.checked; }));
    ones.forEach(o => o.addEventListener('change', () => { all.checked = ones.every(x => x.checked); }));
  }

  // ── 광고 접수창 ──
  const form = $('#adForm');
  if (!form) return;
  const CATALOG = JSON.parse($('#catalogData').textContent);
  const CATN = { domestic: t('국산'), import: t('수입'), commercial: t('승합·화물'), heavy: t('특장차') };
  const fModel = $('#f_model'), fGen = $('#f_gen');
  const input = $('#modelInput');
  const single = $('#yearBtns').dataset.single === '1';
  const editPrice = $('#priceGrid').dataset.edit;
  let model = null, gen = null;
  const prices = {};
  const preYears = ($('#f_preyears').value || '').split(',').map(Number).filter(Boolean);

  // 한글 비슷한 모음(ㅐ/ㅔ, ㅒ/ㅖ, ㅙ/ㅚ/ㅞ)은 같은 글자로 보고 검색 — 예: 펠리세이드 → 팰리세이드
  const VMAP = { 5: 1, 7: 3, 10: 11, 15: 11 };
  const hfold = s => s.replace(/[가-힣]/g, ch => { const c = ch.charCodeAt(0) - 0xAC00; const L = Math.floor(c / 588), V = Math.floor(c % 588 / 28), T = c % 28; const v = VMAP[V] != null ? VMAP[V] : V; return String.fromCharCode(0xAC00 + L * 588 + v * 28 + T); });
  const norm = s => hfold(String(s).toLowerCase().replace(/[\s()·\-.]/g, ''));
  const hay = m => norm(m.n + m.mk + m.s + m.g.map(g => g.n).join(''));
  const amList = $('#quickModels');
  let amCat = 'domestic';
  function drawModels() {
    const q = norm(input.value);
    const list = q ? CATALOG.filter(m => hay(m).includes(q)) : CATALOG.filter(m => amCat === 'all' || m.c === amCat);
    const tabs = ['domestic', 'import', 'commercial', 'heavy'].filter(c => CATALOG.some(m => m.c === c));
    amList.innerHTML = `<div class="am-tabs" role="tablist">${tabs.map(c => `<button type="button" class="am-tab ${!q && amCat === c ? 'on' : ''}" data-cat="${c}">${CATN[c]} <small>${CATALOG.filter(m => m.c === c).length}</small></button>`).join('')}</div>`
      + (q ? `<p class="am-hint">${t('검색 결과')} ${list.length}</p>` : '')
      + (list.length ? `<div class="am-chips">${list.map(m => `<button type="button" class="chip ${model && model.s === m.s ? 'on' : ''}" data-s="${m.s}">${m.n}<small>${m.mk}</small></button>`).join('')}</div>`
        : `<p class="am-hint">${t('검색 결과 없음 — 관리자에게 차종 추가를 요청하세요')}</p>`);
  }
  input.addEventListener('input', drawModels);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const f = amList.querySelector('.am-chips .chip'); if (f) pickModel(f.dataset.s); } });
  amList.addEventListener('click', e => {
    const tb = e.target.closest('.am-tab'); if (tb) { amCat = tb.dataset.cat; input.value = ''; return drawModels(); }
    const b = e.target.closest('.chip'); if (b) pickModel(b.dataset.s);
  });
  drawModels();

  function pickModel(slug, keepGen) {
    model = CATALOG.find(m => m.s === slug); if (!model) return;
    fModel.value = slug; input.value = ''; amCat = model.c; drawModels();
    $('#pickedModel').innerHTML = `${t('선택: ')}<b>${model.n}</b> <small>${model.mk}</small> <button type="button" class="link-btn" id="chgModel">${t('변경')}</button>`;
    $('#chgModel').onclick = () => { model = gen = null; fModel.value = fGen.value = ''; $('#pickedModel').innerHTML = ''; drawModels(); ['stepGen', 'stepYear', 'stepPrice'].forEach(i => { $('#' + i).hidden = true; }); input.focus(); refresh(); };
    $('#stepGen').hidden = false;
    $('#genBtns').innerHTML = model.g.map(g => `<button type="button" class="gbtn" data-g="${g.id}">${g.n}<small>${g.y[0] || ''}~${g.y[g.y.length - 1] || ''}</small></button>`).join('');
    $$('#genBtns .gbtn').forEach(b => b.onclick = () => pickGen(b.dataset.g));
    const target = keepGen && model.g.find(g => g.id === keepGen) ? keepGen : (model.g.length === 1 ? model.g[0].id : null);
    if (target) pickGen(target); else { gen = null; fGen.value = ''; $('#stepYear').hidden = $('#stepPrice').hidden = true; }
    refresh();
  }
  function pickGen(id) {
    gen = model.g.find(g => g.id === id); fGen.value = id;
    $$('#genBtns .gbtn').forEach(b => b.classList.toggle('on', b.dataset.g === id));
    $('#stepYear').hidden = false;
    $('#yearBtns').innerHTML = gen.y.map(y => `<label class="ybtn"><input type="${single ? 'radio' : 'checkbox'}" name="years" value="${y}" ${preYears.includes(y) ? 'checked' : ''}><span>${y}</span></label>`).join('');
    refresh();
  }
  $('#yearBtns').addEventListener('change', refresh);
  const ya = $('#yearAll'), yn = $('#yearNone');
  if (ya) ya.onclick = () => { $$('#yearBtns input').forEach(i => { i.checked = true; }); refresh(); };
  if (yn) yn.onclick = () => { $$('#yearBtns input').forEach(i => { i.checked = false; }); refresh(); };

  function selectedYears() { return $$('#yearBtns input:checked').map(i => Number(i.value)); }
  function refresh() {
    const ys = selectedYears();
    $$('#priceGrid input').forEach(i => { prices[i.dataset.y] = i.value; });
    $('#stepPrice').hidden = !ys.length;
    $('#priceGrid').innerHTML = ys.map(y => `<label class="pcell"><span>${y}${BASE ? '' : '년식'}</span><input type="number" name="price_${y}" data-y="${y}" min="0" step="1" inputmode="numeric" placeholder="${t('만원')}" value="${prices[y] != null ? prices[y] : (editPrice || '')}" required><em>${t('만원')}</em></label>`).join('');
    const ok = model && gen && ys.length;
    $('#submitBtn').disabled = !ok;
    $('#summary').innerHTML = ok ? `<b>${gen.n}</b> ${ys.length} ${t('개 년식')}` : t('차종과 년식을 선택하세요');
  }
  const bulk = $('#bulkPrice');
  if (bulk) {
    $('#bulkApply').onclick = () => { if (bulk.value === '') return bulk.focus(); $$('#priceGrid input').forEach(i => { i.value = bulk.value; }); };
    $('#bulkStep').onclick = () => {
      const ins = $$('#priceGrid input'); if (ins.length < 2) return;
      const base = Number(ins[0].value || bulk.value); if (!base) { alert(t('첫 년식 가격(또는 일괄 입력칸)을 먼저 입력하세요.')); return; }
      const step = Number(prompt(t('년식이 1년 올라갈 때마다 더할 금액(만원)을 입력하세요. 예: 30'), '30'));
      if (isNaN(step)) return;
      ins.forEach((i, k) => { i.value = Math.max(0, base + step * k); });
    };
  }

  // 조건 칩 → 자동 입력. 가산·감가 칩(+20 썬루프 등)은 금액을 바로 고칠 수 있는 줄로 추가
  const AMT = /^([+\-−])\s?(\d+)\s+(.+)$/;
  const rowsBox = id => $('#rows_' + id);
  function addRow(id, sign, amt, name) {
    const box = rowsBox(id); if (!box) return;
    if ($$('.cond-row', box).some(r => r.dataset.name === name)) return;
    const r = document.createElement('div'); r.className = 'cond-row'; r.dataset.name = name; r.dataset.sign = sign;
    r.innerHTML = '<span class="cr-name"></span><span class="cr-sign">' + (sign === '+' ? '+' : '−') + '</span><input type="number" min="0" step="1" inputmode="numeric" aria-label="' + t('금액(만원)') + '"><span class="cr-unit">' + t('만원') + '</span><button type="button" class="cr-del" aria-label="' + t('삭제') + '">✕</button>';
    $('.cr-name', r).textContent = name; $('input', r).value = amt;
    $('.cr-del', r).onclick = () => { r.remove(); syncChips(); };
    box.appendChild(r);
  }
  // 글 상자 안의 "+20 썬루프" 같은 줄은 금액 줄로 옮김 (수정·지난 광고 불러오기 때)
  function absorb(id) {
    const ta = $('#' + id), box = rowsBox(id); if (!ta || !box) return;
    const keep = [];
    ta.value.split('\n').map(x => x.trim()).filter(Boolean).forEach(line => { const m = line.match(AMT); if (m) addRow(id, m[1] === '+' ? '+' : '-', m[2], m[3]); else keep.push(line); });
    ta.value = keep.join('\n');
  }
  $$('.chips').forEach(row => row.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    const id = row.dataset.target, m = b.textContent.trim().match(AMT);
    if (m && rowsBox(id)) {
      const ex = $$('.cond-row', rowsBox(id)).find(r => r.dataset.name === m[3]);
      if (ex) ex.remove(); else { addRow(id, m[1] === '+' ? '+' : '-', m[2], m[3]); const ins = $$('.cond-row input', rowsBox(id)); ins[ins.length - 1].focus(); }
    } else {
      const ta = $('#' + id);
      const lines = ta.value.split('\n').map(x => x.trim()).filter(Boolean);
      const i = lines.indexOf(b.textContent);
      if (i >= 0) lines.splice(i, 1); else lines.push(b.textContent);
      ta.value = lines.join('\n');
    }
    syncChips();
  }));
  function syncChips() {
    $$('.chips').forEach(row => {
      const id = row.dataset.target, v = $('#' + id).value.split('\n').map(x => x.trim());
      const names = rowsBox(id) ? $$('.cond-row', rowsBox(id)).map(r => r.dataset.name) : [];
      $$('.chip', row).forEach(c => { const m = c.textContent.trim().match(AMT); c.classList.toggle('on', m ? names.includes(m[3]) : v.includes(c.textContent)); });
    });
  }
  ['addCond', 'deductCond'].forEach(absorb);
  ['buyCond', 'addCond', 'deductCond'].forEach(id => $('#' + id).addEventListener('input', syncChips));
  syncChips();

  const last = $('#loadLast');
  if (last) last.onclick = () => { const d = JSON.parse(last.dataset.last); for (const k in d) { const el = form.elements[k]; if (el && d[k]) el.value = d[k]; } ['addCond', 'deductCond'].forEach(id => { $$('.cond-row', rowsBox(id)).forEach(r => r.remove()); absorb(id); }); syncChips(); };

  // 제출 직전: 금액 줄을 글 상자 앞에 합쳐서 보냄
  form.addEventListener('submit', () => {
    ['addCond', 'deductCond'].forEach(id => {
      const box = rowsBox(id); if (!box) return;
      const lines = $$('.cond-row', box).map(r => (r.dataset.sign === '+' ? '+' : '-') + (parseInt($('input', r).value, 10) || 0) + ' ' + r.dataset.name);
      const ta = $('#' + id); ta.value = lines.concat(ta.value.split('\n').map(x => x.trim()).filter(Boolean)).join('\n');
    });
  });

  // 등록 버튼 중복 클릭 방지
  form.addEventListener('submit', () => { $('#submitBtn').disabled = true; $('#submitBtn').textContent = t('등록 중...'); });

  // 미리 지정된 차종 (차종 페이지의 '광고 올리기' 버튼 등)
  if (fModel.value) pickModel(fModel.value, fGen.value);
})();

// ── 영업 파트너 구역 선택 (시·도 → 시·군·구 → 읍·면·동) ──
(function () {
  const dataEl = document.getElementById('regionData'); if (!dataEl) return;
  const REG = JSON.parse(dataEl.textContent); // [[name, type, [sgg]]]
  const UN = { sido: '시·도', sigungu: '시·군·구', dong: '읍·면·동' };
  document.querySelectorAll('[data-terr]').forEach(root => {
    const tierS = root.querySelector('[data-tier]'), sidoS = root.querySelector('[data-sido]'), hidden = root.querySelector('[data-areas]');
    const box = root.querySelector('[data-area-box]'), hint = root.querySelector('[data-hint]');
    const units = JSON.parse(root.dataset.units), max = Number(root.dataset.max) || 5;
    let rows = (hidden.value || '').split('\n').map(s => s.trim()).filter(Boolean);
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const info = () => { const r = REG.find(x => x[0] === sidoS.value); const metro = !r || r[1] === 'metro'; const master = tierS.value === 'master'; return { r, unit: units[(metro ? 'm' : 'p') + (master ? 'm' : 'a')], lim: master ? 1 : max, master }; };
    function save() { hidden.value = rows.filter(Boolean).join('\n'); }
    function draw() {
      const { r, unit, lim, master } = info();
      if (!r) { box.innerHTML = ''; hint.textContent = '시·도를 먼저 고르세요.'; return save(); }
      if (unit === 'sido') { rows = []; box.innerHTML = ''; hint.textContent = `${master ? '총판' : '대리점'} 구역 단위는 시·도입니다 — ${r[0]} 전체.`; return save(); }
      if (!rows.length) rows = [''];
      rows = rows.slice(0, lim);
      const opts = sel => '<option value="">시·군·구</option>' + r[2].map(x => `<option ${x[0] === sel ? 'selected' : ''}>${x[0]}</option>`).join('');
      const dopts = (g, sel) => { const x = r[2].find(y => y[0] === g); return '<option value="">' + (x ? '읍·면·동 선택' : '시·군·구 먼저') + '</option>' + (x ? x[1].map(d => `<option ${d === sel ? 'selected' : ''}>${d}</option>`).join('') : ''); };
      box.innerHTML = rows.map((v, i) => { const [g, ...rest] = v.split(' '); return `<div class="terr-row" data-i="${i}"><select data-g>${opts(g)}</select>${unit === 'dong' ? `<select data-d>${dopts(g, rest.join(' '))}</select>` : ''}${rows.length > 1 ? '<button type="button" class="link-btn" data-del>삭제</button>' : ''}</div>`; }).join('')
        + (rows.length < lim ? `<button type="button" class="btn btn-xs btn-ghost" data-add>+ 구역 추가 (${rows.length}/${lim})</button>` : '');
      hint.textContent = `${master ? '총판' : '대리점'} 구역 단위: ${UN[unit]}${lim > 1 ? ` · 최대 ${lim}개` : ''}`;
      save();
    }
    box.addEventListener('change', e => {
      const row = e.target.closest('.terr-row'); if (!row) return;
      const g = row.querySelector('[data-g]').value, dd = row.querySelector('[data-d]');
      const gChanged = e.target.matches('[data-g]');
      rows[+row.dataset.i] = (g + (dd && !gChanged && dd.value ? ' ' + dd.value : '')).trim();
      if (gChanged && dd) draw(); else save();
    });
    box.addEventListener('click', e => {
      if (e.target.closest('[data-add]')) { rows.push(''); draw(); }
      const del = e.target.closest('[data-del]'); if (del) { rows.splice(+del.closest('.terr-row').dataset.i, 1); draw(); }
    });
    tierS.addEventListener('change', draw); sidoS.addEventListener('change', () => { rows = []; draw(); });
    draw();
  });
})();

// ── 관리자: 지역으로 배정하기 (등급 → 파트너 → 지역) ──
(function () {
  const f = document.querySelector('[data-assign]'); const dataEl = document.getElementById('regionData'); if (!f || !dataEl) return;
  const REG = JSON.parse(dataEl.textContent), TAKEN = JSON.parse(document.getElementById('ptTaken').textContent), PL = JSON.parse(document.getElementById('ptList').textContent);
  const units = JSON.parse(f.dataset.units), max = Number(f.dataset.max) || 5;
  const pid = f.querySelector('[data-pid]'), sido = f.querySelector('[data-asido]'), sgg = f.querySelector('[data-asgg]'), sggWrap = f.querySelector('[data-asgg-wrap]'), box = f.querySelector('[data-adongs]'), hint = f.querySelector('[data-ahint]');
  const tierOf = () => (f.querySelector('[data-atier]:checked') || {}).value || 'agent';
  const unitOf = (tier, r) => units[(!r || r[1] === 'metro' ? 'm' : 'p') + (tier === 'master' ? 'm' : 'a')];
  const who = (tier, k) => TAKEN[tier + '|' + k];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function fillPartners() {
    const t = tierOf(), list = PL.filter(p => p.tier === t);
    pid.innerHTML = list.length ? '<option value="">' + (t === 'master' ? '총판' : '대리점') + ' 선택</option>' + list.map(p => `<option value="${p.id}">${esc(p.name)}${p.sido ? ' · ' + esc(p.sido.replace(/(특별시|광역시|특별자치시|특별자치도|통합특별시|도)$/, '')) + ' ' + esc(p.areas.join(', ')) : ' (미배정)'}</option>`).join('')
      : `<option value="">등록된 ${t === 'master' ? '총판' : '대리점'}이 없습니다 — 파트너 가입 후 배정</option>`;
  }
  function fillSido() {
    const t = tierOf(), prev = sido.value;
    sido.innerHTML = '<option value="">시·도 선택</option>' + REG.map(r => { const u = unitOf(t, r); const w = u === 'sido' ? who(t, r[0]) : ''; return `<option value="${r[0]}" ${r[0] === prev ? 'selected' : ''}>${r[0]}${t === 'master' ? (u === 'sido' ? (w ? ` — 총판 ${w}` : ' (도 전체)') : ' → 구 선택') : (u === 'dong' ? ' → 구 → 동' : ' → 시·군')}</option>`; }).join('');
  }
  function draw() {
    const t = tierOf(), r = REG.find(x => x[0] === sido.value), u = unitOf(t, r), p = PL.find(x => x.id === pid.value);
    box.innerHTML = ''; sggWrap.hidden = true;
    if (!r) { hint.textContent = '시·도를 고르세요.'; return; }
    if (u === 'sido') { hint.textContent = `총판 구역: ${r[0]} 전체${who(t, r[0]) ? ` (현재 ${who(t, r[0])})` : ''}`; return; }
    if (u === 'sigungu' && t === 'agent') { // 도 → 시·군 여러 개 체크
      box.innerHTML = r[2].map(([g]) => { const w = who(t, `${r[0]} ${g}`); return `<label class="${w ? 'taken' : ''}"><input type="checkbox" name="sggs" value="${g}" ${w ? 'disabled' : ''}> ${g}${w ? ` <small>${esc(w)}</small>` : ''}</label>`; }).join('');
      hint.textContent = `대리점: 시·군 최대 ${max}곳${p && p.sido === r[0] ? ` (현재 ${p.n}곳)` : ''}`; return;
    }
    sggWrap.hidden = false; const prev = sgg.value;
    sgg.innerHTML = '<option value="">' + (r[1] === 'metro' ? '구' : '시·군·구') + ' 선택</option>' + r[2].map(([g, ds]) => { const w = u === 'sigungu' ? who(t, `${r[0]} ${g}`) : ''; return `<option value="${g}" ${g === prev ? 'selected' : ''} ${w ? 'disabled' : ''}>${g}${w ? ` — ${w}` : u === 'dong' ? ` (${ds.length}개 동)` : ''}</option>`; }).join('');
    if (u === 'dong' && sgg.value) {
      const ds = (r[2].find(x => x[0] === sgg.value) || [, []])[1];
      box.innerHTML = ds.map(d => { const w = who(t, `${r[0]} ${sgg.value} ${d}`); return `<label class="${w ? 'taken' : ''}"><input type="checkbox" name="dongs" value="${d}" ${w ? 'disabled' : ''}> ${d}${w ? ` <small>${esc(w)}</small>` : ''}</label>`; }).join('');
    }
    hint.textContent = t === 'master' ? '총판: 구 1곳' : u === 'dong' ? (sgg.value ? `대리점: 동 최대 ${max}곳${p && p.sido === r[0] ? ` (현재 ${p.n}곳)` : ''}` : '구를 고르면 동 목록이 나옵니다.') : '';
  }
  f.querySelectorAll('[data-atier]').forEach(x => x.addEventListener('change', () => { fillPartners(); fillSido(); sgg.value = ''; draw(); }));
  pid.addEventListener('change', () => { const p = PL.find(x => x.id === pid.value); if (p && p.sido) { sido.value = p.sido; } draw(); });
  sido.addEventListener('change', () => { sgg.value = ''; draw(); });
  sgg.addEventListener('change', draw);
  fillPartners(); fillSido(); draw();
})();

// 영상 좌우 넘기기
document.querySelectorAll('[data-slider]').forEach(function (sl) {
  var tr = sl.querySelector('.vid-track'), items = tr.children, dots = sl.querySelectorAll('.vs-dots button'), prev = sl.querySelector('.vs-prev'), next = sl.querySelector('.vs-next');
  // 가운데 정렬: 트랙 중심에 가장 가까운 영상이 현재 영상
  function idx() { var c = tr.getBoundingClientRect(), mid = c.left + c.width / 2, best = 0, bd = 1e9; [].forEach.call(items, function (it, k) { var r = it.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid); if (d < bd) { bd = d; best = k; } }); return best; }
  function go(i) { i = Math.max(0, Math.min(items.length - 1, i)); var it = items[i]; tr.scrollTo({ left: it.offsetLeft - tr.offsetLeft - (tr.clientWidth - it.offsetWidth) / 2, behavior: 'smooth' }); }
  function upd() { var i = idx(), max = tr.scrollWidth - tr.clientWidth - 4; dots.forEach(function (d, k) { d.classList.toggle('on', k === i); }); prev.disabled = i === 0; next.disabled = i === items.length - 1; }
  prev.addEventListener('click', function () { go(idx() - 1); }); next.addEventListener('click', function () { go(idx() + 1); });
  dots.forEach(function (d, k) { d.addEventListener('click', function () { go(k); }); });
  var t; tr.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(function () { upd(); [].forEach.call(tr.querySelectorAll('video'), function (v) { var r = v.getBoundingClientRect(), tr2 = tr.getBoundingClientRect(); if (!v.paused && (r.right < tr2.left + 20 || r.left > tr2.right - 20)) v.pause(); }); }, 80); }, { passive: true });
  [].forEach.call(tr.querySelectorAll('video'), function (v) { v.addEventListener('play', function () { [].forEach.call(document.querySelectorAll('video'), function (o) { if (o !== v) o.pause(); }); }); });
  upd();
});

// 웹앱(PWA): 서비스워커 등록 + 홈 화면 설치 안내
(function () {
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
    if (navigator.serviceWorker) window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone || /^\/(admin|quote)/.test(location.pathname)) return;
  var KEY = 'agInstallHide', hideUntil = 0;
  try { hideUntil = +localStorage.getItem(KEY) || 0; } catch (e) {}
  if (Date.now() < hideUntil) return;
  var ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua) && !window.MSStream, iosSafari = ios && /safari/i.test(ua) && !/crios|fxios|kakaotalk|naver|instagram|fban|fbav/i.test(ua);
  var deferred = null;
  function chip() {
    if (document.querySelector('.pwa-chip')) return;
    var b = document.createElement('div'); b.className = 'pwa-chip'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', '앱 설치');
    b.innerHTML = '<img src="/img/icon-192.png" alt=""><div><b>오토가이드 앱 설치</b><small>홈 화면에서 바로 매입가 확인</small></div><button type="button" class="pwa-go">설치</button><button type="button" class="pwa-x" aria-label="닫기">×</button>';
    document.body.appendChild(b);
    b.querySelector('.pwa-x').onclick = function () { b.remove(); try { localStorage.setItem(KEY, Date.now() + 14 * 864e5); } catch (e) {} };
    b.querySelector('.pwa-go').onclick = function () {
      if (deferred) { deferred.prompt(); deferred.userChoice.then(function () { deferred = null; b.remove(); }); return; }
      var m = document.createElement('div'); m.className = 'pwa-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
      m.innerHTML = '<div class="pwa-box"><h3>홈 화면에 추가하기</h3>' + (iosSafari
        ? '<ol><li>화면 아래 <b>공유 버튼</b>(네모에 위쪽 화살표)을 누르세요</li><li><b>홈 화면에 추가</b>를 고르세요</li><li>오른쪽 위 <b>추가</b>를 누르면 끝!</li></ol>'
        : '<ol><li>브라우저 메뉴(⋮ 또는 ≡)를 여세요</li><li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 고르세요</li></ol><p class="muted">카카오톡·네이버 앱 안에서 열었다면 <b>다른 브라우저로 열기</b>(Safari·Chrome) 후 설치하세요.</p>') +
        '<button type="button" class="btn btn-gold btn-block">확인</button></div>';
      document.body.appendChild(m); m.onclick = function (e) { if (e.target === m || e.target.tagName === 'BUTTON') m.remove(); };
    };
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; chip(); });
  window.addEventListener('appinstalled', function () { var c = document.querySelector('.pwa-chip'); if (c) c.remove(); });
  if (ios) setTimeout(chip, 2500);
  else setTimeout(function () { if (!deferred && /android/i.test(ua)) chip(); }, 4000);
})();

// 폐차 vs 수출 계산기
(function () {
  var BASE = document.documentElement.dataset.base || '', FOREIGN = !!window.AG_T, LANG = document.documentElement.lang || 'ko';
  function t(k) { return (window.AG_T && window.AG_T[k]) || k; }
  function tf(k, v) { return t(k).replace(/\{(\w+)\}/g, function (m, n) { return v[n] != null ? v[n] : ''; }); }
  var f = document.querySelector('[data-calc]'); if (!f) return;
  var out = f.parentNode.querySelector('.calc-out'), inp = f.model, gs = f.gen, ys = f.year, dl = document.getElementById('calc-models'), models = [], cur = null;
  function norm(s) { return String(s || '').toLowerCase().replace(/[\s\-·()]/g, '').replace(/ㅔ/g, 'ㅐ').replace(/세/g, '새').replace(/레/g, '래').replace(/페/g, '패'); }
  function load() { if (models.length) return Promise.resolve(); return fetch(BASE + '/api/calc-models').then(function (r) { return r.json(); }).then(function (l) { models = l; dl.innerHTML = l.map(function (m) { return '<option value="' + m.n + '">' + m.b + '</option>'; }).join(''); }); }
  inp.addEventListener('focus', load, { once: true });
  function pick() {
    var v = norm(inp.value); cur = null;
    for (var i = 0; i < models.length; i++) if (norm(models[i].n) === v) { cur = models[i]; break; }
    if (!cur && v.length >= 2) for (var j = 0; j < models.length; j++) if (norm(models[j].n).indexOf(v) === 0) { cur = models[j]; break; }
    gs.innerHTML = cur ? cur.g.map(function (g) { return '<option value="' + g[0] + '">' + g[1] + (g[2].length ? ' (' + g[2][0] + '~' + g[2][g[2].length - 1] + ')' : '') + '</option>'; }).join('') : '<option value="">' + t('차종을 먼저 고르세요') + '</option>';
    gs.disabled = !cur; if (cur) gs.selectedIndex = cur.g.length - 1; years();
  }
  function years() {
    var g = cur && cur.g.filter(function (x) { return x[0] === gs.value; })[0];
    ys.innerHTML = g && !g[2].length ? '<option value="0">' + t('전 연식 (단가표 기준)') + '</option>' : g ? g[2].slice().reverse().map(function (y) { return '<option>' + y + '</option>'; }).join('') : '<option value="">' + t('세대를 먼저 고르세요') + '</option>';
    ys.disabled = !g;
  }
  inp.addEventListener('input', function () { load().then(pick); });
  inp.addEventListener('change', function () { load().then(pick); });
  gs.addEventListener('change', years);
  function won(v) { if (FOREIGN) return (v * 10000).toLocaleString(LANG === 'ru' ? 'ru-RU' : 'en-US') + t('원 단위'); return v >= 10000 ? (Math.floor(v / 10000) + '억' + (v % 10000 ? ' ' + (v % 10000).toLocaleString() + '만원' : '원')) : v.toLocaleString() + '만원'; }
  function range(a, b) { return FOREIGN ? won(a) + ' – ' + won(b) : a + '~' + b + '만원'; }
  function show(d) {
    var gap = d.exportMax - d.scrap, times = d.scrap > 0 ? Math.round(d.exportMax / d.scrap * 10) / 10 : 0;
    var label = d.real ? tf('수출업자 {n}곳 공개 최고가', { n: d.real }) : d.sample ? t('참고 시세') : t('등록된 수출 매입가 없음');
    var noS = d.scrapSrc === 'none', noE = !d.exportMax, yl = d.year ? tf('{year}년식', { year: d.year }) : t('전 연식');
    var max = Math.max(d.exportMax, d.scrapHigh, 1);
    var scrapNote = d.scrapSrc === 'sheet' ? tf('제휴 폐차업체 매입 단가 {range}', { range: range(d.scrapLow, d.scrapHigh) }) + (d.scrapAlt ? ' · ' + tf('LPG·디젤 {range}', { range: range(d.scrapAlt[0], d.scrapAlt[1]) }) : '') : noS ? t('제휴 폐차업체 단가표에 없는 차량') : d.scrapSrc === 'web' ? tf('웹 시세 · {cls} {range}', { cls: d.scrapClass, range: range(d.scrapLow, d.scrapHigh) }) : tf('계산값 · {range} · 공차중량 약 {w}kg 기준', { range: range(d.scrapLow, d.scrapHigh), w: d.weight.toLocaleString() });
    var gapHtml = noS && noE ? '<p class="calc-gap calc-gap-s">' + t('폐차·수출 시세가 모두 없는 차량입니다. 가격확정 요청으로 실제 매입가를 받아 보세요.') + '</p>'
      : noS ? '<p class="calc-gap calc-gap-s">' + t('수출 시세만 있고 폐차 시세는 없는 차량입니다.') + '</p>'
      : noE ? '<p class="calc-gap calc-gap-s">' + t('폐차 시세만 있고 수출 시세는 없는 차량입니다. 수출 가능 여부는 상담으로 확인하세요.') + '</p>'
      : d.exportMax > d.scrapHigh ? '<p class="calc-gap">' + tf('폐차보다 <b>약 {gap} 더</b>{times} 받을 수 있어요', { gap: won(gap), times: times >= 2 ? tf(' (약 {t}배)', { t: times }) : '' }) + (d.sample ? ' <small>' + t('(참고 시세 기준)') + '</small>' : '') + '</p>'
      : d.exportMax ? '<p class="calc-gap calc-gap-s">' + t('이 차는 폐차와 큰 차이가 없을 수 있어요. 가격확정 요청으로 실제 매입가를 받아 보세요.') + '</p>' : '';
    var srcHtml = d.scrapSrc === 'sheet' ? '<p class="calc-src">' + t('폐차 가격: 제휴 폐차업체 단가표 기준(정품촉매·알루미늄휠·수도권·운행 가능 차량). 철휠 -5만원, 지방 탁송비 -5만~15만원, 엔진불량·견인 차량은 별도 상담.') + '</p>' : d.scrapSrc === 'web' ? '<p class="calc-src">' + tf('폐차 시세 출처: {list} ({date} 확인)', { list: d.scrapSources.map(function (x) { return '<a href="' + x.url + '" target="_blank" rel="noopener nofollow">' + x.name + '</a>'; }).join(', '), date: d.scrapChecked }) + '</p>' : '';
    out.innerHTML = '<p class="calc-car">' + d.maker + ' ' + d.model + ' · ' + d.gen + ' · ' + yl + '</p>' +
      '<div class="calc-bars"><div class="cb cb-scrap"><span>' + t('폐차하면') + '</span><div class="bar"><i style="width:' + (noS ? 0 : Math.max(4, d.scrap / max * 100)) + '%"></i></div><b>' + (noS ? t('시세 없음') : tf('약 {v}', { v: won(d.scrap) })) + '</b><small>' + scrapNote + '</small></div>' +
      '<div class="cb cb-exp"><span>' + t('수출로 팔면') + '</span><div class="bar"><i style="width:' + (d.exportMax ? Math.max(4, d.exportMax / max * 100) : 0) + '%"></i></div><b>' + (d.exportMax ? won(d.exportMax) : t('시세 없음')) + '</b><small>' + label + '</small></div></div>' +
      gapHtml + srcHtml + '<div class="calc-acts"><a class="btn btn-gold" href="' + BASE + d.quote + '">' + t('사진 올리고 확정 매입가 받기') + '</a><a class="btn btn-line" href="' + BASE + d.url + '">' + t('수출 매입가·조건 자세히') + '</a><button type="button" class="btn btn-line" data-share>' + t('결과 공유') + '</button></div>';
    out.hidden = false;
    var sb = out.querySelector('[data-share]'), link = location.origin + BASE + '/?calc=' + encodeURIComponent(cur.s + '|' + gs.value + '|' + d.year) + '#calc';
    var text = tf('{model} {year}년식, 폐차하면 약 {scrap}{exp} — 오토가이드에서 확인', { model: d.model, year: d.year || t('전 연식'), scrap: noS ? t('시세 없음') : won(d.scrap), exp: d.exportMax ? tf(' / 수출로 팔면 {x}', { x: won(d.exportMax) }) : '' });
    sb.onclick = function () { if (navigator.share) navigator.share({ title: t('폐차 vs 수출 비교'), text: text, url: link }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + link).then(function () { sb.textContent = t('링크 복사됨'); }); };
    if (window.gtag) gtag('event', 'calc', { model: cur.s, year: d.year });
  }
  function run() {
    if (!cur || !gs.value || !ys.value) { out.hidden = false; out.innerHTML = '<p class="calc-err">' + t('차종·세대·연식을 모두 골라 주세요.') + '</p>'; return; }
    fetch(BASE + '/api/calc?m=' + encodeURIComponent(cur.s) + '&g=' + encodeURIComponent(gs.value) + '&y=' + ys.value).then(function (r) { return r.json(); }).then(function (d) { if (d.error) { out.hidden = false; out.innerHTML = '<p class="calc-err">' + d.error + '</p>'; } else show(d); });
  }
  f.addEventListener('submit', run);
  // 공유 링크로 들어온 경우 자동 계산
  var pre = new URLSearchParams(location.search).get('calc');
  if (pre) { var a = pre.split('|'); load().then(function () { cur = models.filter(function (m) { return m.s === a[0]; })[0]; if (!cur) return; inp.value = cur.n; pick(); gs.value = a[1]; years(); ys.value = a[2]; run(); f.parentNode.scrollIntoView(); }); }
})();

// 홈: 광고 등록 카드 높이를 첫 카드(찐 최고가)와 똑같이 맞춤
(function () {
  var a = document.querySelector('.top-sec .promo'), b = document.querySelector('.ad-sec .promo');
  if (!a || !b) return;
  function sync() { b.style.minHeight = ''; b.style.minHeight = a.getBoundingClientRect().height + 'px'; }
  sync(); window.addEventListener('load', sync); window.addEventListener('resize', sync);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sync);
  setTimeout(sync, 600);
})();
