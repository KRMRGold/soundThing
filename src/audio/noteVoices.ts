import { prepareLoopBuffer } from "./loopBuffer";

export type NoteVoiceOptions = {
  rootNote?: number;
  sampleStart?: number;
  sampleEnd?: number;
  loop?: boolean;
  polyphony?: number;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  volumeDb?: number;
};

type Voice = {
  source: AudioBufferSourceNode;
  envelope: GainNode;
  startedAt: number;
  velocity: number;
  releaseAt: number;
  stolenAt: number;
};

function isMidiNote(note: number) {
  return Number.isInteger(note) && note >= 0 && note <= 127;
}

export class NoteVoiceBank {
  readonly output: GainNode;
  private readonly playable: AudioBuffer;
  private readonly start: number;
  private readonly end: number;
  private readonly rootNote: number;
  private readonly loop: boolean;
  private readonly polyphony: number;
  private readonly attack: number;
  private readonly decay: number;
  private readonly sustain: number;
  private readonly release: number;
  private readonly allocated = new Set<Voice>();
  private readonly connected = new Set<Voice>();
  private disposed = false;

  constructor(
    private readonly context: BaseAudioContext,
    audio: AudioBuffer,
    options: NoteVoiceOptions,
    private readonly onDispose?: () => void,
  ) {
    const { rootNote = 60, sampleStart = 0, sampleEnd = audio.duration, loop = false,
      polyphony = 8, attack = 0.005, decay = 0, sustain = 1, release = 0.05, volumeDb = 0 } = options;
    if (!isMidiNote(rootNote) || !Number.isSafeInteger(polyphony) || polyphony < 1) {
      throw new RangeError("Use a MIDI root note between 0 and 127 and a positive voice limit.");
    }
    if (![sampleStart, sampleEnd, attack, decay, sustain, release, volumeDb].every(Number.isFinite)
      || sampleStart < 0 || sampleEnd > audio.duration || sampleStart >= sampleEnd
      || attack < 0 || decay < 0 || release < 0 || sustain < 0 || sustain > 1) {
      throw new RangeError("Use a valid sample region, level, and envelope.");
    }

    // Reuse the existing seam repair once per bank, never once per note.
    const repaired = loop ? prepareLoopBuffer(audio, sampleStart, sampleEnd) : undefined;
    const offset = repaired?.sourceOffset ?? 0;
    this.playable = repaired?.audio ?? audio;
    this.start = sampleStart - offset;
    this.end = sampleEnd - offset;
    this.rootNote = rootNote;
    this.loop = loop;
    this.polyphony = polyphony;
    this.attack = attack;
    this.decay = decay;
    this.sustain = sustain;
    this.release = release;
    this.output = context.createGain();
    this.output.gain.value = 10 ** (volumeDb / 20);
  }

  get activeVoiceCount() {
    return this.connected.size;
  }

  private audioTime(when: number) {
    if (!Number.isFinite(when)) throw new RangeError("Use a finite audio context time.");
    return Math.max(this.context.currentTime, when);
  }

  // Calls reserve voices in submission order. Use audio-clock order for scheduled note-ons.
  noteOn(note: number, velocity = 1, when = this.context.currentTime) {
    if (this.disposed) throw new Error("This note voice bank has been disposed.");
    if (!isMidiNote(note) || !Number.isFinite(velocity) || velocity <= 0 || velocity > 1) {
      throw new RangeError("Use a MIDI note between 0 and 127 and a velocity above 0 and up to 1.");
    }
    const startedAt = this.audioTime(when);
    const source = this.context.createBufferSource();
    const envelope = this.context.createGain();
    source.buffer = this.playable;
    source.playbackRate.value = 2 ** ((note - this.rootNote) / 12);
    source.loop = this.loop;
    source.loopStart = this.start;
    source.loopEnd = this.end;
    const gain = envelope.gain;
    const attackEnd = startedAt + this.attack;
    gain.setValueAtTime(this.attack > 0 ? 0 : velocity, startedAt);
    if (this.attack > 0) gain.linearRampToValueAtTime(velocity, attackEnd);
    if (this.decay > 0) gain.linearRampToValueAtTime(velocity * this.sustain, attackEnd + this.decay);
    else if (this.sustain !== 1) gain.setValueAtTime(velocity * this.sustain, attackEnd);
    source.connect(envelope);
    envelope.connect(this.output);

    const voice = { source, envelope, startedAt, velocity, releaseAt: Infinity, stolenAt: Infinity };
    source.onended = () => this.disconnect(voice);
    try {
      source.start(startedAt, this.start, this.loop ? undefined : this.end - this.start);
    } catch (error) {
      this.disconnect(voice);
      throw error;
    }
    if (this.allocated.size === this.polyphony) {
      const oldest = this.allocated.values().next().value!;
      this.allocated.delete(oldest);
      // Leave any earlier release stop in place. Otherwise hand the slot over at the new note's start.
      oldest.stolenAt = startedAt;
      oldest.source.stop(Math.min(oldest.stolenAt, this.releaseEnd(oldest)));
    }
    this.allocated.add(voice);
    this.connected.add(voice);
    return { startedAt, release: (at = this.context.currentTime) => this.releaseVoice(voice, this.audioTime(at)) };
  }

  private releaseEnd(voice: Voice) {
    return voice.releaseAt <= voice.startedAt ? voice.releaseAt : voice.releaseAt + this.release;
  }

  private releaseVoice(voice: Voice, when: number) {
    if (!this.connected.has(voice) || when >= Math.min(voice.releaseAt, voice.stolenAt)) return;
    voice.releaseAt = when;
    if (when > voice.startedAt) {
      const gain = voice.envelope.gain;
      gain.cancelScheduledValues(when);
      const elapsed = when - voice.startedAt;
      if (elapsed < this.attack) {
        gain.linearRampToValueAtTime(voice.velocity * elapsed / this.attack, when);
      } else if (this.decay > 0 && elapsed <= this.attack + this.decay) {
        const progress = (elapsed - this.attack) / this.decay;
        gain.linearRampToValueAtTime(voice.velocity * (1 - progress * (1 - this.sustain)), when);
      } else {
        if (elapsed === this.attack && this.attack > 0) gain.linearRampToValueAtTime(voice.velocity, when);
        gain.setValueAtTime(voice.velocity * this.sustain, when);
      }
      if (this.release > 0) gain.linearRampToValueAtTime(0, this.releaseEnd(voice));
    }
    voice.source.stop(Math.min(voice.stolenAt, this.releaseEnd(voice)));
  }

  releaseAll(when = this.context.currentTime) {
    const at = this.audioTime(when);
    for (const voice of this.connected) this.releaseVoice(voice, at);
  }

  private disconnect(voice: Voice) {
    voice.source.onended = null;
    voice.source.disconnect();
    voice.envelope.disconnect();
    this.allocated.delete(voice);
    this.connected.delete(voice);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const voice of this.connected) {
      voice.source.stop();
      this.disconnect(voice);
    }
    this.output.disconnect();
    this.onDispose?.();
  }
}
