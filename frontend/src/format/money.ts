/**
 * Money formatting for display. Amounts arrive from the API as decimal strings and are
 * handed to Intl as strings (ES2023), so they are never turned into JavaScript numbers.
 */

import type { components } from "../api/schema";

export type Currency = components["schemas"]["Currency"];

type SignDisplay = "negative" | "exceptZero";

const DECIMAL = /^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/;
const MINUS = "−";
const formatters = new Map<string, Intl.NumberFormat>();

export function toDecimal(amount: string): Intl.StringNumericLiteral {
  if (!DECIMAL.test(amount)) {
    throw new Error(`Not a decimal amount: "${amount}"`);
  }
  return amount as Intl.StringNumericLiteral;
}

/** For filling in inputs: "20.000000" is `20`, "19.500000" is `19.5`. */
export function trimZeros(amount: string): string {
  return amount.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

/** The sign of a decimal string, read from its text: -1, 0 or 1. Picks colors, never math. */
export function signOf(amount: string): -1 | 0 | 1 {
  if (/^[+-]?0*\.?0*([eE].*)?$/.test(toDecimal(amount))) return 0;
  return amount.startsWith("-") ? -1 : 1;
}

/** One cached formatter per currency and sign style: building one is not free. */
function formatterFor(currency: Currency, signDisplay: SignDisplay): Intl.NumberFormat {
  const key = `${currency}:${signDisplay}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    // Set explicitly: Intl's own default gives COP 2 decimals (ISO 4217), the plan wants 0.
    const digits = currency === "CLP" || currency === "COP" ? 0 : 2;
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol", // plain "$", not "CA$" or "MX$"
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      signDisplay,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

function format(amount: string, currency: Currency, signDisplay: SignDisplay): string {
  // Intl writes a hyphen-minus; the mockup uses the typographic minus sign.
  return formatterFor(currency, signDisplay).format(toDecimal(amount)).replace("-", MINUS);
}

/** A price or total: `$2,235.00`, `−$335.00`, `$25,000` (CLP). */
export function formatMoney(amount: string, currency: Currency): string {
  return format(amount, currency, "negative");
}

/** A gain or loss, always signed unless zero: `+$40.00`, `−$335.00`, `$0`. */
export function formatSignedMoney(amount: string, currency: Currency): string {
  return format(amount, currency, "exceptZero");
}
