// 오토가이드 서버 — 외부 패키지 없이 Node.js만으로 동작
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const db = require('./lib/db');
const V = require('./lib/views');
const A = require('./lib/admin');
const i18n = require('./lib/i18n');
const TR = require('./lib/translate');
const Q = require('./lib/quotes');
const P = require('./lib/partners');
const DL = require('./lib/deals');

db.load();
const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.mp4': 'video/mp4' };

// ── 쿠키 세션 (서명된 쿠키) ──
const SECRET = process.env.SESSION_SECRET || db.get().secret;
function sign(v) { return v + '.' + crypto.createHmac('sha256', SECRET).update(v).digest('base64url'); }
function unsign(s) {
  if (!s) return null; const i = s.lastIndexOf('.'); if (i < 0) return null;
  const v = s.slice(0, i);
  const a = Buffer.from(sign(v)), b = Buffer.from(s);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? v : null;
}
function cookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
function setCookie(res, name, val, days) { const prev = res.getHeader('Set-Cookie') || []; res.setHeader('Set-Cookie', [...prev, `${name}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.round(days * 86400)}${secure}`]); }
function session(req, name) { const v = unsign(cookies(req)[name]); if (!v) return null; const [id, exp] = v.split('|'); return Number(exp) > Date.now() ? id : null; }
function login(res, name, id, days) { setCookie(res, name, sign(`${id}|${Date.now() + days * 86400000}`), days); }

// ── 요청 본문 ──
function body(req, limit = 12 * 1024 * 1024) {
  return new Promise((ok, no) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { no(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if ((req.headers['content-type'] || '').includes('application/json')) { try { return ok(JSON.parse(raw || '{}')); } catch { return ok({}); } }
      const o = {}; for (const [k, v] of new URLSearchParams(raw)) { if (k in o) o[k] = [].concat(o[k], v); else o[k] = v; } ok(o);
    });
    req.on('error', no);
  });
}

function send(res, code, html, type = 'text/html; charset=utf-8', extra = {}) {
  if (type.startsWith('text/html') && typeof html === 'string') html = i18n.localizeHtml(html, (i18n.als.getStore() || {}).path || '/');
  res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN', ...extra });
  res.end(html);
}
const fmtDay = (t) => { const x = new Date(t + 9 * 3600e3); return `${x.getUTCFullYear()}.${x.getUTCMonth() + 1}.${x.getUTCDate()}`; };
const redirect = (res, to) => { if (to.startsWith('/') && !to.startsWith('/admin')) to = i18n.prefix() + (to === '/' && i18n.prefix() ? '' : to); res.writeHead(303, { Location: to || '/' }); res.end(); };
const flash = (res, msg) => setCookie(res, 'flash', msg, 0.01);
function takeFlash(req, res) { const f = cookies(req).flash; if (f) setCookie(res, 'flash', '', 0); return f || ''; }

function serveFile(res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'not found', 'text/plain');
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const m = /^bytes=(\d*)-(\d*)$/.exec((res.req && res.req.headers.range) || '');
    if (m && (m[1] || m[2])) { // 영상 이어보기(아이폰 사파리는 Range 요청 필수)
      let start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]); let end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  });
}

// 로그인 시도 제한
const tries = new Map();
function limited(ip) { const t = tries.get(ip) || { n: 0, at: Date.now() }; if (Date.now() - t.at > 600000) { t.n = 0; t.at = Date.now(); } t.n++; tries.set(ip, t); return t.n > 20; }

const clean = (s, max = 2000) => String(s == null ? '' : Array.isArray(s) ? s[0] : s).replace(/\r\n/g, '\n').trim().slice(0, max);

// ── 라우터 ──
async function handle(req, res) {
  const url0 = new URL(req.url, 'http://x');
  const lm = url0.pathname.match(/^\/(en|ru|ar)(?=\/|$)/);
  const lang = lm ? lm[1] : 'ko';
  const url = new URL((lm ? url0.pathname.slice(3) || '/' : url0.pathname) + url0.search, 'http://x');
  const p = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
  return i18n.als.run({ lang, path: p === '/' ? '/' : p + (url.search && /^\/(inquiry|register)$/.test(p) ? url.search : '') }, () => route(req, res, url, p));
}

