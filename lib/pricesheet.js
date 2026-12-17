// 제휴 폐차업체 매입 단가표(오토가이드_제출용_단가표.xlsx, 2026-12 제출)를 계산기 차종·세대·연식에 대응시킨 표.
// 단위 만원. lo~hi = 기본 단가(가솔린 등), alo~ahi = LPG·디젤 등 감가 단가(시트에 있을 때만).
// 기준: 정품촉매, 알루미늄 휠, 수도권, 운행 가능 차량. 철휠 -5만, 지방 탁송 -5만~-15만 별도.
// 시트에 연식 끝이 없는 행("2008년~" 등)은 그 뒤 모든 연식에 씁니다.
// 담당자 이름·연락처는 사이트에 내보내지 않습니다.
const SHEET = '2026-12';
const R = [
  // 국산 승용
  { g: ['avante-g1'], lo: 90, hi: 120, alo: 70, ahi: 90, n: '아반떼XD' },
  { g: ['avante-g2'], lo: 90, hi: 120, alo: 70, ahi: 90, n: '뉴아반떼XD' },
  { g: ['avante-g3'], lo: 70, hi: 160, alo: 70, ahi: 90, n: '아반떼HD (G4FC엔진 90~160)' },
  { g: ['avante-g4', 'avante-g5', 'avante-g6', 'avante-g7'], lo: 100, hi: 180, alo: 100, ahi: 160, n: '아반떼MD·AD (해치백 -30)', open: 1 },
  { g: ['i30-g1', 'i30-g2', 'i30-g3', 'i30-g4', 'i40-g1', 'i40-g2'], lo: 100, hi: 150, alo: 100, ahi: 120, n: 'I30 / I40', open: 1 },
  { g: ['sonata-g1'], y: [1998, 2002], lo: 90, hi: 130, alo: 70, ahi: 90, n: 'EF·뉴EF소나타 (~02년)' },
  { g: ['sonata-g1'], y: [2003, 2004], lo: 70, hi: 90, alo: 70, ahi: 90, n: '뉴EF소나타 (03~05년)' },
  { g: ['sonata-g2', 'sonata-g3', 'lotze-g1', 'lotze-g2', 'lotze-g3'], lo: 65, hi: 130, alo: 110, ahi: 130, n: 'NF소나타·로체' },
  { g: ['sonata-g4', 'sonata-g5'], lo: 120, hi: 160, alo: 100, ahi: 130, n: 'YF소나타 (엔진상태불량 -50)' },
  { g: ['sonata-g6', 'sonata-g7'], lo: 180, hi: 180, alo: 180, ahi: 180, n: 'LF소나타 (엔진상태불량 -50)' },
  { g: ['sonata-taxi-g1', 'sonata-rent-g1'], lo: 100, hi: 130, n: 'YF소나타 LPG' },
  { g: ['sonata-taxi-g2', 'sonata-rent-g2'], lo: 180, hi: 180, n: 'LF소나타 LPG (A급 상태 확인)' },
  { g: ['grandeur-g1', 'grandeur-g2'], lo: 80, hi: 170, alo: 80, ahi: 110, n: '그랜저TG (2.4·2.7 80~130 / 3.3·3.8 100~170)' },
  { g: ['grandeur-g3', 'grandeur-g4', 'grandeur-g5', 'grandeur-g6'], lo: 150, hi: 230, alo: 110, ahi: 140, n: '그랜저HG·IG (옵션 확인)', open: 1 },
  { g: ['grandeur-taxi-g1', 'grandeur-taxi-g2', 'grandeur-rent-g1', 'grandeur-rent-g2'], lo: 110, hi: 140, n: '그랜저HG·IG LPG', open: 1 },
  { g: ['genesis-g1', 'genesis-g2'], lo: 120, hi: 180, alo: 80, ahi: 130, n: '제네시스 BH' },
  { g: ['genesis-g3', 'genesis-g4'], lo: 100, hi: 170, alo: 70, ahi: 100, n: '제네시스(G80) 2014년~', open: 1 },
  { g: ['accent-g1', 'accent-g2'], lo: 80, hi: 130, alo: 70, ahi: 100, n: '뉴엑센트 (외관·엔진 양호)', open: 1 },
  { g: ['verna-g1'], lo: 80, hi: 100, n: '베르나·뉴베르나 (~04년)' },
  { g: ['verna-g2'], lo: 80, hi: 100, alo: 70, ahi: 90, n: '뉴베르나 (06년~)' },
  { g: ['veloster-g1'], y: [2011, 2016], lo: 90, hi: 140, n: '벨로스터 2011~2016' },
  { g: ['morning-g1'], y: [2004, 2007], lo: 40, hi: 50, alo: 40, ahi: 50, n: '모닝 (05~08년)' },
  { g: ['morning-g1'], y: [2008, 2011], lo: 50, hi: 60, alo: 40, ahi: 50, n: '뉴모닝 (08년~)' },
  { g: ['morning-g2', 'morning-g3'], lo: 70, hi: 90, alo: 40, ahi: 80, n: '올뉴모닝 (12년~)' },
  { g: ['ray-g1', 'ray-g2'], lo: 70, hi: 90, n: '레이', open: 1 },
  { g: ['pride-g1'], lo: 70, hi: 90, alo: 70, ahi: 90, n: '뉴프라이드' },
  { g: ['pride-g2'], lo: 60, hi: 120, alo: 70, ahi: 100, n: '올뉴프라이드 (해치백·스틱 -30)' },
  { g: ['forte-g1', 'forte-g2'], lo: 90, hi: 150, alo: 70, ahi: 90, n: '포르테 (해치백 -30)' },
  { g: ['k3-g1', 'k3-g2', 'k3-g3', 'k3-g4'], lo: 100, hi: 130, alo: 80, ahi: 100, n: 'K3 (해치백 -30, 스틱 -50)', open: 1 },
  { g: ['k9-g1', 'k9-g2', 'k9-g3'], y: [2012, 2020], lo: 160, hi: 250, n: 'K9 (13~20년)' },
  { g: ['k5-g1', 'k5-g2', 'k5-g3', 'k5-g4'], lo: 120, hi: 165, alo: 100, ahi: 130, n: 'K5 (엔진상태불량 -50)' },
  { g: ['k5-taxi-g1', 'k5-taxi-g2', 'k5-rent-g1', 'k5-rent-g2'], lo: 100, hi: 130, n: 'K5 LPG' },
  { g: ['k7-g1', 'k7-g2'], lo: 130, hi: 160, alo: 80, ahi: 110, n: 'K7 (엔진상태불량 -50)' },
  { g: ['k7-taxi-g1', 'k7-rent-g1'], lo: 80, hi: 110, n: 'K7 LPG' },
  { g: ['soul-g1', 'soul-g2', 'soul-g3'], lo: 100, hi: 150, alo: 70, ahi: 90, n: '쏘울 2008년~' },
  { g: ['niro-g1', 'niro-g2'], lo: 200, hi: 400, n: '니로 16년~', open: 1 },
  { g: ['carens-g1', 'carens-g2'], lo: 65, hi: 130, alo: 110, ahi: 130, n: '뉴카렌스·올뉴카렌스' },
  { g: ['spark-g1', 'spark-g2'], lo: 50, hi: 100, n: '스파크·더넥스트스파크' },
  { g: ['lacetti-g1'], lo: 80, hi: 140, alo: 60, ahi: 80, n: '라세티·뉴라세티' },
  { g: ['lacetti-g2'], lo: 70, hi: 90, alo: 70, ahi: 90, n: '라세티프리미어' },
  { g: ['sm3-g1', 'sm3-g2'], lo: 70, hi: 90, alo: 70, ahi: 90, n: 'SM3·뉴SM3' },
  { g: ['labo-g1'], y: [2002, 2007], lo: 60, hi: 90, n: '라보 07년 이하' },
  { g: ['labo-g1'], y: [2008, 2021], lo: 60, hi: 100, n: '라보 08년~', open: 1 },
  // 국산 화물·승합·RV·SUV
  { g: ['county-g1'], lo: 140, hi: 160, n: '카운티 D4DA·D4DD' },
  { g: ['starex-g1'], lo: 150, hi: 200, alo: 100, ahi: 120, n: '스타렉스 D4BB·D4BH' },
  { g: ['starex-g2'], lo: 130, hi: 160, n: '스타렉스 CRDI' },
  { g: ['starex-g3'], lo: 100, hi: 210, n: '그랜드스타렉스 (엔진상태 필히 확인)' },
  { g: ['starex-g4'], lo: 150, hi: 300, n: '더뉴그랜드스타렉스 (2017~2022)' },
  { g: ['damas-g1'], y: [2003, 2013], lo: 80, hi: 130, n: '다마스 13년 이하' },
  { g: ['damas-g1'], y: [2014, 2021], lo: 80, hi: 140, n: '다마스 14년~ (상태 확인)', open: 1 },
  { g: ['bongo3-g1'], y: [2004, 2007], lo: 80, hi: 110, n: '봉고3 CRDI (04년~) 수동' },
  { g: ['bongo3-g1'], y: [2008, 2011], lo: 80, hi: 120, n: '봉고3 CRDI (08년~) 수동' },
  { g: ['bongo3-g2'], lo: 100, hi: 190, n: '봉고3 CRDI (12년~) 수동', open: 1 },
  { g: ['porter-g1'], lo: 70, hi: 200, alo: 60, ahi: 90, n: '포터 (D4BX·D4BA 70~90 / D4BB 130~200)' },
  { g: ['porter-g2'], y: [2004, 2007], lo: 100, hi: 120, n: '포터2 CRDI (04년~) 수동' },
  { g: ['porter-g2'], y: [2008, 2011], lo: 100, hi: 130, n: '포터2 CRDI (08년~) 수동' },
  { g: ['porter-g3'], lo: 100, hi: 190, n: '포터2 CRDI (12년~) 수동', open: 1 },
  { g: ['carnival-g1'], lo: 80, hi: 100, alo: 80, ahi: 100, n: '카니발·카니발2' },
  { g: ['carnival-g2', 'carnival-g3'], lo: 100, hi: 140, alo: 80, ahi: 100, n: '그랜드카니발' },
  { g: ['carnival-g4'], lo: 120, hi: 200, n: '올뉴카니발 15~18년' },
  { g: ['santafe-g1'], lo: 80, hi: 110, alo: 80, ahi: 110, n: '구형 싼타페' },
  { g: ['santafe-g2'], lo: 80, hi: 100, n: '싼타페CM (엔진 확인)' },
  { g: ['santafe-g3'], lo: 90, hi: 130, n: '싼타페CM R엔진' },
  { g: ['santafe-g4'], lo: 120, hi: 200, n: '싼타페 DM' },
  { g: ['sorento-g1', 'sorento-g2'], lo: 100, hi: 180, n: '쏘렌토 CRDI·VGT' },
  { g: ['sorento-g3', 'sorento-g4'], lo: 140, hi: 160, n: '쏘렌토R·올뉴쏘렌토R' },
  { g: ['tucson-g1', 'sportage-g1'], y: [2004, 2005], lo: 110, hi: 120, n: '투싼·스포티지 (04~06년)' },
  { g: ['tucson-g1', 'sportage-g1'], y: [2006, 2010], lo: 120, hi: 140, n: '투싼·스포티지 06년~ (VGT)' },
  { g: ['tucson-g2', 'tucson-g3'], lo: 140, hi: 250, n: '투싼IX·뉴투싼IX' },
  { g: ['maxcruz-g1', 'maxcruz-g2'], y: [2013, 2018], lo: 140, hi: 250, n: '맥스크루즈 (13~18년)' },
  { g: ['sportage-g2', 'sportage-g3'], lo: 140, hi: 160, n: '스포티지R·더뉴스포티지R' },
  { g: ['mohave-g1'], lo: 100, hi: 180, n: '모하비 08년~' },
  { g: ['veracruz-g1'], lo: 100, hi: 180, n: '베라크루즈' },
];
const MAP = new Map();
for (const r of R) for (const g of r.g) { if (!MAP.has(g)) MAP.set(g, []); MAP.get(g).push(r); }
function get(genId, year) {
  const r = (MAP.get(genId) || []).find(x => (!x.y || (year >= x.y[0] && year <= x.y[1])));
  if (!r) return null;
  const o = { lo: r.lo, hi: r.hi, name: r.n, sheet: SHEET };
  if (r.alo) { o.alo = r.alo; o.ahi = r.ahi; }
  return o;
}
module.exports = { get, R, SHEET };
