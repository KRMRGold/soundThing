export type LoopBuffer = { audio: AudioBuffer; sourceOffset: number };

export function prepareLoopBuffer(source: AudioBuffer, start: number, end: number): LoopBuffer | undefined {
  const firstFrame = Math.floor(start * source.sampleRate);
  const endFrame = Math.min(source.length, Math.ceil(end * source.sampleRate));
  const lastFrame = endFrame - 1;
  const frameCount = endFrame - firstFrame;
  const fadeFrames = Math.min(Math.round(source.sampleRate * 0.003), Math.floor(frameCount / 8));
  if (fadeFrames < 2) return undefined;

  const channels = Array.from({ length: source.numberOfChannels }, (_, index) => source.getChannelData(index));
  const hasSharpWrap = channels.some((samples) => {
    const jump = Math.abs(samples[lastFrame] - samples[firstFrame]);
    const adjacentStep = Math.max(
      Math.abs(samples[firstFrame + 1] - samples[firstFrame]),
      Math.abs(samples[lastFrame] - samples[lastFrame - 1]),
    );
    return jump > Math.max(0.001, adjacentStep * 1.5);
  });
  if (!hasSharpWrap) return undefined;

  // Shape only a private copy of the loop. Other cards may use different regions of the same source.
  const audio = new AudioBuffer({ length: frameCount, numberOfChannels: channels.length, sampleRate: source.sampleRate });
  channels.forEach((samples, channel) => {
    const loop = audio.getChannelData(channel);
    loop.set(samples.subarray(firstFrame, endFrame));
    for (let frame = 0; frame < fadeFrames; frame += 1) {
      const gain = (1 - Math.cos(Math.PI * frame / (fadeFrames - 1))) / 2;
      loop[frame] *= gain;
      loop[frameCount - 1 - frame] *= gain;
    }
  });

  return { audio, sourceOffset: firstFrame / source.sampleRate };
}
