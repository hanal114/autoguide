// 다국어 처리 — 한국어(기본) / English / Русский / العربية
// 한국어로 만든 화면을 사전으로 바꿔서 외국어 페이지를 만든다. 사전에 없는 문장은 번역 API(설정 시)로 채운다.
const { AsyncLocalStorage } = require('async_hooks');
const { TEXTS, TICKER, D, P, JS_ROWS } = require('./i18n-data');
// 화면 스크립트 전용 문구 (페이지 HTML에는 적용 안 함)
const JSMAP = { en: new Map(), ru: new Map(), ar: new Map() };
for (const [ko, en, ru, ar] of JS_ROWS) { JSMAP.en.set(ko, en); JSMAP.ru.set(ko, ru || en); JSMAP.ar.set(ko, ar || en); }

const LANGS = {
  ko: { name: '한국어', short: 'KO', dir: 'ltr', idx: -1 },
  en: { name: 'English', short: 'EN', dir: 'ltr', idx: 0 },
  ru: { name: 'Русский', short: 'RU', dir: 'ltr', idx: 1 },
  ar: { name: 'العربية', short: 'AR', dir: 'rtl', idx: 2 },
};
const FOREIGN = ['en', 'ru', 'ar'];
const als = new AsyncLocalStorage();
const cur = () => (als.getStore() || {}).lang || 'ko';
const prefix = (lang = cur()) => (lang === 'ko' ? '' : '/' + lang);

// 사전: 한국어 → 언어별 / 언어별 → 한국어 (광고 번역용)
const MAP = { en: new Map(), ru: new Map(), ar: new Map() };
const REV = new Map(); // 외국어 문장(소문자) → 한국어
for (const [ko, en, ru, ar] of D) {
  const v = { en, ru: ru || en, ar: ar || en };
  for (const l of FOREIGN) if (!MAP[l].has(ko)) MAP[l].set(ko, v[l]);
  for (const l of FOREIGN) if (/[A-Za-zА-яء-ي]/.test(v[l]) && v[l].length > 1) REV.set(v[l].trim().toLowerCase(), ko);
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KEYS = [...MAP.en.keys()].sort((a, b) => b.length - a.length);
const DICT_RE = new RegExp(KEYS.map(k => esc(k).replace(/&/g, '&(?:amp;)?')).join('|'), 'g');
const HTML_KEY = new Map(KEYS.map(k => [k.replace(/&/g, '&amp;'), k]));

// 사전에 없는 한국어 문장 → 번역 API 결과 캐시 (translate.js가 채움)
let cacheGet = () => null; let enqueue = () => {};
function useCache(get, q) { cacheGet = get; enqueue = q; }

const KRW = (n, lang) => (n * 10000).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US') + (lang === 'ru' ? ' вон' : lang === 'ar' ? ' وون' : ' KRW');

function tr(text, lang) {
  if (lang === 'ko' || !/[가-힣]/.test(text)) return text;
  const i = LANGS[lang].idx;
  let s = text;
  for (const [re, outs] of P) s = s.replace(re, outs[i]);
  s = s.replace(/([\d,]+)(\s*<small>)?\s*만원(<\/small>)?/g, (m, n, a, b) => KRW(Number(n.replace(/,/g, '')), lang).replace(/ (\S+)$/, `${a || ' '}$1${b || ''}`));
  s = s.replace(DICT_RE, m => MAP[lang].get(HTML_KEY.get(m) || m) || m);
  s = s.replace(/(\d+)만\s?km/g, (m, n) => (Number(n) * 10000).toLocaleString('en-US') + ' km');
  return s;
}

// 남은 한국어 덩어리는 번역 캐시에서 찾고, 없으면 번역 대기열에 넣는다
function fillRest(html, lang) {
  return html.replace(/>([^<>]*[가-힣][^<>]*)</g, (m, t) => {
    const key = t.trim(); if (!key) return m;
    const hit = cacheGet(key, lang);
    if (hit) return '>' + t.replace(key, hit) + '<';
    enqueue(key, lang); return m;
  });
}

// 페이지 전체 변환
function localizeHtml(html, path) {
  const lang = cur(); const L = LANGS[lang]; const pre = prefix(lang);
  if (lang !== 'ko') {
    // 폼 값(value="…")은 번역하지 않는다 — 서버가 한국어 값을 기준으로 검사하므로
    const keep = []; html = html.replace(/ value="([^"]*)"/g, m => { keep.push(m); return ` value="\u0000${keep.length - 1}\u0000"`; });
    html = tr(html, lang); html = fillRest(html, lang);
    html = html.replace(/ value="\u0000(\d+)\u0000"/g, (m, i) => keep[+i]);
  }
  // 내부 링크에 언어 주소 붙이기
  if (pre) {
    html = html.replace(/(href|action)="(\/(?!img\/|uploads\/|style\.css|app\.js|admin|sitemap|robots|llms|rss|favicon)[^"]*)"/g, (m, a, u) => `${a}="${pre}${u === '/' ? '' : u}"`);
    html = html.replace(/(<link rel="canonical" href="|<meta property="og:url" content=")(https?:\/\/[^/"]+)(\/[^"]*)"/g, (m, a, host, p) => `${a}${host}${pre}${p === '/' ? '' : p}"`);
    const js = {}; for (const k of JS_KEYS) js[k] = MAP[lang].get(k) || k; for (const [k, v] of JSMAP[lang]) js[k] = v;
    html = html.replace('<script src="/app.js', `<script>window.AG_T=${JSON.stringify(js).replace(/</g, '\\u003c')}</script><script src="/app.js`);
  }
  html = html.replace('<html lang="ko">', `<html lang="${lang}" dir="${L.dir}" data-base="${pre}">`);
  // 언어별 주소 안내 (검색엔진)
  const site = (html.match(/<link rel="canonical" href="(https?:\/\/[^/"]+)/) || [])[1] || '';
  const p = path === '/' ? '' : path;
  const alt = Object.keys(LANGS).map(l => `<link rel="alternate" hreflang="${l}" href="${site}${prefix(l)}${p || (l === 'ko' ? '/' : '')}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${site}${p || '/'}">`;
  html = html.replace('</head>', alt + '</head>');
  // 언어 전환 메뉴
  const sw = `<details class="langsw"><summary aria-label="언어 선택 / Language" title="언어 선택 / Language"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c3 3 3 17 0 20M12 2c-3 3-3 17 0 20"/></svg><span class="ls-lab">Language</span><b class="ls-name">${L.name}</b><b class="ls-short">${L.short}</b><svg class="ls-caret" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div><p class="ls-head">언어 선택 · Language</p>${Object.entries(LANGS).map(([l, v]) => `<a href="${prefix(l)}${p || (l === 'ko' ? '/' : '')}" hreflang="${l}" lang="${l}" class="${l === lang ? 'on' : ''}"><span class="ls-code">${v.short}</span>${v.name}${l === lang ? '<span class="ls-check" aria-hidden="true">✓</span>' : ''}</a>`).join('')}</div></details>`;
  html = html.replace('<!--LANGSW-->', sw);
  return html;
}

