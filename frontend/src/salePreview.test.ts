import { expect, it } from "vitest";

import { previewSale } from "./salePreview";

it.each([
  // quantity, sale price, purchase price, gain, pct
  ["15", "20.00", "10.000000", "150.00000000000000", "100.000000"],
  ["5", "18", "10.000000", "40.00000000000000", "80.000000"],
  ["50", "20", "30.000000", "-500.00000000000000", "-33.333333"],
  ["2", "10", "10.000000", "0.00000000000000", "0.000000"],
  [".5", "10.", "9.000000", "0.50000000000000", "11.111111"],
  // Floats would give 0.010000000000000009 and lose the last digits of the second one.
  ["0.1", "1.1", "1.000000", "0.01000000000000", "10.000000"],
  ["123456789012.12345678", "2", "1.000000", "123456789012.12345678000000", "100.000000"],
])("sells %s at %s, bought at %s", (quantity, salePrice, purchasePrice, gain, pct) => {
  expect(previewSale(quantity, salePrice, purchasePrice)).toEqual({ gain, pct });
});

it.each(["", ".", "abc", "-1", "1e3", "1,000", "0.123456789"])(
  "has no preview for the quantity %j",
  (quantity) => {
    expect(previewSale(quantity, "20", "10")).toBeNull();
  },
);
