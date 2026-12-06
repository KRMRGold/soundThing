export type PlaybackSettings = {
  playbackRate: number;
  volumeDb: number;
  loop: boolean;
  sampleStart: number;
  sampleEnd: number;
  loopStart: number;
  loopEnd: number;
};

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
