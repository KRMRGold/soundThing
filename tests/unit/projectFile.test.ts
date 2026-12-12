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

test("round-trips per-card sample fades with a shared source in version 10", async () => {
  const faded = { ...thing, fadeIn: 0.06, fadeOut: 0.15 };
  const dry = { ...thing, id: "dry" };
  const archive = await createProjectFile([faded, dry], [source]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(10);
  const imported = await readProjectFile(new File([archive], "fades.soundthing"));
  expect(imported.soundThings).toEqual([faded, dry]);
  expect(imported.audioSources).toHaveLength(1);
  expect(new Uint8Array(await imported.audioSources[0].blob.arrayBuffer())).toEqual(tone);

  manifest.soundThings[0].fadeIn = -0.06;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid-fade.soundthing"))).rejects.toThrow("invalid sample fades");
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
  manifest.version = 999;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "unsupported.soundthing"))).rejects.toThrow("unsupported format version (999)");
});

test("round-trips complete banks, rack defaults, explicit Trigger and instrument pitch in format 12", async () => {
  const rack = normalizeDrumRack(undefined, thing.sampleStart, thing.sampleEnd);
  rack.triggerMode = "gate";
  rack.padCount = 96;
  rack.pads[0] = { ...rack.pads[0], gate: false };
  rack.samples = { 95: { ...rack.pads[0], sourceId: source.id, name: source.name, end: 0.7 } };
  const drums = { ...thing, id: "drums", mode: "drumRack" as const, rack };
  const instrument = { ...thing, id: "instrument", mode: "instrument" as const, instrument: { ...defaultInstrument, tune: -7 } };
  const archive = await createProjectFile([drums, instrument], [source]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(12);
  expect((await readProjectFile(new File([archive], "rack-defaults.soundthing"))).soundThings).toEqual([drums, instrument]);
  manifest.soundThings[0].rack.triggerMode = "loop";
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid-trigger.soundthing"))).rejects.toThrow("invalid drum rack pads");
});

test("opens a legacy 92-pad rack in a complete last bank and keeps its loaded pad", async () => {
  const rack = normalizeDrumRack(undefined, thing.sampleStart, thing.sampleEnd);
  const loaded = { ...rack.pads[0], sourceId: source.id, name: source.name, end: 0.7 };
  rack.padCount = 92;
  rack.samples = { 91: loaded };
  const drums = { ...thing, id: "drums", mode: "drumRack" as const, rack };
  const archive = await createProjectFile([drums], [source]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  manifest.version = 5;
  manifest.soundThings[0].rack.padCount = 92;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  const opened = await readProjectFile(new File([zipSync(contents)], "legacy-bank.soundthing"));
  expect(opened.soundThings[0].rack).toMatchObject({ padCount: 96, samples: { 91: loaded } });
});

test("round-trips instrument fades and the sound settings of slices and loaded pads in format 11", async () => {
  const instrument = { ...thing, id: "instrument", mode: "instrument" as const, fadeOut: 0.04,
    instrument: { ...defaultInstrument, hold: "gate" as const } };
  const rack = normalizeDrumRack(undefined, thing.sampleStart, thing.sampleEnd);
  const envelope = { attack: 0.03, decay: 0.12, sustain: 0.65, release: 0.25 };
  rack.pads[0] = { ...rack.pads[0], start: 0.11, fadeIn: 0.09, gate: true, tune: -3, envelope };
  rack.samples = { 1: { ...rack.pads[0], sourceId: source.id, name: source.name, end: 0.7, fadeIn: undefined, fadeOut: 0.12 } };
  const drums = { ...thing, id: "drums", mode: "drumRack" as const, rack };
  const archive = await createProjectFile([instrument, drums], [source]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(11);
  expect((await readProjectFile(new File([archive], "note-voices.soundthing"))).soundThings).toEqual([instrument, drums]);
  manifest.soundThings[1].rack.samples[1].envelope.release = -1;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid-envelope.soundthing"))).rejects.toThrow("invalid drum rack pads");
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

test("round-trips a beat offset separately from a loop's captured phase", async () => {
  const loop = { ...thing, loop: true,
    tempo: { originalBpm: 120, sync: "repitch" as const, quantize: "bar" as const, phaseBeat: 2, offsetBeats: -0.375 } };
  const archive = await createProjectFile([loop], [source], 90);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(13);
  expect(await readProjectFile(new File([archive], "beat-offset.soundthing"))).toMatchObject({ masterBpm: 90, soundThings: [loop] });
  manifest.soundThings[0].tempo.offsetBeats = 0.75;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "bad-offset.soundthing"))).rejects.toThrow("invalid tempo settings");
});

test("round-trips independent tempo pairs and rejects invalid links", async () => {
  const reference = { ...thing, id: "reference", loop: true, tempo: { originalBpm: 120, sync: "repitch" as const, quantize: "bar" as const } };
  const follower = { ...thing, id: "follower", loop: true, tempo: { originalBpm: 100, sync: "off" as const, quantize: "none" as const,
    linkReferenceId: reference.id } };
  const archive = await createProjectFile([reference, follower], [source]);
  const file = new File([archive], "linked.soundthing");
  expect((await readProjectFile(file)).soundThings).toMatchObject([reference, follower]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(14);
  manifest.soundThings[1].tempo.linkReferenceId = follower.id;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid-link.soundthing"))).rejects.toThrow("invalid loop sync link");
  await expect(createProjectFile([reference, follower, { ...follower, id: "extra" }], [source])).rejects.toThrow("invalid loop sync link");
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

test("format 7 includes everything needed to undo overdubs and retains filter routing", async () => {
  const base = { ...source, id: "base" };
  const region = { ...source, id: "region" };
  const mix = { ...thing, overdubs: [{ sourceId: base.id, parts: [{ sourceId: region.id, name: region.name, start: 0, end: 1 }] }] };
  const routing = {
    filters: [{ id: "filter", name: "Filter", position: { x: 150, y: 20 },
      settings: { type: "lowpass" as const, cutoff: 700, resonance: 1, bypass: false } }],
    routes: [{ soundId: thing.id, filterId: "filter" }],
  };
  await expect(createProjectFile([mix], [source, base])).rejects.toThrow("missing its audio source");
  const archive = await createProjectFile([mix], [source, base, region], 120, routing);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(7);
  const reopened = await readProjectFile(new File([archive], "overdub.soundthing"));
  expect(reopened).toMatchObject({ soundThings: [mix], routing });
  expect(reopened.audioSources.map(({ id }) => id)).toEqual([source.id, base.id, region.id]);

  manifest.soundThings[0].overdubs[0].sourceId = "";
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid-overdub.soundthing"))).rejects.toThrow("invalid overdub history");
});

test("rejects a file that is not a ZIP project archive", async () => {
  await expect(readProjectFile(new File(["invalid"], "test.soundthing"))).rejects.toThrow("not a valid soundThing project archive");
});

test("format 8 restores MIDI bindings and a saved overdub source, and rejects conflicting bindings", async () => {
  const loop = {
    ...thing,
    overdubSource: "card:lead" as const,
    midiBindings: { playStop: { type: "cc" as const, channel: 2, number: 42 } },
  };
  const lead = { ...thing, id: "lead" };
  const archive = await createProjectFile([loop, lead], [source]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(8);
  expect(await readProjectFile(new File([archive], "mapped.soundthing"))).toMatchObject({ soundThings: [loop, lead] });

  manifest.soundThings[1].midiBindings = loop.midiBindings;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "conflicting.soundthing")))
    .rejects.toThrow("duplicate loop MIDI bindings");
  manifest.soundThings[1].midiBindings.playStop.channel = 0;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid.soundthing"))).rejects.toThrow("invalid loop controls");
});

test("format 9 restores blank-card recording settings and MIDI Record bindings", async () => {
  const blank = {
    ...thing, id: "blank", sourceId: "", sourceName: "Blank sound", mode: "empty" as const, loop: false,
    loopRecording: { source: "mic" as const, bars: 4 as const },
    midiBindings: { record: { type: "note" as const, channel: 3, number: 55 } },
  };
  const archive = await createProjectFile([blank, thing], [source]);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(9);
  expect(await readProjectFile(new File([archive], "record.soundthing"))).toMatchObject({ soundThings: [blank, thing] });

  manifest.soundThings[0].loopRecording.bars = 3;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid-length.soundthing")))
    .rejects.toThrow("invalid loop recording settings");
  manifest.soundThings[0].loopRecording.bars = 4;
  manifest.soundThings[1].midiBindings = blank.midiBindings;
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "invalid-record-binding.soundthing")))
    .rejects.toThrow("invalid loop controls");
});

