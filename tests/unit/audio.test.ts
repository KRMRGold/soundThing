import { expect, test } from "vitest";
import { makeClickWav, makeToneWav } from "../fixtures/audio";

test("writes deterministic mono PCM tone data with the expected length", () => {
  const options = { segments: [{ freq: 440, seconds: 0.1 }, { freq: 880, seconds: 0.2 }] };
  const wav = makeToneWav(options);
  const view = new DataView(wav.buffer);

  expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe("RIFF");
  expect(view.getUint16(22, true)).toBe(1);
  expect(view.getUint32(24, true)).toBe(24_000);
  expect(view.getUint32(40, true)).toBe(24_000 * 0.3 * 2);
  expect(wav).toEqual(makeToneWav(options));
});

test("writes impulses at the specified sample positions", () => {
  const wav = makeClickWav({ clicksAtSeconds: [0, 0.005, 0.01], seconds: 0.02 });
  const view = new DataView(wav.buffer);
  const impulses: number[] = [];
  for (let i = 0; i < 480; i += 1) {
    if (view.getInt16(44 + i * 2, true) !== 0) impulses.push(i);
  }
  expect(impulses).toEqual([0, 120, 240]);
});
