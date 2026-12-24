import { expect, it } from "vitest";

import { signOf } from "./money";
import { formatPercent, formatSignedPercent } from "./percent";

it("signs gains and losses with one decimal, without multiplying by 100", () => {
  expect(formatSignedPercent("100.000000")).toBe("+100.0%");
  expect(formatSignedPercent("-14.98881431767337807606263982")).toBe("−15.0%");
  expect(formatSignedPercent("2.564102564102564")).toBe("+2.6%");
  expect(formatSignedPercent("-0.04")).toBe("0.0%");
});

it("writes a setting without trailing zeros", () => {
  expect(formatPercent("5.00")).toBe("5%");
  expect(formatPercent("2.50")).toBe("2.5%");
  expect(formatPercent("150.00")).toBe("150%");
});

it("reads the sign of a decimal string", () => {
  expect(signOf("150.00")).toBe(1);
  expect(signOf("-335")).toBe(-1);
  expect(signOf("0.00000000000000")).toBe(0);
  expect(signOf("-0.0")).toBe(0);
  expect(signOf("0.001")).toBe(1);
});
