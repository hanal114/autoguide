// 행정구역 (시·도 → 시·군·구 → 행정동) — 행정안전부 행정동 기준 2026-10-01 (vuski/admdongkor 데이터에서 추출)
// metro: 특별시·광역시·특별자치시·통합특별시 / province: 도·특별자치도
const RAW0 = require('./regions-data.json');
// 도 지역의 일반구(수원시장안구 등)는 시 하나로 묶음 → 도 대리점은 '시·군' 단위로 고름
const RAW = { ...RAW0, sido: RAW0.sido.map(([name, type, gs]) => {
  if (type !== 'province') return [name, type, gs];
  const m = new Map();
  for (const [g, ds] of gs) { const k = (g.match(/^(.+?시).+구$/) || [, g])[1]; m.set(k, (m.get(k) || []).concat(ds)); }
  return [name, type, [...m.entries()]];
}) };
const SHORT = { 서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천', 대전광역시: '대전', 울산광역시: '울산', 세종특별자치시: '세종', 전남광주통합특별시: '전남광주', 경기도: '경기', 강원특별자치도: '강원', 충청북도: '충북', 충청남도: '충남', 전북특별자치도: '전북', 경상북도: '경북', 경상남도: '경남', 제주특별자치도: '제주' };
const ALIAS = { 광주: '전남광주통합특별시', 광주광역시: '전남광주통합특별시', 전남: '전남광주통합특별시', 전라남도: '전남광주통합특별시', 전라북도: '전북특별자치도', 강원도: '강원특별자치도', 제주도: '제주특별자치도' };
const SIDO = RAW.sido.map(([name, type, gs]) => ({ name, short: SHORT[name] || name, type, sgg: gs.map(g => g[0]), dongs: Object.fromEntries(gs) }));
const byName = n => { let s = String(n || '').trim(); s = ALIAS[s] || s; return SIDO.find(x => x.name === s || x.short === s) || null; };
const json = () => JSON.stringify(RAW.sido);
module.exports = { SIDO, byName, json, asOf: RAW.asOf };