const JS_KEYS = ['금액(만원)', '만원', '삭제', '개 년식', '검색 결과 없음 — 관리자에게 차종 추가를 요청하세요', '검색 결과가 없습니다', '국산', '년식이 1년 올라갈 때마다 더할 금액(만원)을 입력하세요. 예: 30', '등록 중...', '만원', '변경', '선택: ', '수입', '승합·화물', '자주 쓰는 차종', '검색 결과', '차종과 년식을 선택하세요', '첫 년식 가격(또는 일괄 입력칸)을 먼저 입력하세요.', '특장차'];
// (예전 방식) app.js 문구 번역
function localizeJs(src, lang) {
  if (lang === 'ko') return src;
  return src.replace(/(['`])((?:(?!\1)[^\\\n]|\\.)*[가-힣](?:(?!\1)[^\\\n]|\\.)*)\1/g, (m, q, body) => q + tr(body, lang).replace(/'/g, '’').replace(/`/g, '’') + q);
}

// 관리자가 바꾸지 않은 기본 문장은 외국어판으로
function text(key, koValue, koDefault) {
  const lang = cur();
  if (lang === 'ko') return koValue;
  if (koValue === koDefault && TEXTS[key]) return TEXTS[key][LANGS[lang].idx];
  return koValue;
}
const ticker = () => TICKER[cur()];

// 외국어 광고 문장 → 한국어 (사전에 있는 칩 문장은 바로, 나머지는 API)
function lineToKo(line) {
  const t = line.trim(); if (!t) return '';
  const hit = REV.get(t.toLowerCase()); if (hit) return hit;
  const m = t.match(/^([+\-−]\s?\d+)\s+(.+)$/);
  if (m) { const h = REV.get(m[2].toLowerCase()); if (h) return `${m[1].replace('−', '-').replace(/\s/g, '')} ${h.replace(/^[+\-]\d+\s/, '')}`; }
  return null;
}

module.exports = { LANGS, FOREIGN, als, cur, prefix, tr, localizeHtml, localizeJs, text, ticker, lineToKo, useCache, KRW };
