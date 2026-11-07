// 자동 번역 — Google 번역 API 키가 있으면 사용 (관리자 [사이트 설정]에서 입력)
// 키가 없어도 조건 칩 문장은 내장 사전으로 번역된다.
const crypto = require('crypto');
const db = require('./db');
const i18n = require('./i18n');

const key = () => process.env.GOOGLE_TRANSLATE_KEY || db.get().settings.translateKey || '';
const h = (t, l) => l + ':' + crypto.createHash('sha1').update(t).digest('base64').slice(0, 20);
function cache() { const d = db.get(); d.tcache = d.tcache || {}; return d.tcache; }
function get(text, lang) { return cache()[h(text, lang)] || null; }
function put(text, lang, out) {
  const c = cache(); c[h(text, lang)] = out;
  const keys = Object.keys(c); if (keys.length > 30000) for (const k of keys.slice(0, 5000)) delete c[k];
  db.save();
}

async function google(texts, target, source) {
  const k = key(); if (!k || !texts.length) return null;
  try {
    const res = await fetch((process.env.TRANSLATE_URL || 'https://translation.googleapis.com/language/translate/v2') + '?key=' + encodeURIComponent(k), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: texts, target, ...(source ? { source } : {}), format: 'text' }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { console.error('translate api', res.status, (await res.text()).slice(0, 200)); return null; }
    const j = await res.json();
    return j.data.translations.map(t => t.translatedText);
  } catch (e) { console.error('translate error', e.message); return null; }
}

// 여러 줄 문장을 번역 (줄 단위 사전 → 캐시 → API)
async function toKorean(text, source) {
  if (!text) return { text: '', ok: true };
  const lines = String(text).split('\n');
  const out = lines.map(l => i18n.lineToKo(l));
  const need = []; lines.forEach((l, i) => { if (out[i] == null) { const c = get(l.trim(), 'ko'); if (c) out[i] = c; else need.push(i); } });
  let ok = true;
  if (need.length) {
    const r = await google(need.map(i => lines[i].trim()), 'ko', source);
    if (r) need.forEach((i, j) => { out[i] = r[j]; put(lines[i].trim(), 'ko', r[j]); });
    else { ok = false; need.forEach(i => { out[i] = lines[i]; }); }
  }
  return { text: out.join('\n'), ok };
}

// 외국어 페이지에서 사전에 없는 한국어 문장 → 백그라운드 번역
const queue = { en: new Set(), ru: new Set(), ar: new Set() };
let timer = null;
function enqueue(text, lang) {
  if (!key() || text.length > 3000 || queue[lang].size > 500) return;
  queue[lang].add(text);
  if (!timer) timer = setTimeout(flushQueue, 1500);
}
async function flushQueue() {
  timer = null;
  for (const lang of i18n.FOREIGN) {
    const list = [...queue[lang]].slice(0, 100); list.forEach(t => queue[lang].delete(t));
    if (!list.length) continue;
    const r = await google(list, lang, 'ko');
    if (r) list.forEach((t, i) => put(t, lang, r[i]));
  }
  if (i18n.FOREIGN.some(l => queue[l].size)) timer = setTimeout(flushQueue, 1500);
}
i18n.useCache(get, enqueue);

module.exports = { toKorean, hasKey: () => !!key() };
