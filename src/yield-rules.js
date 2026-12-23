/*
 * 수율 계산 규칙 (공개용)
 *
 * 화면 코드는 이 파일의 함수만 부릅니다. 계산 방식이 다른 곳에 쓸 때는 이 파일만 바꾸면 됩니다.
 * 모든 공정에 같은 원칙을 씁니다:  수율 = 그 공정에서 나온 양품 ÷ 그 공정에 들어간 양
 *
 *   세척 수율 = 세척 후 ÷ 투입(해동 후, 없으면 출고)
 *   가열 수율 = 가열 후 ÷ 가열 전
 *   포장 수율 = 완제품 ÷ 포장 투입(가열 제품은 가열 후, 아니면 세척 후 + 소스)
 *   종합 수율 = 완제품 ÷ 총투입(원료 + 소스)
 *   기준 종합 = 위 공정 기준값을 차례로 적용했을 때 나와야 하는 종합 수율
 */
const YieldRules = (() => {
  const div = (a, b) => (a != null && b ? a / b : null);
  const rate = v => (v == null || v === "" || !isFinite(+v) ? null : +v / 100);

  /** 첫 공정에 들어간 원료(kg) */
  const inputKg = o => (o.thaw != null ? o.thaw : o.rel || null);

  /** 포장 공정에 들어간 양(kg) */
  function packInputKg(o) {
    if (o.heatOut != null) return o.heatOut;
    const base = o.wash != null ? o.wash : o.noWash ? inputKg(o) : null;
    return base != null ? base + (o.sauceKg || 0) : null;
  }

  /** 로트(또는 로트 합계)에 수율을 계산해 붙인다 */
  function apply(o) {
    const packed = o.nPacks > 0;
    o.inKg = inputKg(o);
    o.packIn = packInputKg(o);
    o.feedKg = o.inKg != null ? o.inKg + (o.sauceKg || 0) : null; // 총투입: 원료 + 소스
    o.outKg = o.packKg + o.remainKg + o.wasteKg; // 입력 오류 검사용: 포장 공정에서 나온 전체 중량
    o.washYield = div(o.wash || null, o.inKg);
    o.washLoss = o.washYield != null ? 1 - o.washYield : null;
    o.heatYield = div(o.heatOut, o.heatIn);
    o.packYield = packed ? div(o.packKg, o.packIn) : null;
    o.wasteRate = packed ? div(o.wasteKg, o.packIn) : null;
    o.totalYield = packed ? div(o.packKg, o.feedKg) : null;
    return o;
  }

  /** 제품 기준값으로 계산한 기준 종합 수율. 필요한 기준이 비어 있으면 null */
  function target(p, noWash) {
    const wash = noWash ? 1 : rate(p.stdWash);
    const pack = rate(p.stdPack);
    const heat = p.needsHeat ? rate(p.stdHeat) : 1;
    if (!wash || !pack || !heat) return null;
    const sauce = +p.bomMeat && +p.bomSauce ? +p.bomSauce / +p.bomMeat : 0;
    // 원료 1kg 기준: 세척 후 wash, 소스 wash×sauce 를 더해 가열·포장
    return (wash * (1 + sauce) * heat * pack) / (1 + wash * sauce);
  }

  /** 기준보다 덜 나온 완제품(kg). 음수면 기준보다 많이 나온 것 */
  const shortageKg = (o, targetYield) =>
    o.totalYield == null || !targetYield ? null : (targetYield - o.totalYield) * o.feedKg;

  return { inputKg, packInputKg, apply, target, shortageKg };
})();
if (typeof module !== "undefined") module.exports = YieldRules;
