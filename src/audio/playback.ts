export type SampleFades = { fadeIn?: number; fadeOut?: number };

export const minPlaybackRate = 0.05;
export const maxPlaybackRate = 4;

export type PlaybackSettings = SampleFades & {
  playbackRate: number;
  volumeDb: number;
  loop: boolean;
  sampleStart: number;
  sampleEnd: number;
  loopStart: number;
  loopEnd: number;
};

export function normalizeSampleFades({ fadeIn, fadeOut }: SampleFades): SampleFades {
  return {
    ...(typeof fadeIn === "number" && Number.isFinite(fadeIn) && fadeIn > 0 && { fadeIn }),
    ...(typeof fadeOut === "number" && Number.isFinite(fadeOut) && fadeOut > 0 && { fadeOut }),
  };
}

export function validSampleFades({ fadeIn, fadeOut }: { fadeIn?: unknown; fadeOut?: unknown }) {
  return [fadeIn, fadeOut].every((fade) => fade === undefined || (typeof fade === "number" && Number.isFinite(fade) && fade >= 0));
}

export function fitSampleFades({ fadeIn = 0, fadeOut = 0 }: SampleFades, length: number) {
  const longest = Math.max(fadeIn, fadeOut);
  if (fadeIn + fadeOut <= length) return { fadeIn, fadeOut };
  const fractionIn = (fadeIn / longest) / (fadeIn / longest + fadeOut / longest);
  return { fadeIn: length * fractionIn, fadeOut: length * (1 - fractionIn) };
}

type SampleRegion = Pick<PlaybackSettings, "loop" | "sampleStart" | "sampleEnd">;

export function planPlayback(region: SampleRegion, requestedOffset = region.sampleStart) {
  const offset = requestedOffset >= region.sampleStart && requestedOffset < region.sampleEnd
    ? requestedOffset
    : region.sampleStart;

  return {
    offset,
    // Tone.Player scales the requested duration by its playback rate.
    sourceDuration: region.loop ? undefined : region.sampleEnd - offset,
  };
}

export function playheadAt(
  settings: SampleRegion & Pick<PlaybackSettings, "playbackRate">,
  offset: number,
  elapsedSeconds: number,
) {
  const position = offset + Math.max(0, elapsedSeconds * settings.playbackRate);
  if (settings.loop && position >= settings.sampleEnd) {
    const length = settings.sampleEnd - settings.sampleStart;
    return settings.sampleStart + ((position - settings.sampleEnd) % length);
  }
  return Math.min(position, settings.sampleEnd);
}
