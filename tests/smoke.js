// 배포 전 기본 점검: 임시 데이터 폴더로 서버를 띄워 주요 페이지가 열리는지 확인합니다.
// 실행: npm test
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3999;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'autoguide-test-'));
const BASE = `http://127.0.0.1:${PORT}`;

const checks = [
  ['/healthz', 'ok'],
  ['/', '방금 올라온 바이어 매입가'],
  ['/en', 'How it works'],
  ['/ru', 'Как это работает'],
  ['/ar', 'طريقة الاستخدام'],
  ['/cars/domestic', 'i30'],
  ['/car/i30', 'i30'],
  ['/scam', '수출'],
  ['/register?type=exporter', '수출'],
  ['/login', '로그인'],
  ['/sitemap.xml', '<urlset'],
  ['/robots.txt', 'Sitemap'],
  ['/llms.txt', 'autoguide'],
];

const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR, NODE_ENV: 'test', ADMIN_PASSWORD: 'test-admin-pw', MAINTENANCE: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    try { up = (await fetch(BASE + '/healthz')).ok; } catch { await wait(100); }
  }
  if (!up) { console.error('서버가 시작되지 않았습니다\n' + log); return finish(1); }

  let failed = 0;
  for (const [url, expect] of checks) {
    try {
      const res = await fetch(BASE + url);
      const body = await res.text();
      const ok = res.status === 200 && body.includes(expect);
      if (!ok) failed++;
      console.log(`${ok ? 'OK  ' : 'FAIL'} ${url} (${res.status})${ok ? '' : ` — "${expect}" 없음`}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${url} — ${e.message}`);
    }
  }

  // 예전 사이트 주소는 홈으로 이동
  const legacy = await fetch(BASE + '/index.php', { redirect: 'manual' });
  const lok = legacy.status === 301;
  if (!lok) failed++;
  console.log(`${lok ? 'OK  ' : 'FAIL'} /index.php → 홈 이동 (${legacy.status})`);

  // 연식 페이지(샘플 광고가 있는 i30 1세대 2007년)
  const carPage = await (await fetch(BASE + '/car/i30')).text();
  const yearUrl = (carPage.match(/href="(\/car\/i30\/[^"]+\/2007)"/) || [])[1];
  if (yearUrl) {
    const body = await (await fetch(BASE + yearUrl)).text();
    const ok = body.includes('가격확정') && body.includes('qwarn');
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${yearUrl} (가격확정 요청 · 주의 문구)`);
  } else {
    failed++;
    console.log('FAIL i30 2007 연식 페이지 링크를 찾지 못했습니다');
  }

  console.log(failed ? `\n${failed}개 실패` : '\n모두 통과');
  finish(failed ? 1 : 0);
})();

function finish(code) {
  server.kill();
  setTimeout(() => { try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch {} process.exit(code); }, 200);
}
