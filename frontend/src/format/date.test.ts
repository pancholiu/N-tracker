import { describe, expect, it } from "vitest";

import { formatDate, todayIso } from "./date";

describe("dates", () => {
  const today = new Date(2026, 11, 16, 23, 30); // local time

  it("shows the same calendar day in any time zone, with the year only if it differs", () => {
    expect(formatDate("2026-12-01", today)).toBe("Dec 1");
    expect(formatDate("2025-12-01", today)).toBe("Dec 1, 2025");
  });

  it("gives today's local date, also late in the evening", () => {
    expect(todayIso(today)).toBe("2026-12-16");
  });
});
