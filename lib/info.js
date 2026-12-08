// 중고차 수출 정보 글 — content/info/*.md (매일 자동 작성·게시)
// 파일 형식: 맨 위 --- 사이 머리말(title, date, summary, tag) + 본문 마크다운(## 제목, - 목록, **굵게**, [링크](주소))
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'content', 'info');
let cache = null;

function parse(file) {
  const raw = fs.readFileSync(path.join(DIR, file), 'utf8').replace(/\r/g, '');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  const slug = file.replace(/\.md$/, '');
  if (!meta.title || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date || '')) return null;
  return { slug, title: meta.title, date: meta.date, summary: meta.summary || '', tag: meta.tag || '수출 정보', body: m[2].trim() };
}
function all() {
  if (cache) return cache;
  let files = [];
  try { files = fs.readdirSync(DIR).filter(f => /^[\w-]+\.md$/.test(f)); } catch (e) {}
  cache = files.map(f => { try { return parse(f); } catch (e) { return null; } }).filter(Boolean)
    .filter(a => a.date <= new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10)) // 예약 글은 그날부터 공개
    .sort((a, b) => (b.date + b.slug).localeCompare(a.date + a.slug));
  setTimeout(() => { cache = null; }, 10 * 60 * 1000).unref();
  return cache;
}
const get = slug => all().find(a => a.slug === slug);

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, (_, t, u) => `<a href="${u}"${u.startsWith('http') ? ' target="_blank" rel="noopener nofollow"' : ''}>${t}</a>`);
}
function render(md) {
  const out = []; let list = null;
  const flush = () => { if (list) { out.push(`<${list.t}>${list.items.map(i => `<li>${inline(i)}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const line of md.split('\n')) {
    const l = line.trim();
    if (!l) { flush(); continue; }
    let m;
    if ((m = l.match(/^(#{2,3})\s+(.*)$/))) { flush(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue; }
    if ((m = l.match(/^[-*]\s+(.*)$/))) { if (!list || list.t !== 'ul') { flush(); list = { t: 'ul', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = l.match(/^\d+[.)]\s+(.*)$/))) { if (!list || list.t !== 'ol') { flush(); list = { t: 'ol', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = l.match(/^>\s?(.*)$/))) { flush(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    flush(); out.push(`<p>${inline(l)}</p>`);
  }
  flush();
  return out.join('\n');
}
module.exports = { all, get, render };
