import { toDecimal } from "./money";

const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 });

/** Units without trailing zeros: "20.00000000" is `20`, "1500.50000000" is `1,500.5`. */
export function formatQuantity(quantity: string): string {
  return formatter.format(toDecimal(quantity));
}
