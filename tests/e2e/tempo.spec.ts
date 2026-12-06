import { expect, test, type Locator } from "@playwright/test";
import { makeToneWav } from "../fixtures/audio";

async function fillBpm(control: Locator, bpm: string) {
  await control.fill(bpm);
  await control.press("Enter");
}

test("loop controls follow master BPM and preserve the original tempo on reload and portable reopen", async ({ page }, testInfo) => {
  await page.goto("/");
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /import audio/i }).click();
  await (await picker).setFiles({ name: "tone-loop.wav", mimeType: "audio/wav", buffer: Buffer.from(makeToneWav({ segments: [{ freq: 440, seconds: 2 }] })) });
  const card = page.locator(".sound-thing");
  await card.getByRole("combobox", { name: "Mode" }).selectOption("loop");
  await card.locator(".sample-tempo summary").click();
  await fillBpm(card.getByRole("spinbutton", { name: "Original BPM" }), "120");
  await card.getByRole("combobox", { name: "Tempo sync" }).selectOption("repitch");
  await card.getByRole("combobox", { name: "Quantized start" }).selectOption("beat");
  const master = page.getByRole("spinbutton", { name: "Master BPM" });
  await fillBpm(master, "90");
  await expect(card.getByText("Original 120 BPM", { exact: true })).toBeVisible();
  await expect(card.getByText("Effective 90 BPM", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().synced[0]?.rate)).toBe(0.75);
  async function checkTone(pitch: number) {
    await expect.poll(() => page.evaluate((pitch) => {
      const hook = window.__soundthingTest!;
      return hook.rms() > 0.02 && Math.abs(hook.dominantFrequency() - pitch) < 10;
    }, pitch)).toBe(true);
  }
  await checkTone(330);
  const startTime = await page.evaluate(() => window.__soundthingTest!.inspectEngine().synced[0].startedAt);
  await fillBpm(master, "150");
  await checkTone(550);
  await expect(card.getByText("Original 120 BPM", { exact: true })).toBeVisible();
  await expect(card.getByText("Effective 150 BPM", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__soundthingTest!.inspectEngine().synced[0].startedAt)).toBe(startTime);
  await card.getByRole("button", { name: "Stop", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().synced.length)).toBe(0);

  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const path = testInfo.outputPath("tempo.soundthing");
  await (await saved).saveAs(path);
  await page.reload();
  await expect(master).toHaveValue("150");
  await expect(card.getByText("Original 120 BPM", { exact: true })).toBeVisible();
  const fresh = await page.context().newPage();
  await fresh.goto(page.url());
  const archive = fresh.waitForEvent("filechooser");
  await fresh.getByRole("button", { name: "Open project", exact: true }).click();
  await (await archive).setFiles(path);
  await expect(fresh.getByText(/Opened tempo\.soundthing/)).toBeVisible();
  await expect(fresh.getByRole("spinbutton", { name: "Master BPM" })).toHaveValue("150");
  const imported = fresh.locator(".sound-thing");
  await imported.locator(".sample-tempo summary").click();
  await expect(imported.getByRole("combobox", { name: "Quantized start" })).toHaveValue("beat");
});

test("two 120 BPM loops launched on different beats stay aligned at 90 BPM over eight bars", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { TempoClock } = await import("/src/audio/tempo.ts");
    const { SyncedLoop } = await import("/src/audio/syncedLoop.ts");
    const sampleRate = 24_000;
    const context = new OfflineAudioContext(2, 24 * sampleRate, sampleRate);
    const audio = context.createBuffer(1, 2 * sampleRate, sampleRate);
    const signal = audio.getChannelData(0);
    for (let beat = 0; beat < 4; beat += 1) {
      const gain = beat === 0 ? 0.85 : 0.4;
      for (let frame = 0; frame < 240; frame += 1) {
        signal[beat * sampleRate / 2 + frame] = gain * Math.sin(Math.PI * frame / 240);
      }
    }
    const output = context.createChannelMerger(2);
    output.connect(context.destination);
    const clock = new TempoClock(90);
    const region = { sampleStart: 0, sampleEnd: 2, volumeDb: 0 };
    const first = new SyncedLoop(context, audio, { ...region }, { originalBpm: 120, sync: "repitch", quantize: "bar" }, clock, 0.125);
    const second = new SyncedLoop(context, audio, { ...region }, { originalBpm: 120, sync: "repitch", quantize: "beat" }, clock, 0.52);
    first.output.connect(output, 0, 0);
    second.output.connect(output, 0, 1);
    const rendered = await context.startRendering();
    const left = rendered.getChannelData(0);
    const right = rendered.getChannelData(1);
    const beats = [];
    for (let beat = 1; beat <= 32; beat += 1) {
      const time = first.startedAt + beat * 60 / 90;
      const from = Math.round((time - 0.015) * sampleRate);
      const to = Math.round((time + 0.025) * sampleRate);
      const find = (samples: Float32Array) => samples.subarray(from, to).findIndex((value) => value > 0.08);
      beats.push({ left: find(left), right: find(right) });
    }
    const aroundEntry = right.subarray(Math.round(second.startedAt * sampleRate), Math.round((second.startedAt + 0.025) * sampleRate));
    return { rate: first.playbackRate, startBeat: second.startBeat, entryPeak: Math.max(...aroundEntry), beats };
  });
  expect(result.rate).toBe(0.75);
  expect(result.startBeat).toBe(1);
  expect(result.entryPeak).toBeCloseTo(0.4, 2);
  for (const hit of result.beats) {
    expect(hit.left).toBeGreaterThan(0);
    expect(hit.right).toBeGreaterThan(0);
    expect(Math.abs(hit.left - hit.right)).toBeLessThan(24 * 3);
    expect(Math.abs(hit.left - 360)).toBeLessThan(24 * 3);
  }
});

test("a live tempo change keeps a sustained loop playing through the transition", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { TempoClock } = await import("/src/audio/tempo.ts");
    const { SyncedLoop } = await import("/src/audio/syncedLoop.ts");
    const sampleRate = 24_000;
    const context = new OfflineAudioContext(1, sampleRate * 2, sampleRate);
    const audio = context.createBuffer(1, sampleRate * 2, sampleRate);
    const samples = audio.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = 0.5 * Math.sin(2 * Math.PI * 440 * i / sampleRate);
    const clock = new TempoClock(90);
    const loop = new SyncedLoop(context, audio, { sampleStart: 0, sampleEnd: 2, volumeDb: 0 },
      { originalBpm: 120, sync: "repitch", quantize: "none" }, clock, 0.1);
    loop.output.connect(context.destination);
    const transition = context.suspend(0.8);
    const done = context.startRendering();
    await transition;
    const when = context.currentTime;
    const position = loop.getPosition();
    clock.change(150, when);
    loop.updateRate(when);
    const positionChange = loop.getPosition() - position;
    await context.resume();
    const output = (await done).getChannelData(0);
    let longest = 0;
    let quiet = 0;
    for (const sample of output.subarray(Math.floor((when - 0.03) * sampleRate), Math.ceil((when + 0.03) * sampleRate))) {
      quiet = Math.abs(sample) < 0.01 ? quiet + 1 : 0;
      longest = Math.max(longest, quiet);
    }
    return { positionChange, quietMs: longest / sampleRate * 1000 };
  });
  expect(result.positionChange).toBeCloseTo(0, 6);
  expect(result.quietMs).toBeLessThan(5);
});