test("format 6 round-trips filter routing and rejects duplicate or missing destinations", async () => {
  const blank = { ...thing, id: "blank", sourceId: "", sourceName: "Blank sound", mode: "empty" as const };
  const combined = { ...thing, parts: [{ sourceId: source.id, name: source.name, start: 0, end: 1 }] };
  const routing = {
    filters: [{ id: "filter-id", name: "Filter 1", position: { x: 150, y: 20 },
      settings: { type: "bandpass" as const, cutoff: 700, resonance: 1, bypass: true } }],
    routes: [{ soundId: thing.id, filterId: "filter-id" }],
  };
  const archive = await createProjectFile([combined, blank], [source], 110, routing);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(strFromU8(contents["manifest.json"]));
  expect(manifest.version).toBe(6);
  expect(await readProjectFile(new File([archive], "routing.soundthing")))
    .toMatchObject({ soundThings: [combined, blank], masterBpm: 110, routing });
  manifest.routing.routes.push({ soundId: thing.id, filterId: "filter-id" });
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "duplicate-route.soundthing")))
    .rejects.toThrow("invalid audio connection");
  manifest.routing.routes = [{ soundId: thing.id, filterId: "missing" }];
  contents["manifest.json"] = strToU8(JSON.stringify(manifest));
  await expect(readProjectFile(new File([zipSync(contents)], "missing-filter.soundthing")))
    .rejects.toThrow("invalid audio connection");
});
