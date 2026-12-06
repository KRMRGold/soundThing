import { isBpm } from "./tempo";

export const firstPadNote = 36;
export const padKeys = ["Z", "X", "C", "V", "A", "S", "D", "F", "Q", "W", "E", "R", "1", "2", "3", "4"];
export const padsPerPage = padKeys.length;
export const maxDrumPads = 128 - firstPadNote;
export const minimumSlice = 0.008;

export type SliceMode = "transient" | "beat" | "region" | "manual";
export type DrumPad = { start: number; volumeDb: number; choke: number };
export type PadSample = DrumPad & { sourceId: string; name: string; end: number };
export type DrumRackSettings = {
  mode: SliceMode;
  sensitivity: number;
  bpm: number;
  beatDivision: number;
  regions: number;
  pads: DrumPad[];
  padCount?: number;
  samples?: Record<number, PadSample>;
};

export function rackPadCount(rack: DrumRackSettings) {
  return rack.padCount ?? padsPerPage;
}

export function makePad(start: number): DrumPad {
  return { start, volumeDb: 0, choke: 0 };
}

export function normalizeDrumRack(value: DrumRackSettings | undefined, start: number, end: number): DrumRackSettings {
  const pads = [makePad(start)];
  for (const pad of Array.isArray(value?.pads) ? value.pads : []) {
    if (!pad || !Number.isFinite(pad.start) || pad.start < start || pad.start >= end) continue;
    const normalized = {
      start: pad.start,
      volumeDb: Number.isFinite(pad.volumeDb) ? Math.max(-60, Math.min(6, pad.volumeDb)) : 0,
      choke: Number.isInteger(pad.choke) && pad.choke >= 1 && pad.choke <= 4 ? pad.choke : 0,
    };
    if (pad.start === start) pads[0] = normalized;
    else pads.push(normalized);
  }
  const sliced = [pads[0]];
  for (const pad of pads.slice(1).sort((a, b) => a.start - b.start)) {
    if (sliced.length === maxDrumPads || pad.start > end - minimumSlice) break;
    if (pad.start >= sliced[sliced.length - 1].start + minimumSlice) sliced.push(pad);
  }
  const samples: Record<number, PadSample> = {};
  for (const [key, sample] of Object.entries(value?.samples ?? {})) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index >= maxDrumPads || !isPadSample(sample)) continue;
    samples[index] = sample;
  }
  const occupied = Math.max(sliced.length, ...Object.keys(samples).map((key) => Number(key) + 1));
  const requested = Number.isInteger(value?.padCount) ? Math.min(maxDrumPads, value!.padCount!) : padsPerPage;
  const padCount = Math.max(1, occupied, requested);
  return {
    mode: value?.mode === "beat" || value?.mode === "region" || value?.mode === "manual" ? value.mode : "transient",
    sensitivity: typeof value?.sensitivity === "number" && Number.isFinite(value.sensitivity) ? Math.max(0, Math.min(100, value.sensitivity)) : 60,
    bpm: isBpm(value?.bpm) ? value.bpm : 120,
    beatDivision: [0.25, 0.5, 1, 2, 4].includes(value?.beatDivision ?? 0) ? value!.beatDivision : 1,
    regions: Number.isInteger(value?.regions) ? Math.max(1, Math.min(maxDrumPads, value!.regions)) : 4,
    pads: sliced,
    ...(padCount !== padsPerPage && { padCount }),
    ...(Object.keys(samples).length > 0 && { samples }),
  };
}

export function isPadSample(value: unknown): value is PadSample {
  if (!value || typeof value !== "object") return false;
  const sample = value as Partial<PadSample>;
  return typeof sample.sourceId === "string" && sample.sourceId.length > 0 && typeof sample.name === "string"
    && typeof sample.start === "number" && Number.isFinite(sample.start) && sample.start >= 0
    && typeof sample.end === "number" && Number.isFinite(sample.end) && sample.end > sample.start
    && typeof sample.volumeDb === "number" && Number.isFinite(sample.volumeDb) && sample.volumeDb >= -60 && sample.volumeDb <= 6
    && typeof sample.choke === "number" && Number.isInteger(sample.choke) && sample.choke >= 0 && sample.choke <= 4;
}

export function detectOnsets(channels: Float32Array[], rate: number, start: number, end: number, sensitivity: number, limit = padsPerPage - 1) {
  const first = Math.round(start * rate);
  const last = Math.min(channels[0]?.length ?? 0, Math.round(end * rate));
  const hop = Math.max(1, Math.round(rate * 0.002));
  const candidates: { frame: number; strength: number }[] = [];
  let floor = 0;
  let previous = 0;
  let attack: { frame: number; strength: number } | undefined;
  for (let frame = first; frame < last; frame += hop) {
    let peak = 0;
    const next = Math.min(last, frame + hop);
    for (const channel of channels) {
      for (let i = frame; i < next; i += 1) peak = Math.max(peak, Math.abs(channel[i]));
    }
    const strength = peak - Math.max(previous, floor * 1.5);
    if (strength >= 0.003) {
      if (!attack || frame - attack.frame >= rate * 0.035) {
        attack = { frame, strength };
        candidates.push(attack);
      } else if (frame - attack.frame < rate * 0.012) {
        // Keep the earliest rise as the marker but score the whole leading edge.
        attack.strength = Math.max(attack.strength, strength);
      }
    }
    floor += (peak - floor) * (peak > floor ? 0.13 : 0.055);
    previous = peak;
  }
  const strongest = candidates.reduce((peak, attack) => Math.max(peak, attack.strength), 0);
  const threshold = Math.max(0.003, strongest * (0.65 - 0.60 * sensitivity / 100));
  return candidates.filter(({ frame, strength }) => strength >= threshold && frame >= (start + minimumSlice) * rate && frame <= (end - minimumSlice) * rate)
    .sort((a, b) => b.strength - a.strength).slice(0, limit)
    .map(({ frame }) => frame / rate).sort((a, b) => a - b);
}

export function sliceRack(rack: DrumRackSettings, start: number, end: number, audio?: AudioBuffer) {
  if (rack.mode === "manual") return rack;
  const capacity = rackPadCount(rack);
  let markers: number[];
  if (rack.mode === "transient") {
    if (!audio) return rack;
    const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index));
    markers = detectOnsets(channels, audio.sampleRate, start, end, rack.sensitivity, capacity - 1);
  } else {
    const step = rack.mode === "beat" ? 60 / rack.bpm * rack.beatDivision : (end - start) / rack.regions;
    markers = Array.from({ length: capacity - 1 }, (_, index) => start + step * (index + 1)).filter((time) => time < end);
  }
  const pads = [start, ...markers].map((time) => rack.pads.find((pad) => pad.start === time) ?? makePad(time));
  return normalizeDrumRack({ ...rack, pads }, start, end);
}
