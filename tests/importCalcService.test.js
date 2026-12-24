/**
 * importCalcService.test.js — 100% coverage tests for the import calculator
 *
 * Tests every function, branch, and edge case:
 *  - calculateImportCost: classic/aged/modern, OMSP, CO₂ bands, NOx, fuel types
 *  - getVrtRateFromCo2: all 20 bands + edge cases
 *  - calculateNoxLevy: all 3 steps + edge cases
 *  - calcMargin: profitable / breakeven / loss
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  calculateImportCost,
  calcMargin,
  getVrtRateFromCo2,
  calculateNoxLevy,
  CUSTOMS_RATE,
  VAT_RATE,
  DEFAULT_VRT_RATE,
  CUSTOMS_EXEMPT_AGE,
  CLASSIC_VRT,
} from '../src/services/importCalcService.js';

// ═══════════════════════════════════════════════════════════════
// calculateImportCost — core tax calculations
// ═══════════════════════════════════════════════════════════════

test('importCalcService — calculateImportCost', async (t) => {

  // ── Classic car (30+ years) ────────────────────────────────

  await t.test('classic car (1985 Toyota AE86, €5000) — customs exempt', () => {
    const r = calculateImportCost({ carPrice: 5000, carYear: 1985, shippingCost: 1400, miscCosts: 500 });

    assert.strictEqual(r.isClassic, true);
    assert.ok(r.carAge >= 30, `carAge ${r.carAge} should be >= 30`);

    // Customs: exempt for classics
    assert.strictEqual(r.customsDuty, 0);
    assert.strictEqual(r.customsValue, 5000 + 1400); // landed value

    // VAT: base = landed value + customs (0) = 6400
    assert.strictEqual(r.vatBase, 6400);
    assert.strictEqual(r.vatAmount, Math.round(6400 * VAT_RATE));

    // VRT: flat rate for cars more than 30 years old
    assert.strictEqual(r.isFlatVrt, true);
    assert.strictEqual(r.vrtAmount, CLASSIC_VRT);

    // NOx: 0 for petrol
    assert.strictEqual(r.noxLevy, 0);
    assert.strictEqual(r.fuelType, 'petrol');

    assert.strictEqual(r.warningKey, 'warnClassic');

    // Total landed
    const expectedTax = 0 + r.vatAmount + r.vrtAmount + 0;
    assert.strictEqual(r.totalImportTax, expectedTax);
    assert.strictEqual(r.totalLanded, 5000 + expectedTax + 1400 + 500);
  });

  await t.test('flat VRT ignores OMSP, CO₂ and NOx', () => {
    const r = calculateImportCost({ carPrice: 3000, carYear: 1990, omsp: 15000, co2Gkm: 250, noxMgKm: 200 });
    assert.strictEqual(r.vrtAmount, CLASSIC_VRT);
    assert.strictEqual(r.noxLevy, 0);
    assert.strictEqual(r.isNoxMissing, false);
  });

  await t.test('OMSP override replaces the estimate', () => {
    const r = calculateImportCost({ carPrice: 3000, carYear: 2015, omsp: 15000 });
    assert.strictEqual(r.omspOverride, 15000);
    assert.strictEqual(r.vrtBase, 15000);
    assert.strictEqual(r.vrtAmount, Math.round(15000 * DEFAULT_VRT_RATE));
  });

  // ── Modern car (under 20 years) ───────────────────────────

  await t.test('modern car (2015, €8000) — pays customs', () => {
    const r = calculateImportCost({ carPrice: 8000, carYear: 2015, shippingCost: 1400, miscCosts: 500 });

    assert.strictEqual(r.isClassic, false);
    assert.ok(r.carAge < 30);

    // Customs: 10% of landed value (8000 + 1400 = 9400)
    assert.strictEqual(r.customsValue, 9400);
    assert.strictEqual(r.customsDuty, Math.round(9400 * CUSTOMS_RATE));

    // VAT: base = landed value + customs
    assert.strictEqual(r.vatBase, 9400 + r.customsDuty);
    assert.strictEqual(r.vatAmount, Math.round(r.vatBase * VAT_RATE));

    // VRT: OMSP estimate = 1.1× for modern
    assert.strictEqual(r.estimatedOmsp, 8800);
    assert.strictEqual(r.vrtBase, 8800);

    assert.strictEqual(r.warningKey, 'warnEstimate');
  });

  await t.test('modern car with CO₂ input — precise VRT band', () => {
    const r = calculateImportCost({ carPrice: 8000, carYear: 2015, co2Gkm: 120, registrationYear: 2026 });

    assert.strictEqual(r.vrtRate, 0.16); // 116–120 g/km
    assert.strictEqual(r.co2Gkm, 120);
    assert.strictEqual(r.warningKey, 'warnCo2');
  });

  await t.test('minimum VRT applies to very cheap cars', () => {
    const r = calculateImportCost({ carPrice: 500, carYear: 2015, co2Gkm: 120, registrationYear: 2026 });
    assert.strictEqual(r.vrtAmount, 320);
  });

  await t.test('registration year decides both the age and the VRT rate', () => {
    const car = { carPrice: 8000, carYear: 1996, co2Gkm: 200 };
    assert.strictEqual(calculateImportCost({ ...car, registrationYear: 2026 }).vrtRate, 0.41);
    assert.strictEqual(calculateImportCost({ ...car, registrationYear: 2026 }).isFlatVrt, false);
    assert.strictEqual(calculateImportCost({ ...car, registrationYear: 2027 }).vrtAmount, CLASSIC_VRT);
  });

  // ── Diesel with NOx ───────────────────────────────────────

  await t.test('diesel car with NOx levy', () => {
    const r = calculateImportCost({ carPrice: 8000, carYear: 2015, fuelType: 'diesel', noxMgKm: 80 });

    assert.strictEqual(r.fuelType, 'diesel');
    assert.strictEqual(r.noxMgKm, 80);
    assert.strictEqual(r.noxLevy, calculateNoxLevy(80));
    assert.ok(r.noxLevy > 0);
    assert.ok(r.totalImportTax > 0);
  });

  await t.test('diesel without NOx data is flagged as missing', () => {
    const r = calculateImportCost({ carPrice: 8000, carYear: 2015, fuelType: 'diesel' });
    assert.strictEqual(r.noxLevy, 0);
    assert.strictEqual(r.isNoxMissing, true);
  });

  await t.test('petrol and hybrid cars pay the NOx charge too', () => {
    for (const fuelType of ['petrol', 'hybrid']) {
      const r = calculateImportCost({ carPrice: 8000, carYear: 2015, fuelType, noxMgKm: 60 });
      assert.strictEqual(r.noxLevy, 500);
      assert.strictEqual(r.isNoxMissing, false);
    }
  });

  await t.test('electric car pays the lowest VRT rate and no NOx charge', () => {
    const r = calculateImportCost({ carPrice: 8000, carYear: 2020, fuelType: 'electric', noxMgKm: 60 });
    assert.strictEqual(r.noxLevy, 0);
    assert.strictEqual(r.isNoxMissing, false);
    assert.strictEqual(r.vrtRate, 0.07);
  });

  // ── Defaults ──────────────────────────────────────────────

  await t.test('default shipping = 1400, default misc = 500', () => {
    const r = calculateImportCost({ carPrice: 5000, carYear: 2015 });
    assert.strictEqual(r.shippingCost, 1400);
    assert.strictEqual(r.miscCosts, 500);
  });

  await t.test('default fuelType = petrol', () => {
    const r = calculateImportCost({ carPrice: 5000, carYear: 2015 });
    assert.strictEqual(r.fuelType, 'petrol');
  });

  await t.test('co2Gkm default = null (uses DEFAULT_VRT_RATE)', () => {
    const r = calculateImportCost({ carPrice: 5000, carYear: 2015 });
    assert.strictEqual(r.co2Gkm, null);
    assert.strictEqual(r.vrtRate, DEFAULT_VRT_RATE);
  });

  // ── Edge cases ────────────────────────────────────────────

  await t.test('zero carPrice', () => {
    const r = calculateImportCost({ carPrice: 0, carYear: 2015 });
    assert.strictEqual(r.carPrice, 0);
    assert.strictEqual(r.customsValue, 1400); // shipping only
    assert.strictEqual(r.estimatedOmsp, 0);
    assert.strictEqual(r.vrtAmount, 0);
  });

  await t.test('very high carPrice (€100,000)', () => {
    const r = calculateImportCost({ carPrice: 100000, carYear: 2020 });
    assert.ok(r.totalLanded > 100000);
    assert.ok(r.customsDuty > 0);
    assert.ok(r.vatAmount > 0);
    assert.ok(r.vrtAmount > 0);
  });

  await t.test('exactly 30 years old = classic', () => {
    const currentYear = new Date().getFullYear();
    const r = calculateImportCost({ carPrice: 5000, carYear: currentYear - 30 });
    assert.strictEqual(r.isClassic, true);
    assert.strictEqual(r.customsDuty, 0);
  });

  await t.test('29 years old = NOT classic', () => {
    const currentYear = new Date().getFullYear();
    const r = calculateImportCost({ carPrice: 5000, carYear: currentYear - 29 });
    assert.strictEqual(r.isClassic, false);
    assert.ok(r.customsDuty > 0);
  });

  await t.test('return object has all expected fields', () => {
    const r = calculateImportCost({ carPrice: 5000, carYear: 2015 });
    const expectedFields = [
      'carPrice', 'carYear', 'carAge', 'isClassic',
      'customsValue', 'customsDuty', 'vatAmount', 'vatBase',
      'vrtAmount', 'vrtRate', 'vrtBase', 'estimatedOmsp', 'omspOverride',
      'co2Gkm', 'fuelType', 'noxMgKm', 'noxLevy',
      'shippingCost', 'miscCosts', 'totalImportTax', 'totalLanded', 'warningKey',
    ];
    for (const field of expectedFields) {
      assert.ok(field in r, `Missing field: ${field}`);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// getVrtRateFromCo2 — all 20 bands
// ═══════════════════════════════════════════════════════════════

test('importCalcService — getVrtRateFromCo2', async (t) => {
  // Band boundaries
  const cases = [
    [0, 0.07],     // Band 1: 0–50
    [50, 0.07],    // upper boundary of Band 1
    [51, 0.09],    // Band 2: 51–80
    [80, 0.09],
    [81, 0.0975],  // Band 3: 81–85
    [85, 0.0975],
    [86, 0.105],   // Band 4: 86–90
    [90, 0.105],
    [91, 0.1125],  // Band 5: 91–95
    [95, 0.1125],
    [96, 0.12],    // Band 6: 96–100
    [100, 0.12],
    [101, 0.1275],  // Band 7: 101–105
    [105, 0.1275],
    [106, 0.135],   // Band 8: 106–110
    [110, 0.135],
    [111, 0.1525],  // Band 9: 111–115
    [115, 0.1525],
    [116, 0.16],   // Band 10: 116–120
    [120, 0.16],
    [121, 0.1675],  // Band 11: 121–125
    [125, 0.1675],
    [126, 0.175],   // Band 12: 126–130
    [130, 0.175],
    [131, 0.1925],  // Band 13: 131–135
    [135, 0.1925],
    [136, 0.20],   // Band 14: 136–140
    [140, 0.20],
    [141, 0.215],  // Band 15: 141–145
    [145, 0.215],
    [146, 0.25],   // Band 16: 146–150
    [150, 0.25],
    [151, 0.275],  // Band 17: 151–155
    [155, 0.275],
    [156, 0.30],   // Band 18: 156–170
    [170, 0.30],
    [171, 0.35],  // Band 19: 171–190
    [190, 0.35],
    [191, 0.41],   // Band 20: 191+
    [250, 0.41],
    [500, 0.41],
  ];

  for (const [co2, expected] of cases) {
    await t.test(`CO₂ ${co2} g/km → ${(expected * 100).toFixed(2)}%`, () => {
      assert.strictEqual(getVrtRateFromCo2(co2, 2026), expected);
    });
  }

  await t.test('from 2027 every band above 80 g/km is one point higher', () => {
    assert.strictEqual(getVrtRateFromCo2(80, 2027), 0.09);
    assert.strictEqual(getVrtRateFromCo2(81, 2027), 0.1075);
    assert.strictEqual(getVrtRateFromCo2(120, 2027), 0.17);
    assert.strictEqual(getVrtRateFromCo2(250, 2027), 0.42);
  });

  await t.test('null CO₂ returns DEFAULT_VRT_RATE', () => {
    assert.strictEqual(getVrtRateFromCo2(null), DEFAULT_VRT_RATE);
  });

  await t.test('undefined CO₂ returns DEFAULT_VRT_RATE', () => {
    assert.strictEqual(getVrtRateFromCo2(undefined), DEFAULT_VRT_RATE);
  });

  await t.test('negative CO₂ returns DEFAULT_VRT_RATE', () => {
    assert.strictEqual(getVrtRateFromCo2(-10), DEFAULT_VRT_RATE);
  });
});

// ═══════════════════════════════════════════════════════════════
// calculateNoxLevy — each step applies only to its own milligrams
// ═══════════════════════════════════════════════════════════════

test('importCalcService — calculateNoxLevy', async (t) => {
  const cases = [
    [0, 0],
    [20, 100],
    [40, 200],
    [41, 215],
    [60, 500],
    [80, 800],
    [81, 825],
    [90, 1050], // example published by Revenue
    [200, 3800],
  ];
  for (const [nox, expected] of cases) {
    await t.test(`${nox} mg/km → €${expected}`, () => assert.strictEqual(calculateNoxLevy(nox), expected));
  }

  // Edge cases
  await t.test('null → €0', () => assert.strictEqual(calculateNoxLevy(null), 0));
  await t.test('undefined → €0', () => assert.strictEqual(calculateNoxLevy(undefined), 0));
  await t.test('negative → €0', () => assert.strictEqual(calculateNoxLevy(-5), 0));
});

// ═══════════════════════════════════════════════════════════════
// calcMargin
// ═══════════════════════════════════════════════════════════════

test('importCalcService — calcMargin', async (t) => {
  await t.test('profitable (profit > 500)', () => {
    const r = calcMargin(10000, 15000);
    assert.strictEqual(r.profit, 5000);
    assert.strictEqual(r.margin, 50);
    assert.strictEqual(r.verdict, 'profitable');
  });

  await t.test('break even (profit between -500 and 500)', () => {
    const r = calcMargin(10000, 10200);
    assert.strictEqual(r.profit, 200);
    assert.strictEqual(r.verdict, 'breakEven');
  });

  await t.test('break even — exactly 0', () => {
    const r = calcMargin(10000, 10000);
    assert.strictEqual(r.profit, 0);
    assert.strictEqual(r.verdict, 'breakEven');
  });

  await t.test('break even — exactly 500', () => {
    const r = calcMargin(10000, 10500);
    assert.strictEqual(r.profit, 500);
    assert.strictEqual(r.verdict, 'breakEven');
  });

  await t.test('break even — exactly -500', () => {
    const r = calcMargin(10000, 9500);
    assert.strictEqual(r.profit, -500);
    assert.strictEqual(r.verdict, 'breakEven');
  });

  await t.test('loss (profit < -500)', () => {
    const r = calcMargin(15000, 10000);
    assert.strictEqual(r.profit, -5000);
    assert.strictEqual(r.verdict, 'loss');
  });

  await t.test('ieMarketAvg = 0 → margin = 0', () => {
    const r = calcMargin(10000, 0);
    assert.strictEqual(r.margin, 0);
  });

  await t.test('large profitable margin', () => {
    const r = calcMargin(5000, 20000);
    assert.strictEqual(r.profit, 15000);
    assert.strictEqual(r.margin, 300); // 15000/5000 * 100
    assert.strictEqual(r.verdict, 'profitable');
  });
});

// ═══════════════════════════════════════════════════════════════
// Exported constants
// ═══════════════════════════════════════════════════════════════

test('importCalcService — exported constants', async (t) => {
  await t.test('CUSTOMS_RATE = 10%', () => assert.strictEqual(CUSTOMS_RATE, 0.10));
  await t.test('VAT_RATE = 23%', () => assert.strictEqual(VAT_RATE, 0.23));
  await t.test('DEFAULT_VRT_RATE = 20%', () => assert.strictEqual(DEFAULT_VRT_RATE, 0.20));
  await t.test('CUSTOMS_EXEMPT_AGE = 30', () => assert.strictEqual(CUSTOMS_EXEMPT_AGE, 30));
});
