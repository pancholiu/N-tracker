import { expect, it } from "vitest";

import { spreadLabels } from "./spreadLabels";

it.each([
  ["leaves labels with enough room where they are", [10, 50, 90], [10, 50, 90]],
  ["pushes a close label away", [50, 52], [50, 64]],
  ["pushes a whole run of close labels", [50, 52, 60], [50, 64, 78]],
  ["pulls labels back when the push runs past the end", [97, 99], [86, 100]],
  ["keeps the order received, whatever the positions", [52, 90, 50], [64, 90, 50]],
  ["separates labels that want the same place", [0, 0], [0, 14]],
  ["does nothing without labels", [], []],
])("%s", (_, wanted, expected) => {
  expect(spreadLabels(wanted, 14, 0, 100)).toEqual(expected);
});

it("shares the space evenly when the labels can't all fit", () => {
  expect(spreadLabels([5, 5, 5, 5, 5], 14, 0, 40)).toEqual([0, 10, 20, 30, 40]);
});
