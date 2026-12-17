import { expect, it } from "vitest";

import { formatQuantity } from "./quantity";

it("drops trailing zeros and keeps all 8 decimals", () => {
  expect(formatQuantity("20.00000000")).toBe("20");
  expect(formatQuantity("1500.50000000")).toBe("1,500.5");
  expect(formatQuantity("123456789012.12345678")).toBe("123,456,789,012.12345678");
});
