export const waveShapes = ["Sine", "Triangle", "Square", "Sawtooth", "White noise", "Pink noise", "Brown noise", "Draw"] as const;
export type WaveShape = typeof waveShapes[number];
export type AudioRegion = {
  sourceId: string;
  name: string;
  start: number;
  end: number;
  fadeIn?: boolean;
  fadeOut?: boolean;
};
export const maxParts = 64;
export const maxSilenceMs = 10_000;
export type SilenceInsertion = { lengthMs: number; smoothEdges: boolean } & ({ at: number } | { afterRegion: number });
const renderRate = 48_000;

export function createSilence(lengthMs: number) {
  if (!Number.isInteger(lengthMs) || lengthMs < 1 || lengthMs > maxSilenceMs) {
    throw new Error(`Choose a silence length from 1 to ${maxSilenceMs} ms.`);
  }
  return new AudioBuffer({ numberOfChannels: 1, length: lengthMs * renderRate / 1000, sampleRate: renderRate });
}

export function splitForSilence(region: AudioRegion, at: number) {
  if (!Number.isFinite(at) || at - region.start < 1 / renderRate || region.end - at < 1 / renderRate) {
    throw new Error("Choose a point inside the audio to insert silence.");
  }
  return [
    { ...region, end: at, fadeOut: undefined },
    { ...region, start: at, fadeIn: undefined },
  ];
}

export function insertionPoint(parts: AudioRegion[], after: number) {
  return parts.slice(0, after + 1).reduce((time, part) => time + (part.end - part.start), 0);
}

export function splitSequenceForSilence(parts: AudioRegion[], at: number) {
  let elapsed = 0;
  for (const [index, part] of parts.entries()) {
    const end = elapsed + part.end - part.start;
    if (Math.abs(at - end) < 1 / renderRate && index + 1 < parts.length) return { parts, after: index };
    if (at < end) {
      const split = splitForSilence(part, part.start + at - elapsed);
      return { parts: [...parts.slice(0, index), ...split, ...parts.slice(index + 1)], after: index };
    }
    elapsed = end;
  }
  throw new Error("Choose a point inside the audio to insert silence.");
}

export function joinWithSilence(parts: AudioRegion[], after: number, gap: AudioRegion, smoothEdges: boolean) {
  if (!Number.isInteger(after) || after < 0 || after >= parts.length - 1) {
    throw new Error("Choose the regions around the silence.");
  }
  if (parts.length >= maxParts) throw new Error(`A card can hold up to ${maxParts} regions.`);
  const previous = parts[after];
  const next = parts[after + 1];
  return [
    ...parts.slice(0, after),
    smoothEdges ? { ...previous, fadeOut: true } : previous,
    gap,
    smoothEdges ? { ...next, fadeIn: true } : next,
    ...parts.slice(after + 2),
  ];
}

export function isAudioRegion(value: unknown): value is AudioRegion {
  if (!value || typeof value !== "object") return false;
  const { sourceId, name, start, end, fadeIn, fadeOut } = value as Partial<AudioRegion>;
  return typeof sourceId === "string" && sourceId.length > 0 && typeof name === "string"
    && typeof start === "number" && Number.isFinite(start) && start >= 0
    && typeof end === "number" && Number.isFinite(end) && end > start
    && (fadeIn === undefined || typeof fadeIn === "boolean")
    && (fadeOut === undefined || typeof fadeOut === "boolean");
}

export function encodeWave(channels: readonly Float32Array[], sampleRate: number, preserveFloat = false): Blob {
  const bytesPerSample = preserveFloat ? 4 : 2;
  const block = channels.length * bytesPerSample;
  const frames = channels[0].length;
  const data = new ArrayBuffer(44 + frames * block);
  const header = new DataView(data);
  const ascii = (offset: number, text: string) => new Uint8Array(data, offset, text.length).set(new TextEncoder().encode(text));
  ascii(0, "RIFF"); header.setUint32(4, data.byteLength - 8, true);
  ascii(8, "WAVEfmt "); header.setUint32(16, 16, true);
  header.setUint16(20, preserveFloat ? 3 : 1, true); header.setUint16(22, channels.length, true);
  header.setUint32(24, sampleRate, true); header.setUint32(28, sampleRate * block, true);
  header.setUint16(32, block, true); header.setUint16(34, bytesPerSample * 8, true);
  ascii(36, "data"); header.setUint32(40, data.byteLength - 44, true);
  for (let frame = 0; frame < frames; frame += 1) {
    for (let ch = 0; ch < channels.length; ch += 1) {
      const offset = 44 + frame * block + ch * bytesPerSample;
      const sample = channels[ch][frame];
      if (preserveFloat) header.setFloat32(offset, sample, true);
      else header.setInt16(offset, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true);
    }
  }
  return new Blob([data], { type: "audio/wav" });
}

