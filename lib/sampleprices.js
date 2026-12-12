// 참고 시세(샘플 광고) — 모든 차종·세대·년식 칸에 수출 매입 참고가를 채웁니다.
// 실제 수출업자 광고가 같은 칸에 올라오면 그 칸의 참고 시세는 자동으로 숨겨집니다.
//
// 가격(만원) = 신차가 × 0.8 × 감가율^(경과년수) × 수출 수요 계수, 하한·상한 적용 후 10만원 단위 반올림.
// 기준점(2026년 인터넷 공개 사례): 2014 투싼ix 29만km 수출 600만원, 아반떼 AD 2017~2018 내수 소매 870~990만원 등.
// 실제 거래가는 주행거리·사고·옵션에 따라 크게 달라지므로 화면에는 '참고 시세'로 표시합니다.

const VERSION = 4;
// 칸마다 가상업체 5곳의 참고 시세 (1위 기준가에서 조금씩 낮게)
const VENDORS = [['가상업체 A', 1.0], ['가상업체 B', 0.96], ['가상업체 C', 0.93], ['가상업체 D', 0.9], ['가상업체 E', 0.87]];
// 전체 인상 배율 (2026-11-09 대표 요청으로 25% 인상)
const BOOST = 1.25;
const BASE_YEAR = 2026;

// slug: [신차가(만원), 수출 수요 계수, 종류]
const TABLE = {
  avante: [1900, 1.2, 'car'], i30: [2000, 1.0, 'car'], i40: [2800, 0.9, 'car'], sonata: [2800, 1.15, 'car'],
  grandeur: [3800, 1.05, 'car'], accent: [1500, 1.1, 'car'], verna: [1200, 1.1, 'car'], veloster: [2100, 0.8, 'car'],
  venue: [2000, 1.0, 'suv'], kona: [2400, 1.05, 'suv'], tucson: [2700, 1.4, 'suv'], santafe: [3400, 1.35, 'suv'],
  veracruz: [3800, 1.1, 'suv'], maxcruz: [3800, 1.1, 'suv'], palisade: [4500, 1.1, 'suv'], nexo: [7000, 0.5, 'suv'],
  genesis: [5500, 0.95, 'car'], morning: [1200, 1.0, 'car'], ray: [1400, 0.9, 'car'], pride: [1400, 1.1, 'car'],
  forte: [1700, 1.1, 'car'], k3: [1900, 1.1, 'car'], lotze: [2300, 1.1, 'car'], k5: [2800, 1.15, 'car'],
  k7: [3500, 1.0, 'car'], k8: [4000, 1.0, 'car'], k9: [6000, 0.8, 'car'], stinger: [4500, 0.85, 'car'],
  soul: [1900, 0.95, 'car'], stonic: [2000, 1.0, 'suv'], seltos: [2300, 1.05, 'suv'], niro: [2900, 0.95, 'suv'],
  sportage: [2700, 1.4, 'suv'], sorento: [3400, 1.35, 'suv'], carens: [2300, 1.05, 'car'], carnival: [3600, 1.15, 'suv'],
  mohave: [4800, 1.1, 'suv'], spark: [1200, 1.0, 'car'], lacetti: [1500, 1.05, 'car'], damas: [1000, 1.2, 'van'],
  labo: [950, 1.2, 'van'], sm3: [1700, 0.95, 'car'],
  'k5-taxi': [2300, 0.85, 'car'], 'k7-taxi': [3000, 0.8, 'car'], 'sonata-taxi': [2300, 0.85, 'car'], 'grandeur-taxi': [3200, 0.8, 'car'],
  'k5-rent': [2600, 0.95, 'car'], 'k7-rent': [3300, 0.9, 'car'], 'sonata-rent': [2600, 0.95, 'car'], 'grandeur-rent': [3500, 0.9, 'car'],
  'benz-e300': [7000, 0.95, 'imp'], 'benz-e350': [8000, 0.95, 'imp'], 'benz-c220d': [5500, 0.95, 'imp'], 'benz-e220d': [6500, 0.95, 'imp'],
  'bmw-530i': [7500, 0.95, 'imp'], 'bmw-320d': [5000, 0.95, 'imp'], 'vw-golf': [3500, 0.95, 'imp'], 'vw-jetta': [3200, 0.95, 'imp'],
  'vw-tiguan': [4200, 1.0, 'imp'], 'vw-passat': [4200, 0.95, 'imp'], 'vw-cc': [4800, 0.9, 'imp'], 'audi-a3': [3800, 0.9, 'imp'],
  'audi-a4': [5000, 0.95, 'imp'], 'audi-a5': [6000, 0.9, 'imp'], 'audi-a6': [6800, 0.95, 'imp'], 'audi-a7': [9000, 0.9, 'imp'],
  'audi-a8': [13000, 0.85, 'imp'], 'audi-q2': [4200, 0.9, 'imp'], 'audi-q3': [5000, 0.95, 'imp'], 'audi-q5': [6500, 1.0, 'imp'],
  'audi-q7': [9000, 1.0, 'imp'],
  starex: [2800, 1.4, 'van'], staria: [3500, 1.1, 'van'], county: [6000, 1.3, 'truck'], bongo3: [1800, 1.35, 'truck'], porter: [1900, 1.45, 'truck'],
};
// 특장차는 세대(규격)별 신차가
const HEAVY = {
  'ladder-g1': 7000, 'ladder-g2': 11000, 'ladder-g3': 18000,
  'sky-g1': 9000, 'sky-g2': 15000, 'sky-g3': 30000,
  'cargo-crane-g1': 8000, 'cargo-crane-g2': 15000, 'cargo-crane-g3': 30000,
};
const DECAY = { car: 0.88, suv: 0.88, imp: 0.86, van: 0.9, truck: 0.92, heavy: 0.92 };

