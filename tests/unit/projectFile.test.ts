import { expect, test } from "vitest";
import { createProjectFile, readProjectFile } from "../../src/storage/projectFile";
import type { AudioSourceRecord, StoredSoundThing } from "../../src/storage/workspace";
import { makeToneWav } from "../fixtures/audio";

const tone = makeToneWav({ segments: [{ freq: 440, seconds: 1 }] });
const source: AudioSourceRecord = {
  id: "tone",
  name: "tone.wav",
  mimeType: "audio/wav",
  size: tone.length,
  duration: 1,
  waveform: [0.25],
  blob: new Blob([tone], { type: "audio/wav" }),
};
const thing: StoredSoundThing = {
  id: "thing",
  sourceId: source.id,
  sourceName: source.name,
  duration: 1,
  waveform: source.waveform,
  position: { x: -200, y: 300 },
  playbackRate: 1.25,
  volumeDb: -9,
  loop: true,
  sampleStart: 0.25,
  sampleEnd: 0.75,
  loopStart: 0.25,
  loopEnd: 0.75,
};

test("round-trips sampler settings and stores shared audio only once", async () => {
  const things = [thing, { ...thing, id: "duplicate", playbackRate: 0.75 }];
  const archive = await createProjectFile(things, [source, { ...source, id: "unused" }]);
  const imported = await readProjectFile(new File([archive], "test.soundthing"));

  expect(imported.soundThings).toEqual(things);
  expect(imported.audioSources.map(({ id }) => id)).toEqual([source.id]);
  expect(new Uint8Array(await imported.audioSources[0].blob.arrayBuffer())).toEqual(tone);
});

test("rejects exports with a missing source", async () => {
  await expect(createProjectFile([thing], [])).rejects.toThrow("missing its audio source");
});

test("rejects a file that is not a ZIP project archive", async () => {
  await expect(readProjectFile(new File(["invalid"], "test.soundthing"))).rejects.toThrow("not a valid soundThing project archive");
});
