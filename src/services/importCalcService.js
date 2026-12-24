/**
 * importCalcService.js
 *
 * Estimates the full cost of importing a car from Ukraine to Ireland.
 *
 *  1. Customs duty: 10% of the price plus transport. Cars of 30 years and older
 *     can qualify for a nil rate as collectors' items (CN 9705), which Revenue
 *     decides case by case.
 *  2. VAT: 23% of the price plus transport plus customs duty.
 *  3. VRT (Vehicle Registration Tax): a share of the OMSP (Open Market Selling
 *     Price, set by Revenue and not equal to the purchase price) that depends on
 *     CO₂. Cars more than 30 years old pay a flat €200.
 *  4. NOx charge: part of VRT, for every car except electric ones and those
 *     that pay the flat €200.
 *
 * Rates checked in December 2026:
 *  https://www.revenue.ie/en/vrt/index.aspx
 *  https://www.vrt.ie
 *
 * This is an estimate only. Revenue decides the final amounts.
 */

/** Customs duty on passenger cars from outside the EU */
export const CUSTOMS_RATE = 0.10;
export const CUSTOMS_EXEMPT_AGE = 30;

/** Irish VAT rate */
export const VAT_RATE = 0.23;

/** VRT for cars more than 30 years old (Category C) */
export const CLASSIC_VRT = 200;

/** Mid-range VRT rate, used while CO₂ is unknown */
export const DEFAULT_VRT_RATE = 0.20;

/** CO₂ bands in g/km (WLTP) with the VRT rate and minimum charge, since January 2022 */
const CO2_VRT_BANDS = [
  { maxCo2:  50, rate: 0.07,   min: 140 },
  { maxCo2:  80, rate: 0.09,   min: 180 },
  { maxCo2:  85, rate: 0.0975, min: 195 },
  { maxCo2:  90, rate: 0.105,  min: 210 },
  { maxCo2:  95, rate: 0.1125, min: 225 },
  { maxCo2: 100, rate: 0.12,   min: 240 },
  { maxCo2: 105, rate: 0.1275, min: 255 },
  { maxCo2: 110, rate: 0.135,  min: 270 },
  { maxCo2: 115, rate: 0.1525, min: 305 },
  { maxCo2: 120, rate: 0.16,   min: 320 },
  { maxCo2: 125, rate: 0.1675, min: 335 },
  { maxCo2: 130, rate: 0.175,  min: 350 },
  { maxCo2: 135, rate: 0.1925, min: 385 },
  { maxCo2: 140, rate: 0.20,   min: 400 },
  { maxCo2: 145, rate: 0.215,  min: 430 },
  { maxCo2: 150, rate: 0.25,   min: 500 },
  { maxCo2: 155, rate: 0.275,  min: 550 },
  { maxCo2: 170, rate: 0.30,   min: 600 },
  { maxCo2: 190, rate: 0.35,   min: 700 },
  { maxCo2: Infinity, rate: 0.41, min: 820 },
];

/** Budget 2027 adds one point to every band above 80 g/km from 1 January 2027 */
const BUDGET_2027_YEAR = 2027;
const BUDGET_2027_MIN_CO2 = 80;
const BUDGET_2027_INCREASE = 0.01;

const isKnownCo2 = (co2Gkm) => co2Gkm != null && co2Gkm >= 0;
const findBand = (co2Gkm) => CO2_VRT_BANDS.find(b => co2Gkm <= b.maxCo2);

/**
 * Get the VRT rate for a CO₂ figure.
 * @param {number|null} co2Gkm - CO₂ emissions in g/km (WLTP)
 * @param {number} [registrationYear] - Year of registration in Ireland
 * @returns {number} VRT rate as a decimal (e.g. 0.20 for 20%)
 */
export function getVrtRateFromCo2(co2Gkm, registrationYear = new Date().getFullYear()) {
  if (!isKnownCo2(co2Gkm)) return DEFAULT_VRT_RATE;
  const { rate } = findBand(co2Gkm);
  const increase = registrationYear >= BUDGET_2027_YEAR && co2Gkm > BUDGET_2027_MIN_CO2
    ? BUDGET_2027_INCREASE
    : 0;
  return Number((rate + increase).toFixed(4));
}

/**
 * NOx charge. The rate rises in steps, and each step applies only to its own
 * milligrams: €5 for the first 40 mg/km, €15 for the next 40, €25 for the rest.
 * @param {number} noxMgKm - NOx emissions in mg/km
 * @returns {number} NOx charge in EUR
 */
