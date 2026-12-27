import { toDecimal } from "./money";

const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 });

/** Units without trailing zeros: "20.00000000" is `20`, "1500.50000000" is `1,500.5`. */
export function formatQuantity(quantity: string): string {
  return formatter.format(toDecimal(quantity));
}

/** `5 units`, `1 unit`. */
export function formatUnits(quantity: string): string {
  const units = formatQuantity(quantity);
  return `${units} ${units === "1" ? "unit" : "units"}`;
}

/** For "this will also delete" lists: ["2 lots"], ["1 price"], and nothing for zero. */
export function countOf(count: number, noun: string): string[] {
  return count === 0 ? [] : [`${count} ${noun}${count === 1 ? "" : "s"}`];
}
