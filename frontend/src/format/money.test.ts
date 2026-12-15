import { describe, expect, it } from "vitest";

import { formatMoney, formatSignedMoney } from "./money";

describe("formatMoney", () => {
  it("uses US grouping and 2 decimals for USD, CAD and MXN", () => {
    expect(formatMoney("2235", "USD")).toBe("$2,235.00");
    expect(formatMoney("1234.5", "CAD")).toBe("$1,234.50");
    expect(formatMoney("0.1", "MXN")).toBe("$0.10");
  });

  it("uses no decimals for CLP and COP", () => {
    expect(formatMoney("25000", "CLP")).toBe("$25,000");
    expect(formatMoney("1234567.5", "COP")).toBe("$1,234,568");
  });

  it("rounds the decimal string exactly, as no float could", () => {
    // As a float, 1.005 is 1.00499999999999989..., which would round to $1.00.
    expect(formatMoney("1.005", "USD")).toBe("$1.01");
    expect(formatMoney("12345678901234567.89", "USD")).toBe("$12,345,678,901,234,567.89");
  });

  it("writes negatives with a true minus sign and hides negative zero", () => {
    expect(formatMoney("-335", "USD")).toBe("−$335.00");
    expect(formatMoney("-0.001", "USD")).toBe("$0.00");
  });

  it("rejects strings that are not decimals", () => {
    expect(() => formatMoney("", "USD")).toThrow();
    expect(() => formatMoney("12,5", "USD")).toThrow();
    expect(() => formatMoney("NaN", "USD")).toThrow();
  });
});

describe("formatSignedMoney", () => {
  it("always shows the sign of a gain or loss", () => {
    expect(formatSignedMoney("40", "USD")).toBe("+$40.00");
    expect(formatSignedMoney("-335", "USD")).toBe("−$335.00");
    expect(formatSignedMoney("25000", "CLP")).toBe("+$25,000");
  });

  it("shows zero without a sign, also when it rounds to zero", () => {
    expect(formatSignedMoney("0", "CLP")).toBe("$0");
    expect(formatSignedMoney("-0.004", "USD")).toBe("$0.00");
  });
});
