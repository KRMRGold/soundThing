import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { instrumentRanges, maxTransposeSemitones } from "../audio/instrumentSettings";
import { defaultBpm, isBeatOffset, isBpm } from "../audio/tempo";
import { hasPadVoiceSettings, isPadSample, legacyMaxDrumPads, maxDrumPads, padsPerPage, rackPadCount, validPadVoiceSettings } from "../audio/drumRack";
import { validSampleFades } from "../audio/playback";
import { referencedSourceIds } from "./sourceReferences";
import { isAudioRegion, maxParts } from "../audio/sampleEditing";
import { isOverdubSource, isOverdubVersion, maxOverdubs } from "../audio/overdub";
import { isLoopMidiBindings, loopMidiActions, midiTriggerKey, recordMidiActions } from "../audio/loopMidi";
import { isBlankLoopSettings } from "../audio/loopRecordingSettings";
import { validateRouting, type RoutingGraph } from "../audio/routing";
import {
  normalizeStoredSoundThing,
  type AudioSourceRecord,
  type StoredSoundThing,
} from "./workspace";

const PROJECT_FORMAT = "soundthing-project";
const SAMPLER_VERSION = 1;
const INSTRUMENT_VERSION = 2;
const TEMPO_VERSION = 3;
const RACK_VERSION = 4;
const SOURCE_SLOTS_VERSION = 5;
const ROUTING_VERSION = 6;
const OVERDUB_VERSION = 7;
const LOOP_MIDI_VERSION = 8;
const MIDI_RECORD_VERSION = 9;
const SAMPLE_FADES_VERSION = 10;
const NOTE_VOICE_VERSION = 11;
const RACK_DEFAULTS_VERSION = 12;
const BEAT_OFFSET_VERSION = 13;
const LINK_SYNC_VERSION = 14;
const MANIFEST_PATH = "manifest.json";

type ProjectAudioSource = Omit<AudioSourceRecord, "blob" | "contentHash"> & {
  archivePath: string;
};

type ProjectManifest = {
  format: typeof PROJECT_FORMAT;
  version: typeof SAMPLER_VERSION | typeof INSTRUMENT_VERSION | typeof TEMPO_VERSION | typeof RACK_VERSION
    | typeof SOURCE_SLOTS_VERSION | typeof ROUTING_VERSION | typeof OVERDUB_VERSION | typeof LOOP_MIDI_VERSION | typeof MIDI_RECORD_VERSION
    | typeof SAMPLE_FADES_VERSION | typeof NOTE_VOICE_VERSION | typeof RACK_DEFAULTS_VERSION | typeof BEAT_OFFSET_VERSION | typeof LINK_SYNC_VERSION;
  createdAt: string;
  soundThings: StoredSoundThing[];
  audioSources: ProjectAudioSource[];
  masterBpm?: number;
  routing?: RoutingGraph;
};

