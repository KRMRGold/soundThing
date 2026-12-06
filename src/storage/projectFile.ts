import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { instrumentRanges } from "../audio/instrumentSettings";
import { defaultBpm, isBpm } from "../audio/tempo";
import { isPadSample, maxDrumPads, padsPerPage, rackPadCount } from "../audio/drumRack";
import { referencedSourceIds } from "./sourceReferences";
import { isAudioRegion, maxParts } from "../audio/sampleEditing";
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
const MANIFEST_PATH = "manifest.json";

type ProjectAudioSource = Omit<AudioSourceRecord, "blob" | "contentHash"> & {
  archivePath: string;
};

type ProjectManifest = {
  format: typeof PROJECT_FORMAT;
  version: typeof SAMPLER_VERSION | typeof INSTRUMENT_VERSION | typeof TEMPO_VERSION | typeof RACK_VERSION | typeof SOURCE_SLOTS_VERSION;
  createdAt: string;
  soundThings: StoredSoundThing[];
  audioSources: ProjectAudioSource[];
  masterBpm?: number;
};

export type ImportedProject = {
  soundThings: StoredSoundThing[];
  audioSources: AudioSourceRecord[];
  masterBpm?: number;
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
      && !(version === SOURCE_SLOTS_VERSION && mode === "empty")) {
      throw new Error(`Sound thing ${index + 1} uses an unsupported mode.`);
    }
    if ((mode === "empty") !== (item.sourceId === "")) throw new Error(`Sound thing ${index + 1} has an invalid source.`);
    if (item.parts !== undefined && (version !== SOURCE_SLOTS_VERSION || (mode !== undefined && mode !== "sample")
      || !Array.isArray(item.parts) || item.parts.length > maxParts || !item.parts.every(isAudioRegion))) {
      throw new Error(`Sound thing ${index + 1} has invalid combined regions.`);
    }
    if (mode === "instrument" && (!isRecord(instrument)
      || (instrument.hold !== "play-through" && instrument.hold !== "loop")
      || Object.keys(instrumentRanges).some((key) => !Number.isFinite(instrument[key])))) {
      throw new Error(`Sound thing ${index + 1} has invalid instrument settings.`);
    }
    if (tempo !== undefined && (!isRecord(tempo) || mode === "instrument" || mode === "drumRack" || !isBpm(tempo.originalBpm)
      || (tempo.sync !== "off" && tempo.sync !== "repitch")
      || (tempo.quantize !== "none" && tempo.quantize !== "beat" && tempo.quantize !== "bar"))) {
      throw new Error(`Sound thing ${index + 1} has invalid tempo settings.`);
    }
    if (mode === "drumRack" && (!isRecord(rack)
      || !["transient", "beat", "region", "manual"].includes(String(rack.mode))
      || !isBpm(rack.bpm) || typeof rack.sensitivity !== "number" || !Number.isFinite(rack.sensitivity)
      || !Number.isInteger(rack.regions) || ![0.25, 0.5, 1, 2, 4].includes(Number(rack.beatDivision))
      || !Array.isArray(rack.pads) || rack.pads.length === 0 || rack.pads.length > (version < SOURCE_SLOTS_VERSION ? padsPerPage : maxDrumPads)
      || rack.pads.some((pad) => !isRecord(pad) || !Number.isFinite(pad.start) || !Number.isFinite(pad.volumeDb) || !Number.isInteger(pad.choke)))) {
      throw new Error(`Sound thing ${index + 1} has invalid drum rack settings.`);
    }
    if (isRecord(rack)) {
      const samples = rack.samples;
      if ((version < SOURCE_SLOTS_VERSION && (rack.padCount !== undefined || samples !== undefined))
        || (rack.padCount !== undefined && (typeof rack.padCount !== "number" || !Number.isInteger(rack.padCount) || rack.padCount < 1 || rack.padCount > maxDrumPads))
        || (samples !== undefined && (!isRecord(samples) || Object.entries(samples).some(([slot, sample]) => {
          const index = Number(slot);
          return String(index) !== slot || !Number.isInteger(index) || index < 0 || index >= maxDrumPads || !isPadSample(sample);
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

export async function createProjectFile(
  soundThings: StoredSoundThing[],
  availableSources: AudioSourceRecord[],
  masterBpm = defaultBpm,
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
  const hasTempo = masterBpm !== defaultBpm || normalized.some((thing) => thing.tempo);
  const hasRack = normalized.some((thing) => thing.mode === "drumRack");
  const hasSlots = normalized.some((thing) => thing.mode === "empty" || thing.parts || (thing.rack && (rackPadCount(thing.rack) !== padsPerPage || thing.rack.samples)));
  const manifest: ProjectManifest = {
    format: PROJECT_FORMAT,
    version: hasSlots ? SOURCE_SLOTS_VERSION : hasRack ? RACK_VERSION : hasTempo ? TEMPO_VERSION : normalized.some((thing) => thing.mode === "instrument") ? INSTRUMENT_VERSION : SAMPLER_VERSION,
    createdAt: new Date().toISOString(),
    soundThings: normalized,
    audioSources,
    ...((hasTempo || hasRack || hasSlots) && { masterBpm }),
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
  if (parsed.version !== SAMPLER_VERSION && parsed.version !== INSTRUMENT_VERSION && parsed.version !== TEMPO_VERSION && parsed.version !== RACK_VERSION && parsed.version !== SOURCE_SLOTS_VERSION) {
    throw new Error(`This project uses an unsupported format version (${String(parsed.version)}).`);
  }
  if (parsed.version >= TEMPO_VERSION && !isBpm(parsed.masterBpm)) throw new Error("This project has an invalid master tempo.");

  const soundThings = validateSoundThings(parsed.soundThings, parsed.version);
  if (new Set(soundThings.map((thing) => thing.id)).size !== soundThings.length) {
    throw new Error("This project contains duplicate sound-thing IDs.");
  }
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

  return { soundThings, audioSources, ...(parsed.version >= TEMPO_VERSION && { masterBpm: parsed.masterBpm as number }) };
}
