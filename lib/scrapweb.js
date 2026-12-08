// 차급별 폐차 보상금 웹 시세(만원). 2026년 공개 자료에서 모은 범위이며, 표에 없는 차급은 계산식으로 냅니다.
// 갱신할 때는 low·high·rep와 sources·checked를 함께 고칩니다.
const CHECKED = '2026-12-08';
const S = {
  gw: { name: '글래스월렛 폐차 보상금 시세표', url: 'https://glasswallet.com/calculate/car-scrap-subsidy/scrap-compensation-guide' },
  gwb: { name: '글래스월렛 폐차 가이드(2026.4)', url: 'https://glasswallet.com/blog/scrap-car-disposal-guide' },
  hy: { name: '헬프유 자동차 이야기', url: 'https://auto.eulbblue.com/' },
  or: { name: '포터 폐차 비용 정리(oreumse)', url: 'https://www.oreumse.com/2025/06/blog-post_45.html' },
};
const TABLE = {
  light: { label: '경차', low: 30, high: 50, rep: 40, sources: ['hy'] },
  mid: { label: '소형·중형 승용·소형 SUV', low: 25, high: 100, rep: 35, sources: ['gw', 'gwb', 'hy'] },
  large: { label: '대형 승용·중대형 SUV', low: 31, high: 63, rep: 42, sources: ['gw'] },
  truck1: { label: '1톤 화물(포터·봉고급)', low: 15, high: 61, rep: 41, sources: ['gw', 'gwb', 'or'] },
  van: { label: '승합(스타렉스급)', low: 36, high: 75, rep: 50, sources: ['gw'] },
};
function get(cls) {
  const t = TABLE[cls];
  if (!t) return null;
  return { ...t, sources: t.sources.map(k => S[k]), checked: CHECKED };
}
module.exports = { get, TABLE, CHECKED };
