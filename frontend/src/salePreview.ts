/**
 * The gain a sale would realize, previewed while the user types in the Sell dialog.
 *
 * The one calculation done outside the backend's domain/ module: it mirrors `sale_gain` in
 * domain/sales.py. It is display-only and never sent; the backend computes the gain that
 * counts. Decimals are held as BigInts at a fixed scale, so nothing becomes a float.
 */

// The decimals each column keeps, as in backend/app/models.py.
const QUANTITY_PLACES = 8;
const PRICE_PLACES = 6;
const PCT_PLACES = 6; // more than any screen shows

/** "10.5" at 6 places is 10500000n. Null if it isn't a plain decimal that fits. */
function toUnits(text: string, places: number): bigint | null {
  const match = /^(\d*)\.?(\d*)$/.exec(text.trim());
  if (!match) return null;
  const [, whole = "", fraction = ""] = match;
  if (whole + fraction === "" || fraction.length > places) return null;
  return BigInt(whole + fraction.padEnd(places, "0"));
}

/** The reverse: -10500000n at 6 places is "-10.500000". */
function toText(units: bigint, places: number): string {
  const digits = String(units < 0n ? -units : units).padStart(places + 1, "0");
  return `${units < 0n ? "-" : ""}${digits.slice(0, -places)}.${digits.slice(-places)}`;
}

/** Null while the quantity or the sale price isn't a valid number yet. */
export function previewSale(
  quantity: string,
  salePrice: string,
  purchasePrice: string,
): { gain: string; pct: string } | null {
  const units = toUnits(quantity, QUANTITY_PLACES);
  const sold = toUnits(salePrice, PRICE_PLACES);
  const bought = toUnits(purchasePrice, PRICE_PLACES);
  if (units === null || sold === null || !bought) return null;
  const gainPerUnit = sold - bought;
  return {
    gain: toText(units * gainPerUnit, QUANTITY_PLACES + PRICE_PLACES),
    pct: toText((gainPerUnit * 100n * 10n ** BigInt(PCT_PLACES)) / bought, PCT_PLACES),
  };
}