export async function generateWave(shape: WaveShape, drawing: Float32Array, seconds: number, frequency: number) {
  const rate = 48_000;
  const samples = new Float32Array(Math.round(seconds * rate));
  if (shape === "Sine" || shape === "Triangle" || shape === "Square" || shape === "Sawtooth") {
    const context = new OfflineAudioContext(1, samples.length, rate);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = shape.toLowerCase() as OscillatorType;
    oscillator.frequency.value = frequency;
    gain.gain.value = 0.7;
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    samples.set((await context.startRendering()).getChannelData(0));
  } else if (shape === "Draw") {
    for (let i = 0; i < samples.length; i += 1) {
      const x = i * (drawing.length - 1) / (samples.length - 1);
      const left = Math.floor(x);
      samples[i] = drawing[left] + ((drawing[left + 1] ?? drawing[left]) - drawing[left]) * (x - left);
    }
  } else {
    let brown = 0;
    const pink = new Float32Array(7);
    const poles = [0.99886, 0.99332, 0.969, 0.8665, 0.55, -0.7616];
    const weights = [0.0555179, 0.0750759, 0.153852, 0.3104856, 0.5329522, -0.016898];
    for (let i = 0; i < samples.length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (shape === "White noise") samples[i] = white * 0.55;
      else if (shape === "Brown noise") {
        brown = (brown + 0.02 * white) / 1.02;
        samples[i] = brown * 3.5;
      } else {
        for (let band = 0; band < poles.length; band += 1) pink[band] = poles[band] * pink[band] + white * weights[band];
        samples[i] = (pink.reduce((sum, value) => sum + value, 0) + white * 0.5362) * 0.16;
        pink[6] = white * 0.115926;
      }
    }
  }
  const fade = Math.min(96, Math.floor(samples.length / 2));
  for (let i = 0; i < fade; i += 1) {
    samples[i] *= i / fade;
    samples[samples.length - 1 - i] *= i / fade;
  }
  return encodeWave([samples], rate);
}

export async function renderParts(parts: AudioRegion[], lookup: (id: string) => AudioBuffer | undefined) {
  const rate = renderRate;
  const sources = parts.map((part) => {
    const audio = lookup(part.sourceId);
    if (!audio || part.start >= audio.duration) throw new Error("A region's source audio could not be loaded.");
    const frames = Math.max(1, Math.round((Math.min(audio.duration, part.end) - part.start) * rate));
    return { part, audio, frames };
  });
  const frames = sources.reduce((total, entry) => total + entry.frames, 0);
  if (frames > 600 * rate) throw new Error("The edited sample can hold up to ten minutes of audio.");
  const channels = sources.some(({ audio }) => audio.numberOfChannels > 1) ? 2 : 1;
  const context = new OfflineAudioContext(channels, frames, rate);
  let cursor = 0;
  for (const { part, audio, frames } of sources) {
    const source = context.createBufferSource();
    source.buffer = audio;
    const start = cursor / rate;
    const duration = frames / rate;
    const fade = Math.min(0.003, Math.floor(frames / 2) / rate);
    if ((part.fadeIn || part.fadeOut) && fade > 0) {
      const gain = context.createGain();
      gain.gain.setValueAtTime(part.fadeIn ? 0 : 1, start);
      if (part.fadeIn) gain.gain.linearRampToValueAtTime(1, start + fade);
      if (part.fadeOut) {
        gain.gain.setValueAtTime(1, start + duration - fade);
        gain.gain.linearRampToValueAtTime(0, start + duration);
      }
      source.connect(gain).connect(context.destination);
    } else {
      source.connect(context.destination);
    }
    source.start(start, part.start, duration);
    cursor += frames;
  }
  const audio = await context.startRendering();
  return encodeWave(Array.from({ length: channels }, (_, ch) => audio.getChannelData(ch)), rate);
}
