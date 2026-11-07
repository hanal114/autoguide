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
      memo: '수출국: 요르단·리비아 / 전국 출장 매입', region: '전국', country: '중동',
      status: 'active', createdAt: Date.now(), updatedAt: Date.now(), views: 0,
    });
    save();
  }
  // 누락된 기본값 채우기 (업데이트 후에도 안전)
  db.texts = { ...DEFAULT_TEXTS, ...db.texts };
  db.settings = { ...DEFAULT_SETTINGS, ...db.settings };
  db.stats = db.stats || { views: {} };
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
function activeAds() { return db.ads.filter(a => a.status === 'active'); }
function adsFor(modelId, genId, year) {
  return activeAds()
    .filter(a => a.modelId === modelId && a.genId === genId && a.year === year)
    .sort((a, b) => (b.price || 0) - (a.price || 0));
}
function user(uid) { return db.users.find(u => u.id === uid); }

module.exports = {
  load, save, flush, backup, get, id, hashPw, checkPw,
  model, genOf, activeAds, adsFor, user, UPLOAD_DIR, DATA_DIR,
};