export type ImportedProject = {
  soundThings: StoredSoundThing[];
  audioSources: AudioSourceRecord[];
  masterBpm?: number;
  routing?: RoutingGraph;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateSoundThings(value: unknown, version: ProjectManifest["version"]): StoredSoundThing[] {
  if (!Array.isArray(value)) throw new Error("The project manifest has no valid sound-thing list.");

  return value.map((item, index) => {
    if (!isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.sourceId !== "string" ||
      typeof item.sourceName !== "string" ||
      typeof item.duration !== "number" ||
      !Number.isFinite(item.duration) ||
      !Array.isArray(item.waveform) ||
      !isRecord(item.position) ||
      typeof item.position.x !== "number" ||
      typeof item.position.y !== "number" ||
      typeof item.playbackRate !== "number" ||
      typeof item.volumeDb !== "number" ||
      typeof item.loop !== "boolean" ||
      !item.waveform.every((point) => typeof point === "number" && Number.isFinite(point)) ||
      ["sampleStart", "sampleEnd", "loopStart", "loopEnd"].some(
        (key) => item[key] !== undefined && (typeof item[key] !== "number" || !Number.isFinite(item[key])),
      )) {
      throw new Error(`Sound thing ${index + 1} in this project is invalid.`);
    }

    const mode = version >= INSTRUMENT_VERSION ? item.mode : undefined;
    const instrument = mode === "instrument" ? item.instrument : undefined;
    const tempo = version >= TEMPO_VERSION ? item.tempo : undefined;
    const rack = version >= RACK_VERSION && mode === "drumRack" ? item.rack : undefined;
    if (mode !== undefined && mode !== "sample" && mode !== "instrument" && !(version >= RACK_VERSION && mode === "drumRack")
      && !(version >= SOURCE_SLOTS_VERSION && mode === "empty")) {
      throw new Error(`Sound thing ${index + 1} uses an unsupported mode.`);
    }
    if ((mode === "empty") !== (item.sourceId === "")) throw new Error(`Sound thing ${index + 1} has an invalid source.`);
    if (item.parts !== undefined && (version < SOURCE_SLOTS_VERSION || (mode !== undefined && mode !== "sample")
      || !Array.isArray(item.parts) || item.parts.length > maxParts || !item.parts.every(isAudioRegion))) {
      throw new Error(`Sound thing ${index + 1} has invalid combined regions.`);
    }
    if (item.overdubs !== undefined && (version < OVERDUB_VERSION || (mode !== undefined && mode !== "sample")
      || !Array.isArray(item.overdubs) || item.overdubs.length > maxOverdubs || !item.overdubs.every(isOverdubVersion))) {
      throw new Error(`Sound thing ${index + 1} has invalid overdub history.`);
    }
    const sample = mode === undefined || mode === "sample";
    const hasFades = item.fadeIn !== undefined || item.fadeOut !== undefined;
    const noteVoices = version >= NOTE_VOICE_VERSION;
    const rackDefaults = version >= RACK_DEFAULTS_VERSION;
    const padLimit = rackDefaults ? maxDrumPads : version >= SOURCE_SLOTS_VERSION ? legacyMaxDrumPads : padsPerPage;
    if (hasFades && (!(sample && version >= SAMPLE_FADES_VERSION || mode === "instrument" && noteVoices) || !validSampleFades(item))) {
      throw new Error(`Sound thing ${index + 1} has invalid sample fades.`);
    }
    const midiRecord = mode === "empty" && version >= MIDI_RECORD_VERSION;
    if (item.midiBindings !== undefined && (version < LOOP_MIDI_VERSION || (!sample && !midiRecord)
      || !isLoopMidiBindings(item.midiBindings, midiRecord ? recordMidiActions : loopMidiActions))) {
      throw new Error(`Sound thing ${index + 1} has invalid loop controls.`);
    }
    if (item.overdubSource !== undefined && (version < LOOP_MIDI_VERSION || !sample || !isOverdubSource(item.overdubSource))) {
      throw new Error(`Sound thing ${index + 1} has invalid loop controls.`);
    }
    if (item.loopRecording !== undefined && (!midiRecord || !isBlankLoopSettings(item.loopRecording))) {
      throw new Error(`Sound thing ${index + 1} has invalid loop recording settings.`);
    }
    if (mode === "instrument" && (!isRecord(instrument)
      || (instrument.hold !== "play-through" && instrument.hold !== "loop" && !(noteVoices && instrument.hold === "gate"))
      || (instrument.tune !== undefined && (!rackDefaults || typeof instrument.tune !== "number"
        || !Number.isFinite(instrument.tune) || Math.abs(instrument.tune) > maxTransposeSemitones))
      || Object.keys(instrumentRanges).some((key) => !Number.isFinite(instrument[key])))) {
      throw new Error(`Sound thing ${index + 1} has invalid instrument settings.`);
    }
    if (tempo !== undefined && (!isRecord(tempo) || mode === "instrument" || mode === "drumRack" || !isBpm(tempo.originalBpm)
      || (tempo.sync !== "off" && tempo.sync !== "repitch")
      || (tempo.quantize !== "none" && tempo.quantize !== "beat" && tempo.quantize !== "bar")
      || (tempo.phaseBeat !== undefined && !Number.isFinite(tempo.phaseBeat))
      || (tempo.offsetBeats !== undefined && (version < BEAT_OFFSET_VERSION || !isBeatOffset(tempo.offsetBeats)))
      || (tempo.linkReferenceId !== undefined && (version < LINK_SYNC_VERSION || !sample || !item.loop || tempo.sync !== "off"
        || typeof tempo.linkReferenceId !== "string" || !tempo.linkReferenceId)))) {
      throw new Error(`Sound thing ${index + 1} has invalid tempo settings.`);
    }
    if (mode === "drumRack" && (!isRecord(rack)
      || !["transient", "beat", "region", "manual"].includes(String(rack.mode))
      || !isBpm(rack.bpm) || typeof rack.sensitivity !== "number" || !Number.isFinite(rack.sensitivity)
      || !Number.isInteger(rack.regions) || ![0.25, 0.5, 1, 2, 4].includes(Number(rack.beatDivision))
      || !Array.isArray(rack.pads) || rack.pads.length === 0 || rack.pads.length > padLimit
      || rack.pads.some((pad) => !isRecord(pad) || !Number.isFinite(pad.start) || !Number.isFinite(pad.volumeDb) || !Number.isInteger(pad.choke)
        || !validPadVoiceSettings(pad, noteVoices)))) {
      throw new Error(`Sound thing ${index + 1} has invalid drum rack settings.`);
    }
    if (isRecord(rack)) {
      const samples = rack.samples;
      if ((version < SOURCE_SLOTS_VERSION && (rack.padCount !== undefined || samples !== undefined))
        || (rack.triggerMode !== undefined && (!rackDefaults || (rack.triggerMode !== "trigger" && rack.triggerMode !== "gate")))
        || (rack.padCount !== undefined && (typeof rack.padCount !== "number" || !Number.isInteger(rack.padCount) || rack.padCount < 1 || rack.padCount > padLimit))
        || (samples !== undefined && (!isRecord(samples) || Object.entries(samples).some(([slot, sample]) => {
          const index = Number(slot);
          return String(index) !== slot || !Number.isInteger(index) || index < 0 || index >= padLimit
            || !isRecord(sample) || !isPadSample(sample) || !validPadVoiceSettings(sample, noteVoices);
        })))) throw new Error(`Sound thing ${index + 1} has invalid drum rack pads.`);
    }

    const legacyCompatible = {
      ...item,
      mode,
      instrument,
      tempo,
      ...(mode === "drumRack" && { rack }),
      sampleStart: typeof item.sampleStart === "number" ? item.sampleStart : 0,
      sampleEnd: typeof item.sampleEnd === "number" ? item.sampleEnd : item.duration,
      loopStart: typeof item.loopStart === "number" ? item.loopStart : 0,
      loopEnd: typeof item.loopEnd === "number" ? item.loopEnd : item.duration,
    } as unknown as StoredSoundThing;

    return normalizeStoredSoundThing(legacyCompatible);
  });
}

function validateRoutingForCards(value: unknown, cards: StoredSoundThing[]) {
  return validateRouting(value, new Set(cards.filter((card) => card.sourceId).map((card) => card.id)), new Set(cards.map((card) => card.id)));
}

function validateLoopLinks(cards: StoredSoundThing[]) {
  const links = cards.filter((card) => card.tempo?.linkReferenceId);
  if (!links.length) return;
  const loops = new Map(cards.filter((card) => card.sourceId && card.loop && card.tempo
    && (card.mode === undefined || card.mode === "sample")).map((card) => [card.id, card]));
  const paired = new Set<string>();
  for (const follower of links) {
    const referenceId = follower.tempo!.linkReferenceId!;
    const reference = loops.get(referenceId);
    if (!loops.has(follower.id) || follower.tempo?.sync !== "off" || !reference || reference.tempo?.linkReferenceId
      || referenceId === follower.id || paired.has(referenceId) || paired.has(follower.id)) {
      throw new Error("This project has an invalid loop sync link.");
    }
    paired.add(follower.id);
    paired.add(referenceId);
  }
}

export async function createProjectFile(
  soundThings: StoredSoundThing[],
  availableSources: AudioSourceRecord[],
  masterBpm = defaultBpm,
  routing?: RoutingGraph,
): Promise<Blob> {
  const usedSourceIds = referencedSourceIds(soundThings);
  const sources = availableSources.filter((source) => usedSourceIds.has(source.id));

  for (const sourceId of usedSourceIds) {
    if (!sources.some((source) => source.id === sourceId)) {
      throw new Error("A sound thing is missing its audio source. The project could not be exported.");
    }
  }

  const audioSources: ProjectAudioSource[] = [];
  const archive: Record<string, Uint8Array> = {};

  for (const [index, source] of sources.entries()) {
    const archivePath = `audio/source-${index + 1}.bin`;
    audioSources.push({
      id: source.id,
      name: source.name,
      mimeType: source.mimeType,
      size: source.size,
      duration: source.duration,
      waveform: source.waveform,
      archivePath,
    });
    archive[archivePath] = new Uint8Array(await source.blob.arrayBuffer());
  }

  const normalized = soundThings.map(normalizeStoredSoundThing);
  validateLoopLinks(normalized);
  const graph = routing && (routing.filters.length || routing.routes.length) ? validateRoutingForCards(routing, normalized) : undefined;
  const hasTempo = masterBpm !== defaultBpm || normalized.some((thing) => thing.tempo);
  const hasRack = normalized.some((thing) => thing.mode === "drumRack");
  const hasSlots = normalized.some((thing) => thing.mode === "empty" || thing.parts || (thing.rack && (rackPadCount(thing.rack) !== padsPerPage || thing.rack.samples)));
  const hasOverdubs = normalized.some((thing) => thing.overdubs);
  const hasLoopControls = normalized.some((thing) => thing.midiBindings || thing.overdubSource);
  const hasMidiRecord = normalized.some((thing) => thing.midiBindings?.record || thing.loopRecording);
  const hasSampleFades = normalized.some((thing) => thing.fadeIn || thing.fadeOut);
  const hasNoteVoices = normalized.some((thing) => thing.mode === "instrument" && (thing.fadeIn || thing.fadeOut || thing.instrument?.hold === "gate")
    || thing.rack && (thing.rack.pads[0]?.start !== thing.sampleStart || thing.rack.pads.some(hasPadVoiceSettings)
      || Object.values(thing.rack.samples ?? {}).some(hasPadVoiceSettings)));
  const hasRackDefaults = normalized.some(({ rack, instrument }) => instrument?.tune !== undefined || rack && (
    rack.triggerMode || rackPadCount(rack) > legacyMaxDrumPads || rack.regions > legacyMaxDrumPads
    || rack.pads.some((pad) => pad.gate === false) || Object.values(rack.samples ?? {}).some((pad) => pad.gate === false)));
  const version = normalized.some((thing) => thing.tempo?.linkReferenceId) ? LINK_SYNC_VERSION
    : normalized.some((thing) => thing.tempo?.offsetBeats) ? BEAT_OFFSET_VERSION
    : hasRackDefaults ? RACK_DEFAULTS_VERSION : hasNoteVoices ? NOTE_VOICE_VERSION : hasSampleFades ? SAMPLE_FADES_VERSION
    : hasMidiRecord ? MIDI_RECORD_VERSION : hasLoopControls ? LOOP_MIDI_VERSION : hasOverdubs ? OVERDUB_VERSION : graph ? ROUTING_VERSION
    : hasSlots ? SOURCE_SLOTS_VERSION : hasRack ? RACK_VERSION : hasTempo ? TEMPO_VERSION
    : normalized.some((thing) => thing.mode === "instrument") ? INSTRUMENT_VERSION : SAMPLER_VERSION;
  const manifest: ProjectManifest = {
    format: PROJECT_FORMAT,
    version,
    createdAt: new Date().toISOString(),
    soundThings: normalized,
    audioSources,
    ...(version >= TEMPO_VERSION && { masterBpm }),
    ...(graph && { routing: graph }),
  };

  archive[MANIFEST_PATH] = strToU8(JSON.stringify(manifest, null, 2));
  const zipped = zipSync(archive, { level: 6 });
  const bytes = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
  return new Blob([bytes], { type: "application/zip" });
}

export async function readProjectFile(file: File): Promise<ImportedProject> {
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new Error("This file is not a valid soundThing project archive.");
  }

  const manifestBytes = archive[MANIFEST_PATH];
  if (!manifestBytes) throw new Error("This project is missing its manifest.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(strFromU8(manifestBytes));
  } catch {
    throw new Error("The project manifest could not be read.");
  }

  if (!isRecord(parsed) || parsed.format !== PROJECT_FORMAT) {
    throw new Error("This is not a soundThing project file.");
  }
  if (parsed.version !== SAMPLER_VERSION && parsed.version !== INSTRUMENT_VERSION && parsed.version !== TEMPO_VERSION && parsed.version !== RACK_VERSION
    && parsed.version !== SOURCE_SLOTS_VERSION && parsed.version !== ROUTING_VERSION && parsed.version !== OVERDUB_VERSION
    && parsed.version !== LOOP_MIDI_VERSION && parsed.version !== MIDI_RECORD_VERSION && parsed.version !== SAMPLE_FADES_VERSION
    && parsed.version !== NOTE_VOICE_VERSION && parsed.version !== RACK_DEFAULTS_VERSION && parsed.version !== BEAT_OFFSET_VERSION
    && parsed.version !== LINK_SYNC_VERSION) {
    throw new Error(`This project uses an unsupported format version (${String(parsed.version)}).`);
  }
  if (parsed.version >= TEMPO_VERSION && !isBpm(parsed.masterBpm)) throw new Error("This project has an invalid master tempo.");

  const soundThings = validateSoundThings(parsed.soundThings, parsed.version);
  if (new Set(soundThings.map((thing) => thing.id)).size !== soundThings.length) {
    throw new Error("This project contains duplicate sound-thing IDs.");
  }
  validateLoopLinks(soundThings);
  const bindings = soundThings.flatMap((thing) => Object.values(thing.midiBindings ?? {}).map(midiTriggerKey));
  if (new Set(bindings).size !== bindings.length) throw new Error("This project contains duplicate loop MIDI bindings.");
  const routing = parsed.version === ROUTING_VERSION || (parsed.version > ROUTING_VERSION && parsed.routing !== undefined)
    ? validateRoutingForCards(parsed.routing, soundThings) : undefined;
  if (!Array.isArray(parsed.audioSources)) {
    throw new Error("The project manifest has no valid audio-source list.");
  }

  const audioSources: AudioSourceRecord[] = parsed.audioSources.map((item, index) => {
    if (!isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.name !== "string" ||
      typeof item.mimeType !== "string" ||
      typeof item.size !== "number" ||
      typeof item.duration !== "number" ||
      !Array.isArray(item.waveform) ||
      !item.waveform.every((point) => typeof point === "number" && Number.isFinite(point)) ||
      typeof item.archivePath !== "string" ||
      !item.archivePath.startsWith("audio/")) {
      throw new Error(`Audio source ${index + 1} in this project is invalid.`);
    }

    const bytes = archive[item.archivePath];
    if (!bytes || bytes.byteLength !== item.size) {
      throw new Error(`Audio data for "${item.name}" is missing or incomplete.`);
    }

    return {
      id: item.id,
      name: item.name,
      mimeType: item.mimeType,
      size: item.size,
      duration: item.duration,
      waveform: item.waveform as number[],
      blob: new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
        type: item.mimeType,
      }),
    };
  });

  const sourceIds = new Set(audioSources.map((source) => source.id));
  if (sourceIds.size !== audioSources.length) throw new Error("This project contains duplicate audio-source IDs.");
  if ([...referencedSourceIds(soundThings)].some((sourceId) => !sourceIds.has(sourceId))) {
    throw new Error("One or more sound things refer to missing audio sources.");
  }

  return { soundThings, audioSources,
    ...(parsed.version >= TEMPO_VERSION && { masterBpm: parsed.masterBpm as number }), ...(routing && { routing }),
  };
}
