import { expect, test } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { defaultInstrument } from "../../src/audio/instrumentSettings";
import { normalizeDrumRack } from "../../src/audio/drumRack";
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
  const manifest = JSON.parse(strFromU8(unzipSync(new Uint8Array(await archive.arrayBuffer()))["manifest.json"]));
  expect(manifest.version).toBe(1);
  const imported = await readProjectFile(new File([archive], "test.soundthing"));

  expect(imported.soundThings).toEqual(things);
  expect(imported.audioSources.map(({ id }) => id)).toEqual([source.id]);
  expect(new Uint8Array(await imported.audioSources[0].blob.arrayBuffer())).toEqual(tone);
});

test("round-trips instrument settings in version 2 with shared sampler audio", async () => {
  const instrument = { ...defaultInstrument, rootNote: 48, hold: "loop" as const, polyphony: 3, velocitySensitivity: 0.3 };
  const archive = await createProjectFile([thing, { ...thing, id: "instrument", mode: "instrument", instrument }], [source]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(2);
  const imported = await readProjectFile(new File([archive], "instrument.soundthing"));
  expect(imported.soundThings).toEqual([thing, { ...thing, id: "instrument", mode: "instrument", instrument }]);
  expect(imported.audioSources).toHaveLength(1);

  delete manifest.soundThings[1].instrument.attack;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "incomplete.soundthing"))).rejects.toThrow("invalid instrument settings");
  manifest.version = 6;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "unsupported.soundthing"))).rejects.toThrow("unsupported format version (6)");
});

test("round-trips master and original tempo plus sync behavior in format 3", async () => {
  const loop = { ...thing, tempo: { originalBpm: 120, sync: "repitch" as const, quantize: "bar" as const } };
  const archive = await createProjectFile([loop], [source], 90);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(3);
  expect(await readProjectFile(new File([archive], "tempo.soundthing"))).toMatchObject({ masterBpm: 90, soundThings: [loop] });
  manifest.masterBpm = 0;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "bad-tempo.soundthing"))).rejects.toThrow("invalid master tempo");
});

test("round-trips a rack, instrument and sample with one shared source in format 4", async () => {
  const rack = normalizeDrumRack(undefined, thing.sampleStart, thing.sampleEnd);
  rack.pads.push({ start: 0.5, volumeDb: -7, choke: 2 });
  const rackCard = { ...thing, id: "rack", mode: "drumRack" as const, rack };
  const instrument = { ...thing, id: "instrument", mode: "instrument" as const, instrument: defaultInstrument };
  const archive = await createProjectFile([thing, rackCard, instrument], [source], 96);
  const data = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(data["manifest.json"]));
  expect(manifest.version).toBe(4);
  const read = await readProjectFile(new File([archive], "rack.soundthing"));
  expect(read).toMatchObject({ masterBpm: 96, soundThings: [thing, rackCard, instrument] });
  expect(read.audioSources).toHaveLength(1);
  manifest.soundThings[1].rack.pads = [{ start: "invalid", volumeDb: 0, choke: 0 }];
  data["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(data)], "bad-rack.soundthing"))).rejects.toThrow("invalid drum rack settings");
});

test("rejects exports with a missing source", async () => {
  await expect(createProjectFile([thing], [])).rejects.toThrow("missing its audio source");
});

test("rejects a file that is not a ZIP project archive", async () => {
  await expect(readProjectFile(new File(["invalid"], "test.soundthing"))).rejects.toThrow("not a valid soundThing project archive");
});
