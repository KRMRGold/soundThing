import * as Tone from "tone";
import type { AudioRoute, FilterSettings, StoredFilter } from "./routing";

class FilterChannel {
  readonly input: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private settings: FilterSettings;

  constructor(private readonly context: BaseAudioContext, settings: FilterSettings) {
    this.input = context.createGain();
    this.filter = context.createBiquadFilter();
    this.dry = context.createGain();
    this.wet = context.createGain();
    this.settings = settings;
    this.filter.type = settings.type;
    this.filter.frequency.value = Math.min(settings.cutoff, context.sampleRate / 2);
    this.filter.Q.value = settings.resonance;
    this.dry.gain.value = settings.bypass ? 1 : 0;
    this.wet.gain.value = settings.bypass ? 0 : 1;
    this.input.connect(this.dry);
    this.input.connect(this.filter);
    this.filter.connect(this.wet);
    Tone.connect(this.dry, Tone.getDestination());
    Tone.connect(this.wet, Tone.getDestination());
  }

  update(settings: FilterSettings) {
    const previous = this.settings;
    if (previous === settings) return;
    this.settings = settings;
    const time = this.context.currentTime;
    if (settings.type !== previous.type) this.filter.type = settings.type;
    if (settings.cutoff !== previous.cutoff) {
      this.filter.frequency.setTargetAtTime(Math.min(settings.cutoff, this.context.sampleRate / 2), time, 0.008);
    }
    if (settings.resonance !== previous.resonance) {
      this.filter.Q.setTargetAtTime(settings.resonance, time, 0.008);
    }
    if (settings.bypass !== previous.bypass) {
      this.dry.gain.setTargetAtTime(settings.bypass ? 1 : 0, time, 0.005);
      this.wet.gain.setTargetAtTime(settings.bypass ? 0 : 1, time, 0.005);
    }
  }

  dispose() {
    this.input.disconnect();
    this.filter.disconnect();
    this.wet.disconnect();
    this.dry.disconnect();
  }
}

class CardMixer {
  private readonly channels = new Map<string, { input: GainNode; send: GainNode; target?: FilterChannel }>();
  private readonly filters = new Map<string, FilterChannel>();
  private readonly captures = new Map<GainNode, (id: string) => boolean>();
  private routes = new Map<string, string>();

  constructor(private readonly context: BaseAudioContext) {}

  private setTarget(channel: { send: GainNode; target?: FilterChannel }, target?: FilterChannel) {
    channel.send.disconnect();
    if (target) channel.send.connect(target.input);
    else Tone.connect(channel.send, Tone.getDestination());
    channel.target = target;
  }

  input(id: string) {
    const existing = this.channels.get(id);
    if (existing) return existing.input;
    const channel = { input: this.context.createGain(), send: this.context.createGain() };
    channel.input.connect(channel.send);
    for (const [capture, includes] of this.captures) {
      if (includes(id)) channel.input.connect(capture);
    }
    this.channels.set(id, channel);
    const destination = this.routes.get(id);
    this.setTarget(channel, destination ? this.filters.get(destination) : undefined);
    return channel.input;
  }

  captureCards(excludedId: string, sourceId?: string) {
    const input = this.context.createGain();
    const includes = (id: string) => id !== excludedId && (sourceId === undefined || id === sourceId);
    this.captures.set(input, includes);
    for (const [id, channel] of this.channels) {
      if (includes(id)) channel.input.connect(input);
    }
    return {
      input,
      dispose: () => {
        if (!this.captures.delete(input)) return;
        for (const [id, channel] of this.channels) {
          if (includes(id)) channel.input.disconnect(input);
        }
        input.disconnect();
      },
    };
  }

  update(soundIds: Set<string>, filters: readonly StoredFilter[], routes: readonly AudioRoute[]) {
    this.routes = new Map(routes.map(({ soundId, filterId }) => [soundId, filterId]));
    const activeFilters = new Set(filters.map(({ id }) => id));
    for (const { id, settings } of filters) {
      const filter = this.filters.get(id);
      if (filter) filter.update(settings);
      else this.filters.set(id, new FilterChannel(this.context, settings));
    }
    for (const [id, channel] of this.channels) {
      if (!soundIds.has(id)) {
        channel.input.disconnect();
        channel.send.disconnect();
        this.channels.delete(id);
      } else {
        const targetId = this.routes.get(id);
        const target = targetId && activeFilters.has(targetId) ? this.filters.get(targetId) : undefined;
        if (target !== channel.target) this.setTarget(channel, target);
      }
    }
    for (const [id, filter] of this.filters) {
      if (!activeFilters.has(id)) {
        filter.dispose();
        this.filters.delete(id);
      }
    }
  }
}

const mixers = new WeakMap<BaseAudioContext, CardMixer>();

export function configureCardMixer(soundIds: Set<string>, filters: readonly StoredFilter[], routes: readonly AudioRoute[]) {
  const context = Tone.getContext().rawContext as BaseAudioContext;
  let mixer = mixers.get(context);
  if (!mixer) {
    mixer = new CardMixer(context);
    mixers.set(context, mixer);
  }
  mixer.update(soundIds, filters, routes);
}

export function getCardInput(id: string | undefined) {
  const context = Tone.getContext().rawContext as BaseAudioContext;
  return (id && mixers.get(context)?.input(id)) || Tone.getDestination();
}

export function captureCards(excludedId: string, sourceId?: string) {
  const context = Tone.getContext().rawContext as BaseAudioContext;
  const mixer = mixers.get(context);
  if (!mixer) throw new Error("The card mixer is unavailable.");
  return mixer.captureCards(excludedId, sourceId);
}

export function resetCardMixer() {
  const context = Tone.getContext().rawContext as BaseAudioContext;
  mixers.get(context)?.update(new Set(), [], []);
}