const COND = {
  car: ['시동·주행 가능\n자동변속기 우대', '+20 썬루프\n+10 스마트키\n+10 1인 소유', '-20 판금 1판당\n-50 엔진 누유\n침수차 매입불가'],
  suv: ['시동·주행 가능\n디젤·가솔린 무관', '+20 4WD\n+20 썬루프\n+10 스마트키', '-20 판금 1판당\n-50 미션 이상\n-30 하부 부식\n침수차 매입불가'],
  imp: ['시동·주행 가능\n경고등 없는 차량', '+30 파노라마 썬루프\n+20 정비 이력 완비', '-50 미션 이상\n-30 에어서스펜션 이상\n-20 판금 1판당'],
  van: ['시동·주행 가능\n수동·자동 무관', '+20 12인승\n+10 1인 소유', '-30 하부 부식\n-50 미션 이상\n침수차 매입불가'],
  truck: ['시동·주행 가능\n수동·자동 무관', '+20 하이캡·슈퍼캡\n+30 냉동탑·윙바디', '-30 적재함 부식\n-50 미션 이상\n-30 하부 부식'],
  heavy: ['작동 이상 없음\n정기검사 유효', '+300 리모컨 정상\n+200 아웃트리거 정상', '-500 붐·실린더 이상\n-300 유압 누유'],
};

function price(m, g, year) {
  const age = Math.max(0, BASE_YEAR - year);
  let N, D = 1, kind;
  if (HEAVY[g.id]) { N = HEAVY[g.id]; kind = 'heavy'; D = 1; } else if (TABLE[m.slug]) { [N, D, kind] = TABLE[m.slug]; } else { N = 2500; kind = m.category === 'import' ? 'imp' : 'car'; }
  let v = N * 0.8 * Math.pow(DECAY[kind], age) * D * BOOST;
  const floor = (kind === 'heavy' ? N * 0.15 : ['suv', 'van', 'truck'].includes(kind) ? Math.max(150, N * 0.1) : Math.max(60, N * 0.06)) * BOOST;
  v = Math.min(N * 0.9, Math.max(floor, v));
  return { price: Math.round(v / 10) * 10, kind };
}

// db: lib/db 의 내부 객체. 기존 샘플을 지우고 모든 칸에 다시 채움.
function seed(d) {
  d.ads = d.ads.filter(a => !a.sample);
  let n = 0;
  const now = Date.now();
  for (const m of d.catalog) {
    for (const g of m.generations) {
      for (const y of g.years) {
        const { price: p, kind } = price(m, g, y);
        const [buyCond, addCond, deductCond] = COND[kind];
        // 칸마다 순서가 조금씩 달라 보이도록 고정된 흔들림(±2%)
        let h = 0; for (const ch of g.id + y) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        VENDORS.forEach(([company, r], i) => {
          const jit = i === 0 ? 1 : 1 + (((h >> (i * 3)) % 5) - 2) / 100;
          d.ads.push({
            id: `ref-${g.id}-${y}-${i + 1}`, userId: null, sample: true,
            modelId: m.id, genId: g.id, year: y, price: Math.max(10, Math.round(p * r * jit / 10) * 10),
            company, contact: '', manager: '',
            buyCond, addCond, deductCond,
            memo: '인터넷 공개 시세를 바탕으로 한 참고 가격입니다. 주행거리·사고·옵션에 따라 달라지며, 실제 매입가는 상단 가격확정 요청으로 받아보세요.',
            region: '전국', status: 'active', createdAt: now, updatedAt: now - n, views: 0,
          });
          n++;
        });
      }
    }
  }
  d.settings.samplesVersion = VERSION;
  return n;
}

// 폐차 비교 계산기용 공차중량 추정 (kg) — 차종 종류·신차가 기준 대략값
function weight(m, g) {
  let N, kind;
  if (HEAVY[g.id]) { N = HEAVY[g.id]; kind = 'heavy'; } else if (TABLE[m.slug]) { [N, , kind] = TABLE[m.slug]; } else { N = 2500; kind = m.category === 'import' ? 'imp' : m.category === 'heavy' ? 'heavy' : m.category === 'commercial' ? 'truck' : 'car'; }
  if (kind === 'heavy') return 8000;
  if (kind === 'truck') return N < 2500 ? 1800 : 4500;
  if (kind === 'van') return N < 1100 ? 850 : 2200;
  if (kind === 'suv') return N < 2500 ? 1400 : 1850;
  if (kind === 'imp') return 1650;
  return N < 1300 ? 950 : N < 2000 ? 1250 : N < 3000 ? 1450 : 1700;
}
// 폐차 시세 차급: 웹 시세표(lib/scrapweb.js)의 키
function scrapClass(m, g) {
  let N, kind;
  if (HEAVY[g.id]) { N = HEAVY[g.id]; kind = 'heavy'; } else if (TABLE[m.slug]) { [N, , kind] = TABLE[m.slug]; } else { N = 2500; kind = m.category === 'import' ? 'imp' : m.category === 'heavy' ? 'heavy' : m.category === 'commercial' ? 'truck' : 'car'; }
  if (kind === 'heavy') return 'heavy';
  if (kind === 'truck') return N < 2500 ? 'truck1' : 'truck5';
  if (kind === 'van') return N < 1100 ? 'microvan' : 'van';
  if (kind === 'suv') return N < 2500 ? 'mid' : 'large';
  if (kind === 'imp') return 'imp';
  return N < 1300 ? 'light' : N < 3000 ? 'mid' : 'large';
}
module.exports = { seed, price, weight, scrapClass, VERSION };
