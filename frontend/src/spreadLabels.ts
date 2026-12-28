/**
 * Moves labels apart so that none overlap, given the pixel position each one wants.
 * Labels keep their order and stay between `min` and `max`. When they can't all fit `gap`
 * pixels apart, they share the space evenly. Returns positions in the order received.
 */
export function spreadLabels(wanted: number[], gap: number, min: number, max: number): number[] {
  const step = Math.min(gap, (max - min) / Math.max(1, wanted.length - 1));
  const order = wanted.map((_, index) => index).sort((a, b) => wanted[a]! - wanted[b]!);
  const placed = [...wanted];

  // Down the axis, push each label below the one before it...
  let limit = min;
  for (const index of order) {
    placed[index] = Math.max(placed[index]!, limit);
    limit = placed[index] + step;
  }
  // ...then back up, pull in whatever was pushed past the end.
  limit = max;
  for (const index of order.reverse()) {
    placed[index] = Math.min(placed[index]!, limit);
    limit = placed[index] - step;
  }
  return placed;
}
