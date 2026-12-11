import { expect, test } from "vitest";
import { makeClickWav, makeToneWav } from "../fixtures/audio";
import { joinWithSilence, rebaseAudioParts, splitSequenceForSilence } from "../../src/audio/sampleEditing";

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

test("adds silence at either edge of a clip without shortening its audio", () => {
  const clip = { sourceId: "tone", name: "Tone", start: 1, end: 3 };
  const gap = { sourceId: "gap", name: "Gap", start: 0, end: 0.25 };
  const parts = [clip];
  const left = splitSequenceForSilence(parts, 0);
  const right = splitSequenceForSilence(parts, 2);
  expect(joinWithSilence(left.parts, left.after, gap, true)).toEqual([gap, { ...clip, fadeIn: true }]);
  expect(joinWithSilence(right.parts, right.after, gap, true)).toEqual([{ ...clip, fadeOut: true }, gap]);
});

test("keeps clip names and positions after trimming or reversing a combined sound", () => {
  const parts = [
    { sourceId: "a", name: "First", start: 1, end: 3, fadeOut: true },
    { sourceId: "b", name: "Second", start: 3, end: 4 },
  ];
  expect(rebaseAudioParts(parts, "reversed", 0, 3, true)).toEqual([
    { sourceId: "reversed", name: "Second", start: 0, end: 1 },
    { sourceId: "reversed", name: "First", start: 1, end: 3 },
  ]);
  expect(rebaseAudioParts(parts, "trimmed", 1.5, 1, false)).toEqual([
    { sourceId: "trimmed", name: "First", start: 0, end: 0.5 },
    { sourceId: "trimmed", name: "Second", start: 0.5, end: 1 },
  ]);
});
