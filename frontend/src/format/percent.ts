/** Percents arrive from the API already as percents ("5" is 5%), as decimal strings. */

import { toDecimal } from "./money";

// `unit: "percent"` appends "%" without multiplying by 100, as `style: "percent"` would.
const signed = new Intl.NumberFormat("en-US", {
  style: "unit",
  unit: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});
const plain = new Intl.NumberFormat("en-US", {
  style: "unit",
  unit: "percent",
  maximumFractionDigits: 2,
});

/** A gain or loss: `+100.0%`, `−15.0%`, `0.0%`. Typographic minus, as in money.ts. */
export function formatSignedPercent(pct: string): string {
  return signed.format(toDecimal(pct)).replace("-", "−");
}

/** A setting such as the margin, without trailing zeros: `5%`, `2.5%`, `150%`. */
export function formatPercent(pct: string): string {
  return plain.format(toDecimal(pct));
}
