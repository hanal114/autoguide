// 간단하고 안전한 JSON 파일 저장소 (외부 패키지 없음)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { buildCatalog } = require('./seed');
const { DEFAULT_TEXTS, DEFAULT_SETTINGS } = require('./defaults');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

let db;

function load() {
  if (fs.existsSync(FILE)) {
    db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } else {
    db = {
      catalog: buildCatalog(),
      ads: [],
      users: [],
      texts: {},
      settings: {},
      secret: crypto.randomBytes(32).toString('hex'),
      seq: 1,
      stats: { views: {} },
    };
    // 동작 예시용 샘플 광고 (관리자 페이지에서 삭제 가능)
    db.ads.push({
      id: 'sample-1', userId: null, sample: true,
      modelId: 'i30', genId: 'i30-g1', year: 2007, price: 270,
      company: '오토가이드 샘플 바이어', contact: '010-0000-0000', manager: '샘플',
      buyCond: '자동변속기 / 가솔린 1.6\n주행 25만km 이하\n시동·주행 가능 차량',
      addCond: '+20 썬루프\n+10 1인 소유\n+10 스마트키',
      deductCond: '-30 엔진 누유\n-20 판금 1판당\n침수차·전손차 매입불가',
      memo: '전국 출장 매입 / 당일 입금', region: '전국', country: '중동',
      status: 'active', createdAt: Date.now(), updatedAt: Date.now(), views: 0,
    });
    save();
  }
  // 누락된 기본값 채우기 (업데이트 후에도 안전)
  // 관리자가 고치지 않은 문구는 새 기본 문구로 따라가게 (이전 기본값과 같으면 교체)
  db.meta = db.meta || {};
  const prevDefaults = db.meta.textDefaults || LEGACY_DEFAULTS;
  for (const k of Object.keys(DEFAULT_TEXTS)) if (db.texts[k] != null && prevDefaults[k] != null && db.texts[k] === prevDefaults[k]) db.texts[k] = DEFAULT_TEXTS[k];
  db.meta.textDefaults = { ...DEFAULT_TEXTS };
  db.texts = { ...DEFAULT_TEXTS, ...db.texts };
  db.settings = { ...DEFAULT_SETTINGS, ...db.settings };
  if (db.settings.insPartner === '제휴 보험대리점') db.settings.insPartner = DEFAULT_SETTINGS.insPartner; // 제휴처 확정 반영
  if (process.env.MAINTENANCE === '0') db.settings.maintenance = false;
  db.stats = db.stats || { views: {} };
  // 노출 기한이 없는 기존 광고는 지금부터 노출 기간 적용 (샘플 광고는 계속 노출)
  // 참고 시세(샘플): 모든 차종·년식 칸에 채움 (버전이 바뀌면 다시 계산)
  if (db.settings.samplesVersion !== require('./sampleprices').VERSION && !db.settings.samplesOff) require('./sampleprices').seed(db);
  for (const a of db.ads) if (!a.sample && !a.expiresAt) a.expiresAt = Date.now() + adDays() * DAY;
  save();
  return db;
}

let timer = null;
function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 50);
}
function flush() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}
// 하루 1회 자동 백업 (최근 14개 보관)
function backup() {
  try {
    flush();
    const name = 'db-' + new Date().toISOString().slice(0, 10) + '.json';
    fs.copyFileSync(FILE, path.join(BACKUP_DIR, name));
    const files = fs.readdirSync(BACKUP_DIR).filter(f => f.startsWith('db-')).sort();
    while (files.length > 14) fs.unlinkSync(path.join(BACKUP_DIR, files.shift()));
  } catch (e) { console.error('backup failed', e); }
}
setInterval(backup, 24 * 3600 * 1000).unref();
process.on('SIGTERM', () => { try { flush(); } catch (e) {} process.exit(0); });

function id() { return (db.seq++).toString(36) + crypto.randomBytes(3).toString('hex'); }

// ── 비밀번호 ──
function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function checkPw(pw, stored) {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  const a = Buffer.from(h, 'hex');
  const b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ── 조회 도우미 ──
const get = () => db;
function model(slug) { return db.catalog.find(m => m.slug === slug); }
function genOf(m, genId) { return m && m.generations.find(g => g.id === genId); }
const DAY = 864e5;
// 이 배포 이전에 저장된 기본 문구 (관리자가 안 고친 값 판별용)
const LEGACY_DEFAULTS = { exp_cta: '30초 만에 매입가 광고 올리기' };
const isExpired = (a) => !!a.expiresAt && a.expiresAt < Date.now();
function activeAds() { return db.ads.filter(a => a.status === 'active' && !isExpired(a)); }
function adDays() { return Math.max(1, Math.min(3650, parseInt(db.settings.adDays, 10) || 30)); }
// 새로 등록·갱신한 광고의 노출 종료 시각 (유료화 중에는 쿠폰 기간까지, 쿠폰 없으면 0)
function periodEnd(u) {
  if (!db.settings.billingOn) return Date.now() + adDays() * DAY;
  const c = u && u.coupon;
  return c && c.until > Date.now() ? c.until : 0;
}
// 유료화 중 새 광고 n건을 더 올릴 수 있는지
function canPost(u, n) {
  if (!db.settings.billingOn) return true;
  const c = u && u.coupon;
  return !!(c && c.until > Date.now() && (c.used || 0) + n <= c.ads);
}
function adsFor(modelId, genId, year) {
  const all = activeAds().filter(a => a.modelId === modelId && a.genId === genId && a.year === year);
  // 실제 수출업자 광고가 있으면 참고 시세는 숨김
  const real = all.filter(a => !a.sample);
  return (real.length ? real : all).sort((a, b) => (b.price || 0) - (a.price || 0));
}
function user(uid) { return db.users.find(u => u.id === uid); }

module.exports = {
  load, save, flush, backup, get, id, hashPw, checkPw,
  model, genOf, activeAds, adsFor, user, UPLOAD_DIR, DATA_DIR, isExpired, adDays, periodEnd, canPost, DAY,
};
