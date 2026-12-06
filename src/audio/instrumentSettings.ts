export type InstrumentSettings = {
  rootNote: number;
  polyphony: number;
  hold: "play-through" | "loop";
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  velocitySensitivity: number;
};

export const defaultInstrument: InstrumentSettings = {
  rootNote: 60, polyphony: 8, hold: "play-through",
  attack: 0.005, decay: 0.15, sustain: 0.8, release: 0.08, velocitySensitivity: 1,
};

export const instrumentRanges = {
  rootNote: [0, 127], polyphony: [1, 16], attack: [0, 2], decay: [0, 2],
  sustain: [0, 1], release: [0, 2], velocitySensitivity: [0, 1],
} as const;

export function normalizeInstrumentSettings(value: Partial<InstrumentSettings> = {}): InstrumentSettings {
  function read(key: keyof typeof instrumentRanges) {
    const input = value?.[key];
    const [min, max] = instrumentRanges[key];
    return typeof input === "number" && Number.isFinite(input) ? Math.max(min, Math.min(max, input)) : defaultInstrument[key];
  }
  return {
    rootNote: Math.round(read("rootNote")), polyphony: Math.round(read("polyphony")),
    hold: value?.hold === "loop" ? "loop" : "play-through",
    attack: read("attack"), decay: read("decay"), sustain: read("sustain"),
    release: read("release"), velocitySensitivity: read("velocitySensitivity"),
  };
}