async function route(req, res, url, p) {
  const q = Object.fromEntries(url.searchParams);
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const uid = session(req, 'ag');
  let user = uid ? db.user(uid) : null;
  if (user && user.status === 'blocked') user = null;
  if (user && user.type === 'exporter') user._qpending = Q.pendingCount(user.id);
  const isAdmin = session(req, 'agadm') === 'admin';
  const d = db.get();

  // 영업 파트너 링크(?p=코드) 방문 기록
  if (req.method === 'GET' && q.p) { const t = P.track(q, cookies(req).agp); if (t) setCookie(res, 'agp', t.code, t.days); }
  const agp = cookies(req).agp || '';

  // 다른 사이트에서 보낸 POST 차단
  if (req.method === 'POST') {
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, 'forbidden', 'text/plain');
  }

  // 준비중 모드 — 관계자 비밀번호 입력
  // 관계자 비밀번호 기본 4430 (예전 기본값 3944는 4430으로 바뀜)
  const staffPw = String((d.settings.staffPw && d.settings.staffPw !== '3944') ? d.settings.staffPw : '4430');
  if (p === '/staff-login' && req.method === 'POST') {
    if (limited(ip)) return send(res, 429, V.maintenancePage(d.settings.phone || '1551-9335', '잠시 후 다시 시도하세요.'), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
    const b = await body(req);
    if (staffPw && clean(b.password, 100) === staffPw) { login(res, 'agstaff', 'staff:' + staffPw, 30); return redirect(res, '/'); }
    return send(res, 200, V.maintenancePage(d.settings.phone || '1551-9335', '비밀번호가 맞지 않습니다.'), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  }
  const isStaff = !!staffPw && session(req, 'agstaff') === 'staff:' + staffPw;

  // 준비중 모드: 관리자 외에는 모든 화면을 막고 안내 팝업만 보여 줌
  if (d.settings.maintenance && !isAdmin && !isStaff && !p.startsWith('/admin') && p !== '/healthz' && p !== '/favicon.ico' && !/^\/(style\.css|app\.js|img\/[\w.-]+|manifest\.webmanifest|sw\.js|offline|apple-touch-icon\.png)$/.test(p)) {
    if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8');
    // 카카오톡·SNS 미리보기 봇에는 200으로 응답해 링크 미리보기(이미지·제목)가 나오게 함
    const bot = /kakaotalk-scrap|facebookexternalhit|Twitterbot|Slackbot|TelegramBot|Discordbot|LinkedInBot|WhatsApp|line-poker|Yeti|Daum/i.test(req.headers['user-agent'] || '');
    return send(res, bot ? 200 : 503, V.maintenancePage(d.settings.phone || '1551-9335'), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store', 'Retry-After': '86400', 'X-Robots-Tag': 'noindex' });
  }

  // 정적 파일
  if (p.startsWith('/uploads/q/')) return serveFile(res, path.join(db.UPLOAD_DIR, 'q', path.basename(p)), 'private, max-age=86400');
  if (p.startsWith('/uploads/')) return serveFile(res, path.join(db.UPLOAD_DIR, path.basename(p)), 'public, max-age=86400');
  if (/^\/video\/ag\d\.(mp4|jpg)$/.test(p)) return serveFile(res, path.join(PUBLIC, p), 'public, max-age=604800');
  // 폐차 vs 수출 계산기
  if (p === '/api/calc-models') {
    const L = s2 => (i18n.cur() === 'ko' ? s2 : i18n.tr(s2, i18n.cur()));
    const list = d.catalog.map(m => ({ s: m.slug, n: L(m.name), b: L(m.maker), c: m.category, g: m.generations.map(g => [g.id, L(g.name), g.years]) }))
      .concat([...require('./lib/pricesheet').ONLY.values()].map(m => ({ s: m.slug, n: L(m.name), b: L(m.maker), c: m.category, g: m.gens.map(g => [g.id, L(g.name), g.years]) })));
    return send(res, 200, JSON.stringify(list), 'application/json; charset=utf-8', { 'Cache-Control': 'public, max-age=600' });
  }
  if (p === '/api/calc') {
    const m = db.model(q.m || ''), g = m && db.genOf(m, q.g || ''), y = parseInt(q.y, 10);
    const lang = i18n.cur(), L = s2 => (lang === 'ko' ? s2 : i18n.tr(s2, lang));
    // 단가표에만 있는 차: 폐차 시세만 있고 수출 시세는 없음
    const om = require('./lib/pricesheet').ONLY.get(q.m || ''), og = om && om.gens.find(x => x.id === q.g);
    if (og && (og.years.length ? og.years.includes(y) : y === 0)) {
      const inq = '/inquiry?type=scrap';
      return send(res, 200, JSON.stringify({ model: L(om.name), maker: L(om.maker), gen: L(og.name), year: y, exportMax: 0, real: 0, sample: false,
        scrap: Math.round((og.lo + og.hi) / 2), scrapLow: og.lo, scrapHigh: og.hi, scrapSrc: 'sheet', scrapAlt: og.alo ? [og.alo, og.ahi] : null, url: inq, quote: inq }), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' });
    }
    const CLS = { '경차': ['Compact', 'Малолитражка', 'سيارة صغيرة'], '소형·중형 승용·소형 SUV': ['Small/mid car, small SUV', 'Малый/средний легковой, малый SUV', 'سيارة صغيرة/متوسطة، SUV صغيرة'], '대형 승용·중대형 SUV': ['Large car, mid/large SUV', 'Большой легковой, средний/большой SUV', 'سيارة كبيرة، SUV متوسطة/كبيرة'], '1톤 화물(포터·봉고급)': ['1-ton truck (Porter/Bongo class)', 'Грузовик 1 т (класс Porter/Bongo)', 'شاحنة 1 طن (فئة Porter/Bongo)'], '승합(스타렉스급)': ['Van (Starex class)', 'Минивэн (класс Starex)', 'فان (فئة Starex)'] };
    const LC = c => (lang === 'ko' || !CLS[c] ? c : CLS[c][i18n.LANGS[lang].idx]);
    if (!m || !g || !g.years.includes(y)) return send(res, 400, JSON.stringify({ error: lang === 'ko' ? '차종·세대·연식을 선택하세요.' : 'Please choose the model, generation and year.' }), 'application/json; charset=utf-8');
    const list = db.adsFor(m.id, g.id, y), real = list.filter(a => !a.sample);
    const top = real.length ? Math.max(...real.map(a => a.price)) : list.length ? Math.max(...list.map(a => a.price)) : 0;
    const SP = require('./lib/sampleprices'), w = SP.weight(m, g);
    const ps = require('./lib/pricesheet').get(g.id, y);
    const sc = ps ? { scrap: Math.round((ps.lo + ps.hi) / 2), scrapLow: ps.lo, scrapHigh: ps.hi, scrapSrc: 'sheet', scrapAlt: ps.alo ? [ps.alo, ps.ahi] : null }
      : { scrap: 0, scrapLow: 0, scrapHigh: 0, scrapSrc: 'none' };
    return send(res, 200, JSON.stringify({ model: L(m.name), maker: L(m.maker), gen: L(g.name), year: y, exportMax: top, real: real.length, sample: !real.length && !!list.length,
      weight: w, ...sc,
      url: `/car/${m.slug}/${g.id}/${y}`, quote: `/quote/new?model=${encodeURIComponent(m.slug)}&gen=${encodeURIComponent(g.id)}&year=${y}` }), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' });
  }
  // 웹앱(PWA)
  if (p === '/manifest.webmanifest') return send(res, 200, JSON.stringify(V.manifest()), 'application/manifest+json; charset=utf-8', { 'Cache-Control': 'public, max-age=86400' });
  if (p === '/sw.js') return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'sw.js'), 'utf8').replace(/__VERSION__/g, V.VERSION), 'text/javascript; charset=utf-8', { 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
  if (p === '/apple-touch-icon.png') return serveFile(res, path.join(PUBLIC, 'img/apple-touch-icon.png'), 'public, max-age=604800');
  if (p === '/offline') return send(res, 200, V.offlinePage(), 'text/html; charset=utf-8', { 'Cache-Control': 'no-cache' });
  if (/^\/(style\.css|app\.js|img\/[\w.-]+)$/.test(p)) return serveFile(res, path.join(PUBLIC, p), 'public, max-age=604800');
  if (p === '/favicon.ico') return serveFile(res, path.join(PUBLIC, 'img/favicon.svg'), 'public, max-age=604800');
  if (p === '/healthz') return send(res, 200, 'ok', 'text/plain');

  // 검색엔진·AI용
  if (p === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /my\nDisallow: /login\nDisallow: /register\nDisallow: /quote\nDisallow: /uploads/q/\n\n# AI 검색 허용\nUser-agent: GPTBot\nAllow: /\nUser-agent: OAI-SearchBot\nAllow: /\nUser-agent: ChatGPT-User\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\nUser-agent: Claude-SearchBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\nUser-agent: Yeti\nAllow: /\n\nSitemap: ${V.abs('/sitemap.xml')}\n`, 'text/plain; charset=utf-8');
  if (p === '/sitemap.xml') return send(res, 200, sitemap(), 'application/xml; charset=utf-8');
  if (p === '/rss.xml') return send(res, 200, rss(), 'application/rss+xml; charset=utf-8');
  if (p === '/llms.txt') return send(res, 200, llms(), 'text/plain; charset=utf-8');

  // 공개 페이지
  if (p === '/' && req.method === 'GET') return send(res, 200, V.home(user));
  let m;
  if ((m = p.match(/^\/cars\/(domestic|import|commercial|heavy)$/))) return send(res, 200, V.carsPage(m[1], user));
  if ((m = p.match(/^\/car\/([a-z0-9-]+)$/))) { const mo = db.model(m[1]); return mo ? send(res, 200, V.modelPage(mo, user)) : notFound(res, user); }
  if ((m = p.match(/^\/car\/([a-z0-9-]+)\/([a-z0-9-]+)\/(\d{4})$/))) {
    const mo = db.model(m[1]); const g = db.genOf(mo, m[2]); const y = Number(m[3]);
    if (!mo || !g || !g.years.includes(y)) return notFound(res, user);
    const myTokens = (cookies(req).agq || '').split(',').concat(user ? Q.list().filter(x => x.userId === user.id).map(x => x.token) : []);
    return send(res, 200, V.yearPage(mo, g, y, user, Q.yearBox(mo, g, y, db.adsFor(mo.id, g.id, y), myTokens)));
  }
  if (p === '/api/call' && req.method === 'POST') { const b = await body(req, 2000); const a = d.ads.find(x => x.id === b.id); if (a) { a.views = (a.views || 0) + 1; db.save(); } return send(res, 204, ''); }
  if (p === '/inquiry') {
    if (req.method === 'GET') return send(res, 200, V.inquiryPage(V.INQ[q.type] ? q.type : 'etc', user));
    if (limited(ip)) return send(res, 429, V.inquiryPage('etc', user, { error: '잠시 후 다시 시도하세요.' }));
    const b = await body(req, 9 * 1024 * 1024); const type = V.INQ[b.type] ? b.type : 'etc';
    const who = V.INQ[type][2];
    if ((who === 'exporter' && (!user || user.type !== 'exporter')) || (who === 'member' && !user)) return redirect(res, '/inquiry?type=' + type);
    const v = { name: clean(b.name, 40), phone: clean(b.phone, 30), car: clean(b.car, 100), content: clean(b.content, 3000) };
    if (type === 'partner') { v.kind = ['제휴 제안', '팝업 광고', '배너 광고', '기타'].includes(b.kind) ? b.kind : '기타'; v.email = clean(b.email, 100); }
    if (type === 'scrap') {
      const SC = V.SCRAP, pick = (k, list) => list.includes(b[k]) ? b[k] : '';
      const R = require('./lib/regions').byName(b.sido);
      Object.assign(v, { year: /^(19|20)\d\d$|^1990년 이전$/.test(b.year || '') ? b.year : '', fuel: pick('fuel', SC.fuel), drive: pick('drive', SC.drive), alloy: pick('alloy', SC.alloy), wd: pick('wd', SC.wd), seats: clean(b.seats, 4).replace(/[^0-9]/g, '').slice(0, 2),
        sido: R ? R.short : '', sgg: R && R.sgg.includes(b.sgg) ? b.sgg : '', carNo: clean(b.carNo, 20), km: clean(b.km, 12).replace(/[^0-9]/g, ''),
        owner: pick('owner', SC.owner), lien: pick('lien', SC.lien), cond: [].concat(b.cond || []).filter(x => SC.cond.includes(x)), when: pick('when', SC.when) });
      if (!v.name || !v.phone || !v.car || !v.year || !v.fuel || !v.drive || !v.alloy || !v.sgg || b.agree !== '1') return send(res, 200, V.inquiryPage(type, user, { error: '필수 항목(차량명·연식·연료·운행 여부·알루미늄휠·지역)을 모두 고르고 동의해 주세요.', values: v }));
      v.photos = [];
      const QD = path.join(db.UPLOAD_DIR, 'q'); fs.mkdirSync(QD, { recursive: true });
      for (const dataUrl of [].concat(b.photo || []).slice(0, 5)) {
        const mm = String(dataUrl).match(/^data:image\/(jpeg|png|webp);base64,(.+)$/); if (!mm) continue;
        const buf = Buffer.from(mm[2], 'base64'); if (buf.length > 3 * 1024 * 1024) continue;
        const name = 's' + db.id() + '.' + (mm[1] === 'jpeg' ? 'jpg' : mm[1]); fs.writeFileSync(path.join(QD, name), buf); v.photos.push('/uploads/q/' + name);
      }
      v.car = `${v.car} · ${v.year}`;
      v.content = [`연료 ${v.fuel} · ${v.drive} · 알루미늄휠 ${v.alloy}`, (v.wd || v.seats) && [v.wd && `구동 ${v.wd}`, v.seats && `${v.seats}인승`].filter(Boolean).join(' · '), `지역 ${v.sido} ${v.sgg}`, v.carNo && `차량번호 ${v.carNo}`, v.km && `주행 ${Number(v.km).toLocaleString()}km`, v.owner && `명의 ${v.owner}`, v.lien && `압류·저당 ${v.lien}`, v.cond.length && `상태 ${v.cond.join(', ')}`, v.when && `희망 시기 ${v.when}`, v.content].filter(Boolean).join('\n');
    }
    if (!v.name || !v.phone || !v.car || b.agree !== '1') return send(res, 200, V.inquiryPage(type, user, { error: '모든 항목을 입력하고 동의해 주세요.', values: v }));
    d.inquiries = d.inquiries || [];
    d.inquiries.push({ id: db.id(), type, ...v, userId: user ? user.id : null, status: 'new', createdAt: Date.now() });
    db.save();
    return send(res, 200, V.inquiryPage(type, user, { msg: '접수되었습니다. 빠르게 연락드리겠습니다.' }));
  }
  if (p === '/ins' && req.method === 'POST') {
    const b = await body(req, 10000); const type = V.INS[b.type] ? b.type : 'carins';
    if (limited(ip)) return send(res, 429, V.insDonePage(type, user, '잠시 후 다시 시도하세요.'));
    const birth = String(b.birth || '').replace(/\D/g, ''), phone = clean(b.phone, 20);
    const v = { name: clean(b.name, 40), phone, birth, sex: b.sex === '여' ? '여' : b.sex === '남' ? '남' : '' };
    if (!v.name || !/^0\d{8,10}$/.test(phone.replace(/\D/g, '')) || !/^(\d{6}|\d{8})$/.test(birth) || !v.sex || b.agree !== '1' || b.agree3 !== '1') return send(res, 200, V.insDonePage(type, user, '이름, 연락처, 생년월일, 성별을 정확히 입력하고 필수 항목에 동의해 주세요.'));
    const extra = type === 'carins' ? { carNo: clean(b.carNo, 20), expire: clean(b.expire, 10) } : { job: clean(b.job, 40), use: clean(b.use, 30) };
    const content = [`생년월일 ${birth} · ${v.sex}`, type === 'carins' ? (extra.expire ? `보험 만기 ${extra.expire}` : '') : [extra.job && `직업 ${extra.job}`, extra.use && `용도 ${extra.use}`].filter(Boolean).join(' · '), '개인정보 수집·이용, 제3자 제공 동의'].filter(Boolean).join('\n');
    d.inquiries = d.inquiries || [];
    d.inquiries.push({ id: db.id(), type, name: v.name, phone, car: type === 'carins' ? (extra.carNo || '-') : '-', content, ins: { ...v, ...extra }, consentAt: Date.now(), userId: user ? user.id : null, status: 'new', createdAt: Date.now() });
    db.save();
    return send(res, 200, V.insDonePage(type, user));
  }
  if (p === '/info' || p === '/info/') { if (i18n.cur() !== 'ko') { res.writeHead(302, { Location: '/info' }); return res.end(); } return send(res, 200, V.infoListPage(user, q.tag || '')); }
  if (p.startsWith('/info/')) { const a = require('./lib/info').get(p.slice(6)); if (!a || i18n.cur() !== 'ko') return notFound(res, user); return send(res, 200, V.infoPage(a, user)); }
  if (p === '/scam') { return send(res, 200, V.scamPage(user)); }

  // 가격확정 요청 (판매자)
  if (p === '/quote/new') {
    const mo = db.model(q.model || ''); const g = db.genOf(mo, q.gen || ''); const y = Number(q.year);
    if (!mo || !g || !g.years.includes(y) || !db.adsFor(mo.id, g.id, y).length) return notFound(res, user);
    return send(res, 200, Q.newPage(mo, g, y, user, new Set(db.adsFor(mo.id, g.id, y).filter(a => a.userId).map(a => a.userId)).size || db.adsFor(mo.id, g.id, y).length, P.refOf(agp, user && user.ref)));
  }
  if (p === '/quote' && req.method === 'POST') {
    if (limited(ip)) return send(res, 429, JSON.stringify({ error: '잠시 후 다시 시도하세요.' }), 'application/json');
    const b = await body(req, 40 * 1024 * 1024);
    b._ref = P.refOf(b.ref, agp, user && user.ref);
    const r = await Q.create(b, user, ip);
    if (r.error) return send(res, 400, JSON.stringify({ error: r.error }), 'application/json');
    const toks = (cookies(req).agq || '').split(',').filter(Boolean).slice(-30); toks.push(r.q.token);
    setCookie(res, 'agq', toks.join(','), 365);
    flash(res, r.q.targets.length ? `요청이 접수되어 수출업자 ${r.q.targets.length}곳에 전달되었습니다. 확정 매입가가 도착하면 이 페이지에 표시됩니다.` : '요청이 접수되었습니다. 오토가이드가 수출업자들에게 확인해 확정 매입가를 받아 드립니다. 도착하면 이 페이지에 표시됩니다.');
    return send(res, 200, JSON.stringify({ ok: true, url: i18n.prefix() + '/quote/' + r.q.token }), 'application/json');
  }
  if ((m = p.match(/^\/quote\/([\w-]{10,})(?:\/(select|done|cancel|review))?$/))) {
    const qt = Q.byToken(m[1]); if (!qt) return notFound(res, user);
    if (!m[2]) return send(res, 200, Q.statusPage(qt, user, takeFlash(req, res)), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    if (req.method !== 'POST') return redirect(res, '/quote/' + qt.token);
    const b = await body(req, 5000);
    if (m[2] === 'select' && qt.status === 'open' && !qt.selected && qt.offers.some(o => o.id === b.offer)) { qt.selected = b.offer; flash(res, '업체를 선택했습니다. 이제 서로 연락처가 공개됩니다.'); }
    if (m[2] === 'done' && qt.selected && qt.status !== 'done') { DL.complete(qt, 'seller'); flash(res, DL.on() ? '거래 완료 처리했습니다. 아래에서 거래 후기와 업체 평점을 남겨 주세요.' : '거래 완료 처리했습니다. 이용해 주셔서 감사합니다!'); }
    if (m[2] === 'review' && DL.on() && qt.status === 'done' && !qt.review) { const r = parseInt(b.rating, 10); if (r >= 1 && r <= 5) { qt.review = { rating: r, text: clean(b.text, 500), at: Date.now() }; flash(res, '후기를 남겨 주셔서 감사합니다!'); } }
    if (m[2] === 'cancel' && !qt.selected) { qt.status = 'cancel'; flash(res, '요청을 취소했습니다.'); }
    qt.updatedAt = Date.now(); db.save();
    return redirect(res, '/quote/' + qt.token);
  }
  if (p === '/terms') return send(res, 200, V.textPage('이용약관', 'terms', user, '/terms'));
  if (p === '/privacy') return send(res, 200, V.textPage('개인정보처리방침', 'privacy', user, '/privacy'));

  // 회원
  if (p === '/login') {
    if (req.method === 'GET') return send(res, 200, V.authPage('login', {}, user));
    if (limited(ip)) return send(res, 429, V.authPage('login', { error: '잠시 후 다시 시도하세요.' }));
    const b = await body(req);
    const u = d.users.find(x => x.loginId.toLowerCase() === clean(b.loginId).toLowerCase());
    if (!u || !db.checkPw(clean(b.password, 200), u.pw)) return send(res, 200, V.authPage('login', { error: '아이디 또는 비밀번호가 맞지 않습니다.', values: b }));
    if (u.status === 'blocked') return send(res, 200, V.authPage('login', { error: '이용이 정지된 계정입니다. 고객센터로 문의하세요.' }));
    login(res, 'ag', u.id, 60);
    if (u.mustChange) return redirect(res, '/my/password');
    return redirect(res, q.next && q.next.startsWith('/') ? q.next : '/my');
  }
  if (p === '/partner') { return send(res, 200, P.landing(V, user)); }
  if (p === '/find') {
    const mode = (req.method === 'POST' ? null : q.mode) === 'pw' ? 'pw' : 'id';
    if (req.method === 'GET') return send(res, 200, V.findPage({ mode }, user));
    const b = await body(req); const m = b.mode === 'pw' ? 'pw' : 'id';
    if (limited(ip)) return send(res, 429, V.findPage({ mode: m, error: '잠시 후 다시 시도하세요.' }, user));
    const digits = x => String(x || '').replace(/\D/g, '');
    const vals = { loginId: clean(b.loginId, 40), name: clean(b.name, 40), phone: clean(b.phone, 30) };
    const match = u => u.name.trim() === vals.name && digits(u.phone) && digits(u.phone) === digits(vals.phone);
    if (!vals.name || digits(vals.phone).length < 7) return send(res, 200, V.findPage({ mode: m, error: '이름과 연락처를 정확히 입력하세요.', values: vals }, user));
    if (m === 'id') {
      const found = d.users.filter(match);
      if (!found.length) return send(res, 200, V.findPage({ mode: m, error: '입력하신 정보와 일치하는 회원이 없습니다.', values: vals }, user));
      return send(res, 200, V.findPage({ mode: m, found }, user));
    }
    const u = d.users.find(x => x.loginId.toLowerCase() === vals.loginId.toLowerCase() && match(x));
    if (!u) return send(res, 200, V.findPage({ mode: m, error: '아이디, 이름, 연락처가 일치하는 회원이 없습니다.', values: vals }, user));
    d.pwResets = (d.pwResets || []).filter(r => !(r.userId === u.id && r.status === 'new'));
    d.pwResets.push({ id: db.id(), userId: u.id, status: 'new', createdAt: Date.now() });
    db.save();
    return send(res, 200, V.findPage({ mode: m, msg: '요청이 접수되었습니다. 담당자가 확인 후 등록된 연락처로 임시 비밀번호를 알려 드립니다. 임시 비밀번호로 로그인한 뒤 새 비밀번호로 바꿔 주세요.' }, user));
  }
  if (p === '/register') {
    if (req.method === 'GET') return send(res, 200, V.authPage('register', { type: q.type }, user));
    if (limited(ip)) return send(res, 429, V.authPage('register', { error: '잠시 후 다시 시도하세요.' }));
    const b = await body(req);
    const v = { type: clean(b.type), loginId: clean(b.loginId, 40), name: clean(b.name, 40), phone: clean(b.phone, 30), company: clean(b.company, 60), bizNo: clean(b.bizNo, 20), country: V.COUNTRIES[clean(b.country)] ? clean(b.country) : '', lang: i18n.cur() };
    let terrErr = '';
    if (v.type === 'partner') {
      v.tier = b.tier === 'master' ? 'master' : 'agent';
      const r = P.checkTerr(null, v.tier, clean(b.sido, 20), String(b.areas || '').split('\n').map(x => clean(x, 40)));
      if (typeof r === 'string') terrErr = r; else { v.sido = r.sido; v.areas = r.areas; v.wish = `${P.TIER[v.tier]} · ${P.terrText(v)}`; }
    } else { const r = P.refOf(agp); if (r) v.ref = r; }
    const err =
      !V.MEMBER[v.type] ? '회원 구분을 선택하세요.' :
      !/^[A-Za-z0-9_.@-]{4,40}$/.test(v.loginId) ? '아이디는 영문·숫자 4자 이상입니다.' :
      d.users.some(u => u.loginId.toLowerCase() === v.loginId.toLowerCase()) ? '이미 사용 중인 아이디입니다.' :
      clean(b.password, 200).length < 6 ? '비밀번호는 6자 이상입니다.' :
      !v.name || !v.phone ? '이름과 연락처를 입력하세요.' :
      v.type === 'exporter' && !v.company ? '수출회원은 상호(업체명)를 입력하세요.' :
      v.type === 'partner' && terrErr ? terrErr :
      b.agree !== '1' ? '약관에 동의해 주세요.' : '';
    if (err) return send(res, 200, V.authPage('register', { error: err, values: v }));
    const u = { id: db.id(), ...v, pw: db.hashPw(clean(b.password, 200)), status: v.type === 'partner' || (v.type === 'exporter' && d.settings.requireApproval) ? 'pending' : 'active', createdAt: Date.now() };
    d.users.push(u); db.save();
    login(res, 'ag', u.id, 60);
    flash(res, u.type === 'exporter' ? '가입 완료! 바로 아래 접수창에서 첫 광고를 올리세요.' : u.type === 'partner' ? '파트너 신청이 접수되었습니다.' : '가입을 환영합니다!');
    return redirect(res, '/my');
  }
  if (p === '/logout' && req.method === 'POST') { setCookie(res, 'ag', '', 0); return redirect(res, '/'); }

  if (p === '/my' || p.startsWith('/my/')) {
    if (!user) return redirect(res, '/login?next=/my');
    if (p === '/my') {
      const edit = q.edit ? d.ads.find(a => a.id === q.edit && a.userId === user.id) : null;
      return send(res, 200, V.myPage(user, { msg: takeFlash(req, res), edit, prefill: { model: q.model, gen: q.gen, year: q.year } }), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
    }
    if (p === '/my/password') {
      if (req.method === 'GET') return send(res, 200, V.pwPage(user), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
      if (limited(ip)) return send(res, 429, V.pwPage(user, { error: '잠시 후 다시 시도하세요.' }));
      const b = await body(req); const np = clean(b.password, 200);
      const err = !db.checkPw(clean(b.current, 200), user.pw) ? (user.mustChange ? '임시 비밀번호가 맞지 않습니다.' : '현재 비밀번호가 맞지 않습니다.') : np.length < 6 ? '새 비밀번호는 6자 이상입니다.' : np !== clean(b.password2, 200) ? '새 비밀번호가 서로 다릅니다.' : '';
      if (err) return send(res, 200, V.pwPage(user, { error: err }));
      user.pw = db.hashPw(np); delete user.mustChange; db.save();
      flash(res, '비밀번호를 변경했습니다.');
      return redirect(res, '/my');
    }
    if (p === '/my/quotes' || p.startsWith('/my/quotes/')) {
      if (user.type !== 'exporter') return redirect(res, '/my');
      if (p === '/my/quotes') return send(res, 200, Q.inboxPage(user), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
      const mq = p.match(/^\/my\/quotes\/([\w]+)(\/offer|\/done)?$/); const qt = mq && Q.byId(mq[1]);
      if (!qt || !qt.targets.includes(user.id)) return redirect(res, '/my/quotes');
      if (!mq[2]) return send(res, 200, Q.exporterView(qt, user, takeFlash(req, res)), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
      if (mq[2] === '/done') {
        const o = qt.selected && qt.offers.find(x => x.id === qt.selected);
        if (req.method === 'POST' && DL.on() && o && o.userId === user.id && qt.status !== 'done') { const fee = DL.complete(qt, 'exporter'); db.save(); flash(res, `거래 완료 처리했습니다.${fee ? ` 수수료 ${DL.krw(fee)}이 적립금에서 차감되었습니다.` : ''}`); }
        return redirect(res, '/my/quotes/' + qt.id);
      }
      if (req.method !== 'POST' || qt.status !== 'open' || qt.selected) return redirect(res, '/my/quotes/' + qt.id);
      if (!DL.canOffer(user)) { flash(res, '거래 적립금이 부족해 확정 매입가를 보낼 수 없습니다. 적립금을 입금한 뒤 고객센터로 알려 주세요.'); return redirect(res, '/my/quotes/' + qt.id); }
      const b = await body(req, 10000);
      const price = Math.max(0, Math.min(1000000, parseInt(b.price, 10) || 0));
      const ex = qt.offers.find(o => o.userId === user.id);
      const data = { price, comment: clean(b.comment, 500), validDays: [1, 3, 7].includes(Number(b.validDays)) ? Number(b.validDays) : 3, createdAt: Date.now() };
      if (ex) Object.assign(ex, data); else qt.offers.push({ id: db.id(), userId: user.id, ...data });
      qt.updatedAt = Date.now(); db.save();
      flash(res, '확정 매입가를 판매자에게 보냈습니다. 판매자가 선택하면 연락처가 공개됩니다.');
      return redirect(res, '/my/quotes/' + qt.id);
    }
    if (user.type !== 'exporter' || user.status !== 'active') return redirect(res, '/my');
    if (req.method !== 'POST') return redirect(res, '/my');
    const b = await body(req);
    const mine = d.ads.filter(a => a.userId === user.id);
    if (p === '/my/ads') {
      const mo = db.model(clean(b.modelId)); const g = db.genOf(mo, clean(b.genId));
      if (!mo || !g) return send(res, 200, V.myPage(user, { error: '차종과 세대를 선택하세요.' }));
      const years = [].concat(b.years || []).map(Number).filter(y => g.years.includes(y));
      if (!years.length) return send(res, 200, V.myPage(user, { error: '년식을 하나 이상 선택하세요.' }));
      if (mine.length + years.length > 2000) return send(res, 200, V.myPage(user, { error: '광고 개수 한도를 초과했습니다.' }));
      const fresh = years.filter(y => !mine.some(a => a.genId === g.id && a.year === y)).length;
      if (!db.canPost(user, fresh)) return send(res, 200, V.myPage(user, { error: '지금은 광고를 더 등록할 수 없습니다. 고객센터(' + (d.settings.phone || '1551-9335') + ')로 문의해 주세요.' }));
      const until = db.periodEnd(user);
      const common = { userId: user.id, modelId: mo.id, genId: g.id, company: clean(b.company, 60), contact: clean(b.contact, 30), manager: clean(b.manager, 40), ...(await adText(b)) };
      let n = 0;
      for (const y of years) {
        const price = Math.max(0, Math.min(1000000, parseInt(b['price_' + y], 10) || 0));
        // 같은 차종·년식에 내 광고가 있으면 덮어쓰기 (중복 방지)
        const ex = mine.find(a => a.genId === g.id && a.year === y);
        if (ex) Object.assign(ex, common, { price, status: 'active', updatedAt: Date.now(), expiresAt: until });
        else { d.ads.push({ id: db.id(), ...common, year: y, price, status: 'active', createdAt: Date.now(), updatedAt: Date.now(), expiresAt: until, views: 0 }); if (d.settings.billingOn && user.coupon) user.coupon.used = (user.coupon.used || 0) + 1; }
        n++;
      }
      db.save();
      flash(res, `${g.name} ${years.join(', ')}년식 — ${n}건 광고가 등록되어 바로 노출됩니다! (${fmtDay(until)}까지 노출)`);
      return redirect(res, '/my');
    }
    if (p === '/my/ads/bump-all') { const until = db.periodEnd(user); mine.forEach(a => { a.updatedAt = Date.now(); if (until) a.expiresAt = until; }); db.save(); flash(res, until ? `전체 광고를 갱신했습니다. ${fmtDay(until)}까지 노출됩니다.` : '전체 광고를 오늘 날짜로 갱신했습니다.'); return redirect(res, '/my'); }
    if ((m = p.match(/^\/my\/ads\/([\w-]+)(?:\/(bump|toggle|delete))?$/))) {
      const a = mine.find(x => x.id === m[1]);
      if (!a) return redirect(res, '/my');
      if (m[2] === 'bump') { const until = db.periodEnd(user); a.updatedAt = Date.now(); if (until) a.expiresAt = until; flash(res, until ? `갱신했습니다. ${fmtDay(until)}까지 노출됩니다.` : '갱신했습니다.'); }
      else if (m[2] === 'toggle') { a.status = a.status === 'active' ? 'hidden' : 'active'; flash(res, '변경했습니다.'); }
      else if (m[2] === 'delete') { d.ads = d.ads.filter(x => x !== a); flash(res, '삭제했습니다.'); }
      else {
        const g = db.genOf(db.model(clean(b.modelId)), clean(b.genId));
        const y = Number([].concat(b.years || [])[0]);
        if (g && g.years.includes(y)) { a.modelId = clean(b.modelId); a.genId = g.id; a.year = y; a.price = Math.max(0, parseInt(b['price_' + y], 10) || 0); }
        Object.assign(a, { company: clean(b.company, 60), contact: clean(b.contact, 30), manager: clean(b.manager, 40), ...(await adText(b)), updatedAt: Date.now() });
        flash(res, '광고를 수정했습니다.');
      }
      db.save();
      return redirect(res, '/my');
    }
    return redirect(res, '/my');
  }

  // 관리자
  if (p === '/admin/login' && req.method === 'POST') {
    if (limited(ip)) return send(res, 429, A.loginPage('잠시 후 다시 시도하세요.'));
    const b = await body(req); const pw = clean(b.password, 200);
    if (!d.settings.adminPw) {
      if (process.env.ADMIN_PASSWORD) { if (pw !== process.env.ADMIN_PASSWORD) return send(res, 200, A.loginPage('비밀번호가 맞지 않습니다.')); }
      else if (pw.length < 8) return send(res, 200, A.loginPage('8자 이상 입력하세요.', true));
      d.settings.adminPw = db.hashPw(pw); db.save();
    } else if (!db.checkPw(pw, d.settings.adminPw)) return send(res, 200, A.loginPage('비밀번호가 맞지 않습니다.'));
    login(res, 'agadm', 'admin', 7);
    return redirect(res, '/admin');
  }
  if (p === '/admin/logout' && req.method === 'POST') { setCookie(res, 'agadm', '', 0); return redirect(res, '/'); }
  if (p.startsWith('/admin')) {
    if (!isAdmin) return send(res, 200, A.loginPage('', !d.settings.adminPw && !process.env.ADMIN_PASSWORD), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
    if (p === '/admin') return send(res, 200, A.page(q.tab || 'home', q, takeFlash(req, res)), 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
    if (p === '/admin/do' && req.method === 'POST') {
      const b = await body(req);
      const msg = A.act(b); db.save();
      flash(res, msg);
      return redirect(res, '/admin?tab=' + String(b.back || 'home').replace(/[^\w=&-]/g, ''));
    }
    if (p === '/admin/backup') { db.flush(); return send(res, 200, JSON.stringify(db.get(), null, 1), 'application/json', { 'Content-Disposition': `attachment; filename="autoguide-backup-${new Date().toISOString().slice(0, 10)}.json"` }); }
  }
  // 예전 사이트 주소(즐겨찾기·검색결과·홈화면 바로가기)로 들어오면 404 대신 새 홈으로 영구 이동
  const KNOWN = new Set(['car', 'cars', 'quote', 'my', 'login', 'register', 'logout', 'admin', 'inquiry', 'scam', 'terms', 'privacy', 'uploads', 'img']);
  if (req.method === 'GET' && (/\.(php|html?|asp|aspx|jsp|cgi)$/i.test(p) || !KNOWN.has(p.split('/')[1]))) {
    res.writeHead(301, { Location: i18n.prefix() || '/' }); return res.end();
  }
  return notFound(res, user);
}
// 광고 조건 문장: 외국어로 쓰면 한국어로 자동 번역하고 원문은 따로 보관
const AD_FIELDS = [['buyCond', 2000], ['addCond', 2000], ['deductCond', 2000], ['memo', 500], ['region', 60], ['country', 60]];
async function adText(b) {
  const lang = i18n.LANGS[b.lang] ? b.lang : 'ko';
  const out = {}; for (const [k, n] of AD_FIELDS) out[k] = clean(b[k], n);
  if (lang === 'ko' || !AD_FIELDS.some(([k]) => /[A-Za-zА-яء-ي]/.test(out[k]))) return { ...out, src: null };
  const src = { lang }; let ok = true;
  for (const [k] of AD_FIELDS) { src[k] = out[k]; const r = await TR.toKorean(out[k], lang); out[k] = r.text; ok = ok && r.ok; }
  return { ...out, src: { ...src, full: ok } };
}

const notFound = (res, user) => send(res, 404, V.errorPage(404, '페이지를 찾을 수 없습니다.', user));

// ── 사이트맵 / RSS / llms.txt ──
function sitemap() {
  const d = db.get(); const today = new Date().toISOString().slice(0, 10);
  const urls = [['/', '1.0', 'daily'], ['/cars/domestic', '0.9', 'daily'], ['/cars/import', '0.9', 'daily'], ['/cars/commercial', '0.9', 'daily'], ['/cars/heavy', '0.9', 'daily'], ['/scam', '0.8', 'weekly'], ['/info', '0.8', 'daily']];
  const infoUrls = require('./lib/info').all().map(a => [`/info/${a.slug}`, '0.7', 'monthly']);
  for (const m of d.catalog) urls.push([`/car/${m.slug}`, '0.8', 'daily']);
  const seen = new Set();
  for (const a of db.activeAds()) { const mo = db.model(a.modelId); const g = db.genOf(mo, a.genId); if (!mo || !g) continue; const u = `/car/${mo.slug}/${g.id}/${a.year}`; if (!seen.has(u)) { seen.add(u); urls.push([u, '0.7', 'daily']); } }
  const base = urls.slice();
  urls.push(...infoUrls);
  for (const l of i18n.FOREIGN) for (const [u, pr, f] of base) urls.push([`/${l}${u === '/' ? '' : u}`, pr, f]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, pr, f]) => `<url><loc>${V.esc(V.abs(u))}</loc><lastmod>${today}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join('\n')}\n</urlset>`;
}
function rss() {
  const ads = db.activeAds().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50);
  const items = ads.map(a => { const m = db.model(a.modelId); const g = db.genOf(m, a.genId); if (!m || !g) return ''; const u = V.abs(`/car/${m.slug}/${g.id}/${a.year}`); return `<item><title>${V.esc(`${g.name} ${a.year}년식 수출 매입가 ${V.won(a.price)}만원`)}</title><link>${u}</link><guid isPermaLink="false">${a.id}-${a.updatedAt}</guid><pubDate>${new Date(a.updatedAt).toUTCString()}</pubDate><description>${V.esc(`${a.company} · 매입조건: ${a.buyCond}`)}</description></item>`; }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>오토가이드 수출 중고차 바이어 매입가</title><link>${V.abs('/')}</link><description>${V.esc(V.S('seoDescription'))}</description><language>ko</language>${items}</channel></rss>`;
}
function llms() {
  const d = db.get();
  const lines = [`# 오토가이드 (AUTOGUIDE) — ${V.abs('/')}`, '', `> ${V.S('seoDescription')}`, '',
    '## 서비스 요약',
    '- 오토가이드는 오더를 받은 중고차 수출업자(바이어)가 수출용 중고차의 차종·세대·년식별 매입가격과 매입조건·가산조건·감가조건을 직접 공개하는 광고 플랫폼입니다.',
    '- 중고차 딜러, 폐차업자, 일반인은 차종 → 년식 → 가격을 눌러 바이어의 실제 매입가와 연락처를 무료로 확인합니다.',
    '- 핵심 메시지: 수출 중고차의 최고가는 오더 받은 바이어의 매입가입니다. "300만원 더 준다"는 견적은 현장 감가로 이어지는 경우가 많습니다.',
    '- 운영사는 중소벤처기업부 벤처기업 인증을 받은 벤처인증기업입니다.',
    '- 회원 구분: 일반회원, 수출회원(광고 등록), 중고차딜러, 폐차업자.', '',
    '## 차종별 매입가 페이지'];
  for (const [c, n] of Object.entries(V.CAT)) {
    lines.push('', `### ${n.name}`);
    for (const m of d.catalog.filter(x => x.category === c)) {
      const ads = db.activeAds().filter(a => a.modelId === m.id);
      const top = ads.reduce((mx, a) => Math.max(mx, a.price || 0), 0);
      lines.push(`- [${m.maker} ${m.name}](${V.abs('/car/' + m.slug)}): ${m.generations.map(g => g.name).join(', ')}${ads.length ? ` — 바이어 광고 ${ads.length}건, 최고 매입가 ${V.won(top)}만원` : ''}`);
    }
  }
  return lines.join('\n') + '\n';
}

http.createServer((req, res) => {
  handle(req, res).catch(e => { console.error(e); if (!res.headersSent) send(res, 500, V.errorPage(500, '일시적인 오류입니다. 잠시 후 다시 시도하세요.')); });
}).listen(PORT, () => console.log(`AUTOGUIDE running on :${PORT}`));
