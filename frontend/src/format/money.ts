/**
 * Money formatting for display. Amounts arrive from the API as decimal strings and are
 * handed to Intl as strings (ES2023), so they are never turned into JavaScript numbers.
 */

// Replaced by the generated enum once the backend defines currencies (stage 1.1).
export type Currency = "CAD" | "CLP" | "COP" | "MXN" | "USD";

type SignDisplay = "negative" | "exceptZero";

const DECIMAL = /^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/;
const MINUS = "−";
const formatters = new Map<string, Intl.NumberFormat>();

function toDecimal(amount: string): Intl.StringNumericLiteral {
  if (!DECIMAL.test(amount)) {
    throw new Error(`Not a decimal amount: "${amount}"`);
  }
  return amount as Intl.StringNumericLiteral;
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
