import { expect, test } from "vitest";
import { waveformRange } from "../../src/audio/waveform";

test("keeps signed sample peaks inside the requested span when using cached blocks", () => {
  const samples = new Float32Array(2101).fill(0.025);
  samples[21] = -1;
  samples[96] = 0.8;
  samples[793] = -0.75;
  samples[1270] = 0.5;
  samples[2004] = -0.55;
  samples[2100] = 0.95;
  const range = { min: 0, max: 0 };
  for (const [start, end] of [[0, samples.length], [95, 1340], [97, 1290], [1004, 2100], [65, 220], [2100, 2101], [255, 767], [256, 768]]) {
    waveformRange(samples, start, end, range);
    const visible = samples.subarray(start, end);
    expect(range).toEqual({ min: Math.min(...visible), max: Math.max(...visible) });
  }
});
