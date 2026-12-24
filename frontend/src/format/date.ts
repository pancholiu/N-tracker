/** Dates travel as plain "YYYY-MM-DD" strings, with no time or time zone. */

/** `Dec 1`, or `Dec 1, 2025` when it isn't in the current year. */
export function formatDate(isoDate: string, today = new Date()): string {
  const sameYear = isoDate.startsWith(`${today.getFullYear()}-`);
  // A date-only string parses as midnight UTC. Formatting it in local time would show the
  // previous day anywhere west of Greenwich.
  return new Date(isoDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  });
}

/** Today in the user's time zone (`toISOString` would give the UTC day). */
export function todayIso(now = new Date()): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