export function calculateNoxLevy(noxMgKm) {
  if (!noxMgKm || noxMgKm <= 0) return 0;
  const first  = Math.min(noxMgKm, 40);
  const second = Math.min(Math.max(noxMgKm - 40, 0), 40);
  const rest   = Math.max(noxMgKm - 80, 0);
  return Math.round(first * 5 + second * 15 + rest * 25);
}

/**
 * Calculate full import cost breakdown.
 *
 * @param {object} params
 * @param {number} params.carPrice       - Purchase price in EUR
 * @param {number} params.carYear        - Year of manufacture
 * @param {number} params.shippingCost   - Transport UA→IE in EUR (default 1400)
 * @param {number} params.miscCosts      - NCT prep, insurance, etc. (default 500)
 * @param {number} [params.omsp]         - Known Revenue OMSP
 * @param {number} [params.co2Gkm]       - CO₂ emissions in g/km (WLTP)
 * @param {string} [params.fuelType]     - 'petrol'|'diesel'|'hybrid'|'electric'
 * @param {number} [params.noxMgKm]      - NOx emissions in mg/km
 * @param {number} [params.registrationYear] - Year of registration in Ireland
 * @returns {ImportBreakdown}
 */
export function calculateImportCost({
  carPrice,
  carYear,
  shippingCost = 1400,
  miscCosts = 500,
  omsp = null,
  co2Gkm = null,
  fuelType = 'petrol',
  noxMgKm = null,
  registrationYear = new Date().getFullYear(),
}) {
  const carAge = registrationYear - carYear;
  const isClassic = carAge >= CUSTOMS_EXEMPT_AGE;
  const isFlatVrt = carAge > 30;

  // ── Customs duty and VAT ──────────────────────────────────────
  const customsValue = carPrice + shippingCost;
  const customsDuty = isClassic ? 0 : Math.round(customsValue * CUSTOMS_RATE);
  const vatBase = customsValue + customsDuty;
  const vatAmount = Math.round(vatBase * VAT_RATE);

  // ── VRT ───────────────────────────────────────────────────────
  const estimatedOmsp = Math.round(carPrice * 1.1);
  const vrtBase = omsp || estimatedOmsp;
  const effectiveCo2 = fuelType === 'electric' ? 0 : co2Gkm;
  const vrtRate = getVrtRateFromCo2(effectiveCo2, registrationYear);
  const vrtMinimum = isKnownCo2(effectiveCo2) ? findBand(effectiveCo2).min : 0;
  const vrtAmount = isFlatVrt
    ? CLASSIC_VRT
    : Math.max(Math.round(vrtBase * vrtRate), vrtMinimum);

  // ── NOx charge ────────────────────────────────────────────────
  const paysNox = fuelType !== 'electric' && !isFlatVrt;
  const noxLevy = paysNox ? calculateNoxLevy(noxMgKm) : 0;
  const isNoxMissing = paysNox && noxMgKm == null;

  // ── Totals ────────────────────────────────────────────────────
  const totalImportTax = customsDuty + vatAmount + vrtAmount + noxLevy;
  const totalLanded = carPrice + totalImportTax + shippingCost + miscCosts;

  let warningKey = 'warnEstimate';
  if (isFlatVrt) warningKey = 'warnClassic';
  else if (isKnownCo2(effectiveCo2)) warningKey = 'warnCo2';

  return {
    carPrice,
    carYear,
    carAge,
    isClassic,
    isFlatVrt,
    customsValue,
    customsDuty,
    vatAmount,
    vatBase,
    vrtAmount,
    vrtRate,
    vrtBase,
    estimatedOmsp,
    omspOverride: omsp,
    co2Gkm,
    fuelType,
    noxMgKm,
    noxLevy,
    isNoxMissing,
    shippingCost,
    miscCosts,
    totalImportTax,
    totalLanded,
    warningKey,
  };
}

/**
 * Calculate potential profit margin.
 *
 * @param {number} totalLanded  - Result from calculateImportCost
 * @param {number} ieMarketAvg  - Average Irish market price for this model
 * @returns {{ profit: number, margin: number, verdict: string }}
 */
export function calcMargin(totalLanded, ieMarketAvg) {
  const profit = ieMarketAvg - totalLanded;
  const margin = ieMarketAvg > 0 ? Math.round((profit / totalLanded) * 100) : 0;
  const verdict = profit > 500 ? 'profitable' : profit >= -500 ? 'breakEven' : 'loss';
  return { profit: Math.round(profit), margin, verdict };
}
