// 실행: node --test tests/yield-rules.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const Y = require("../src/yield-rules.js");
const { SAMPLE_DATA, resolveSample } = require("../src/sample-data.js");

const lot = o => ({ noWash: false, rel: 0, thaw: null, wash: null, heatIn: null, heatOut: null, packKg: 0, remainKg: 0, wasteKg: 0, sauceKg: 0, nPacks: 0, ...o });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("가열하지 않는 제품: 포장 투입은 세척 후 + 소스", () => {
  const o = Y.apply(lot({ rel: 105, thaw: 100, wash: 90, sauceKg: 10, packKg: 95, remainKg: 3, wasteKg: 2, nPacks: 1 }));
  near(o.washYield, 0.9); near(o.washLoss, 0.1); near(o.packYield, 0.95); near(o.wasteRate, 0.02); near(o.totalYield, 95 / 110);
  assert.equal(o.heatYield, null);
});

test("가열 제품: 포장 투입은 가열 후 중량", () => {
  const o = Y.apply(lot({ rel: 100, thaw: 100, wash: 95, sauceKg: 5, heatIn: 100, heatOut: 80, packKg: 76, nPacks: 1 }));
  near(o.heatYield, 0.8); near(o.packYield, 0.95); near(o.totalYield, 76 / 105);
});

test("해동 중량이 없으면 출고 중량을 투입으로 쓴다", () => near(Y.apply(lot({ rel: 200, wash: 180 })).washYield, 0.9));

test("아직 입력하지 않은 공정은 0이 아니라 null", () => {
  const o = Y.apply(lot({ rel: 100 }));
  assert.equal(o.washYield, null); assert.equal(o.packYield, null); assert.equal(o.totalYield, null);
});

test("세척이 없는 공정도 종합 수율을 계산한다", () => {
  const o = Y.apply(lot({ noWash: true, rel: 100, sauceKg: 25, packKg: 120, nPacks: 1 }));
  near(o.packYield, 0.96); near(o.totalYield, 0.96);
});

test("기준 종합 수율과 부족량", () => {
  const t = Y.target({ stdWash: 90, stdPack: 95, bomMeat: 80, bomSauce: 20 });
  near(t, (0.9 * 1.25 * 0.95) / (1 + 0.9 * 0.25));
  near(Y.shortageKg({ totalYield: t - 0.1, feedKg: 200 }, t), 20);
  assert.equal(Y.target({ stdWash: 90 }), null);
  assert.equal(Y.target({ stdWash: 90, stdPack: 95, needsHeat: true }), null);
});

test("예시 데이터의 상대 날짜가 실제 날짜로 바뀐다", () => {
  const d = resolveSample(SAMPLE_DATA, "2026-03-01");
  assert.equal(d["raws/raw1"].inDate, "2026-01-20");
  assert.ok(!JSON.stringify(d).includes('"@'));
});
