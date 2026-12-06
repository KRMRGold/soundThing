import { expect, test } from "vitest";
import { detectOnsets, makePad, normalizeDrumRack, padsPerPage, sliceRack } from "../../src/audio/drumRack";

test("detects isolated click attacks across channels to within 10 ms and ignores silence", () => {
  for (const rate of [24_000, 44_100, 48_000]) {
    const stereo = [new Float32Array(rate * 2), new Float32Array(rate * 2)];
    expect(detectOnsets(stereo, rate, 0, 2, 60)).toEqual([]);
    const hits = [0.093, 0.305, 0.637, 1.356, 1.801];
    hits.forEach((time, index) => {
      for (let i = 0; i < rate * 0.005; i += 1) {
        stereo[index % 2][Math.round(time * rate) + i] = Math.sin(2 * Math.PI * i * 660 / rate) * 0.75;
      }
    });
    const markers = detectOnsets(stereo, rate, 0.2, 1.6, 60);
    expect(markers).toHaveLength(3);
    markers.forEach((time, index) => expect(Math.abs(time - hits[index + 1])).toBeLessThan(0.01));
  }
});

test("sensitivity admits quieter attacks and the loudest 15 additional attacks fit the rack", () => {
  const rate = 24_000;
  const samples = new Float32Array(rate * 3);
  for (let index = 1; index <= 20; index += 1) samples[rate * index / 10] = index % 2 === 0 ? 0.75 : 0.25;
  expect(detectOnsets([samples], rate, 0, 3, 0)).toHaveLength(10);
  expect(detectOnsets([samples], rate, 0, 3, 100)).toHaveLength(padsPerPage - 1);
});

test("creates ordered beat and equal markers and clamps imported manual pads", () => {
  const initial = normalizeDrumRack(undefined, 0.25, 2.25);
  const beat = sliceRack({ ...initial, mode: "beat", bpm: 120, beatDivision: 1 }, 0.25, 2.25);
  expect(beat.pads.map(({ start }) => start)).toEqual([0.25, 0.75, 1.25, 1.75]);
  const regions = sliceRack({ ...beat, mode: "region", regions: 3 }, 0.25, 2.25);
  expect(regions.pads[1].start).toBeCloseTo(0.25 + 2 / 3);
  const manual = normalizeDrumRack({ ...regions, mode: "manual", pads: [makePad(2.25), makePad(1.5), makePad(0.75), makePad(0.752), makePad(-20)] }, 0.25, 2.25);
  expect(manual.pads.map(({ start }) => start)).toEqual([0.25, 0.75, 1.5]);
});
