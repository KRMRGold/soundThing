import { fitSampleFades, type SampleFades } from "./playback";

export type LoopBuffer = { audio: AudioBuffer; sourceOffset: number };

export function prepareLoopBuffer(source: AudioBuffer, start: number, end: number,
  settings: SampleFades & { loop: boolean } = { loop: true }): LoopBuffer | undefined {
  const firstFrame = Math.floor(start * source.sampleRate);
  const endFrame = Math.min(source.length, Math.ceil(end * source.sampleRate));
  const lastFrame = endFrame - 1;
  const frameCount = endFrame - firstFrame;
  const fades = fitSampleFades(settings, end - start);
  const inFrames = Math.floor(fades.fadeIn * source.sampleRate);
  const outFrames = Math.floor(fades.fadeOut * source.sampleRate);
  const seamFrames = settings.loop ? Math.min(Math.round(source.sampleRate * 0.003), Math.floor(frameCount / 8)) : 0;
  if (inFrames < 2 && outFrames < 2 && seamFrames < 2) return undefined;

  const channels = Array.from({ length: source.numberOfChannels }, (_, index) => source.getChannelData(index));
  const hasSharpWrap = seamFrames >= 2 && channels.some((samples) => {
    const jump = Math.abs(samples[lastFrame] - samples[firstFrame]);
    const adjacentStep = Math.max(
      Math.abs(samples[firstFrame + 1] - samples[firstFrame]),
      Math.abs(samples[lastFrame] - samples[lastFrame - 1]),
    );
    return jump > Math.max(0.001, adjacentStep * 1.5);
  });
  const fadeInFrames = hasSharpWrap ? Math.max(inFrames, seamFrames) : inFrames;
  const fadeOutFrames = hasSharpWrap ? Math.max(outFrames, seamFrames) : outFrames;
  if (fadeInFrames < 2 && fadeOutFrames < 2) return undefined;

  // Shape a private copy so fades can repeat on loop wraps and shared source audio stays intact.
  const audio = new AudioBuffer({ length: frameCount, numberOfChannels: channels.length, sampleRate: source.sampleRate });
  channels.forEach((samples, channel) => {
    const target = audio.getChannelData(channel);
    target.set(samples.subarray(firstFrame, endFrame));
    taper(target, fadeInFrames, 0, 1);
    taper(target, fadeOutFrames, frameCount - 1, -1);
  });

  return { audio, sourceOffset: firstFrame / source.sampleRate };
}

function taper(samples: Float32Array, frames: number, start: number, direction: 1 | -1) {
  if (frames < 2) return;
  for (let frame = 0; frame < frames; frame += 1) {
    const gain = (1 - Math.cos(Math.PI * frame / (frames - 1))) / 2;
    samples[start + frame * direction] *= gain;
  }
}
