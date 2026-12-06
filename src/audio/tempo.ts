export const defaultBpm = 120;
export const minBpm = 20;
export const maxBpm = 400;

export type Quantize = "none" | "beat" | "bar";
export type SampleTempo = { originalBpm: number; sync: "off" | "repitch"; quantize: Quantize; phaseBeat?: number };

export function isBpm(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= minBpm && value <= maxBpm;
}

export function normalizeSampleTempo(value: Partial<SampleTempo> | undefined): SampleTempo | undefined {
  if (!value || !isBpm(value.originalBpm)) return undefined;
  return {
    originalBpm: value.originalBpm,
    sync: value.sync === "repitch" ? "repitch" : "off",
    quantize: value.quantize === "beat" || value.quantize === "bar" ? value.quantize : "none",
    ...(typeof value.phaseBeat === "number" && Number.isFinite(value.phaseBeat) && { phaseBeat: value.phaseBeat }),
  };
}

export function beatOffset(beat: number, originalBpm: number, loopLength: number) {
  const seconds = beat * 60 / originalBpm;
  const offset = ((seconds % loopLength) + loopLength) % loopLength;
  return loopLength - offset < 1e-9 ? 0 : offset;
}

export class TempoClock {
  private time: number | null = null;
  private beat = 0;

  constructor(public bpm = defaultBpm) {}

  beatAt(time: number) {
    if (this.time === null) return 0;
    return this.beat + (time - this.time) * this.bpm / 60;
  }

  timeAt(beat: number) {
    return (this.time ?? 0) + (beat - this.beat) * 60 / this.bpm;
  }

  change(bpm: number, time: number) {
    if (this.time !== null && time >= this.time) {
      this.beat = this.beatAt(time);
      this.time = time;
    }
    this.bpm = bpm;
  }

  launch(earliest: number, quantize: Quantize) {
    this.time ??= earliest;
    const time = Math.max(earliest, this.time);
    const beat = this.beatAt(time);
    if (quantize === "none") return { time, beat };
    const division = quantize === "bar" ? 4 : 1;
    const nextBeat = Math.max(0, Math.ceil((beat - 1e-9) / division) * division);
    return { time: Math.max(time, time + (nextBeat - beat) * 60 / this.bpm), beat: nextBeat };
  }
}
