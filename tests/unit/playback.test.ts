import { expect, test } from "vitest";
import { planPlayback, playheadAt } from "../../src/audio/playback";

const region = { sampleStart: 1.25, sampleEnd: 2.25 };

test("one-shot resume plans a duration measured in source seconds", () => {
  expect(planPlayback({ ...region, loop: false }, 1.75)).toEqual({ offset: 1.75, sourceDuration: 0.5 });
  expect(planPlayback({ ...region, loop: false }, 2.25)).toEqual({ offset: 1.25, sourceDuration: 1 });
});

test("loop resume has no fixed duration and ignores offsets outside the region", () => {
  expect(planPlayback({ ...region, loop: true }, 0.5)).toEqual({ offset: 1.25, sourceDuration: undefined });
  expect(planPlayback({ ...region, loop: true }, 2)).toEqual({ offset: 2, sourceDuration: undefined });
});

test("the playhead accounts for rate, clamps one-shots and wraps across multiple loops", () => {
  const settings = { ...region, loop: false, playbackRate: 2 };
  expect(playheadAt(settings, 1.5, -0.5)).toBe(1.5);
  expect(playheadAt(settings, 1.5, 0.25)).toBe(2);
  expect(playheadAt(settings, 1.5, 1.25)).toBe(2.25);
  expect(playheadAt({ ...settings, loop: true }, 1.5, 0.375)).toBe(1.25);
  expect(playheadAt({ ...settings, loop: true }, 1.5, 1.25)).toBe(2);
});
