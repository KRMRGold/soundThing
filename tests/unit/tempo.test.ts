import { expect, test } from "vitest";
import { beatOffset, TempoClock } from "../../src/audio/tempo";

test("quantizes against a shared grid and computes the source offset on the joined beat", () => {
  const clock = new TempoClock(90);
  expect(clock.launch(1, "bar")).toEqual({ time: 1, beat: 0 });
  const beat = clock.launch(1.33, "beat");
  expect(beat.beat).toBe(1);
  expect(beat.time).toBeCloseTo(1 + 2 / 3);
  expect(beatOffset(beat.beat, 120, 2)).toBe(0.5);
  expect(clock.launch(1.4, "none").beat).toBeCloseTo(0.6);
  expect(clock.launch(1.4, "bar").time).toBeCloseTo(1 + 8 / 3);
  expect(beatOffset(128, 120, 2)).toBe(0);
});

test("changing tempo preserves current beat and retimes future beat and bar starts", () => {
  const clock = new TempoClock(120);
  clock.launch(1, "none");
  const queuedBar = clock.launch(1.2, "bar");
  expect(queuedBar).toEqual({ time: 3, beat: 4 });
  clock.change(90, 1.5);
  expect(clock.beatAt(1.5)).toBe(1);
  expect(clock.beatAt(3.5)).toBe(4);
  expect(clock.timeAt(queuedBar.beat)).toBe(3.5);
});
