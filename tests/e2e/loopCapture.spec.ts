import { expect, test, type Locator, type Page } from "@playwright/test";
import { makeToneWav } from "../fixtures/audio";
import { expectRecordingSignal } from "../fixtures/recordingPreview";

async function setUp(page: Page) {
  await page.goto("/");
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /import audio/i }).click();
  const tone = makeToneWav({ segments: [{ freq: 440, seconds: 2 }] });
  await (await picker).setFiles({ name: "backing.wav", mimeType: "audio/wav", buffer: Buffer.from(tone) });
  const backing = page.getByRole("article", { name: "backing.wav", exact: true });
  await backing.getByRole("combobox", { name: "Mode" }).selectOption("loop");
  await backing.getByRole("button", { name: "Play", exact: true }).click();
  await expect(backing.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New card", exact: true }).click();
  await page.getByRole("button", { name: "Fit View" }).click();
  const blank = page.getByRole("article", { name: "Blank sound", exact: true });
  await blank.getByText("Record loop", { exact: true }).click();
  return { backing, blank };
}

const captured = (page: Page) => page.getByRole("article", { name: "Recorded loop.wav", exact: true });
async function hearTone(page: Page, pitch: number) {
  await expect.poll(() => page.evaluate((target) => {
    const hook = window.__soundthingTest!;
    return hook.rms() > 0.01 && Math.abs(hook.dominantFrequency() - target) < 12;
  }, pitch)).toBe(true);
}

async function loopDuration(page: Page, card: Locator) {
  const id = await card.locator("..").getAttribute("data-id");
  return page.evaluate(async (cardId) => {
    const engine = await import("/src/audio/engine.ts");
    const sources = window.__soundthingTest!.inspectEngine();
    const part = sources.playing.find((voice) => voice.id === cardId);
    const sync = sources.synced.find((voice) => voice.id === cardId);
    const audio = engine.getDecodedAudio(sources.sources.at(-1)!)!;
    return { duration: audio.duration, frames: audio.length, rate: audio.sampleRate, loop: part?.settings.loop, sync: sync?.rate };
  }, id);
}

test("manual capture records a playing mix into the same card and starts it looping", async ({ page }) => {
  const { backing, blank } = await setUp(page);
  await blank.getByRole("button", { name: "Start loop recording", exact: true }).click();
  await expect(blank.getByText("Recording loop…", { exact: true })).toBeVisible();
  await expect(backing.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(blank).toHaveAttribute("data-capture-phase", "recording");
  await expectRecordingSignal(blank, 0.4);
  await blank.getByRole("button", { name: "Stop and loop", exact: true }).click();

  const loop = captured(page);
  await expect(loop.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(loop.getByRole("group", { name: "Recording preview", exact: true })).toHaveCount(0);
  await expect(page.locator(".sound-thing")).toHaveCount(2);
  await expect(loop.getByRole("combobox", { name: "Mode" })).toHaveValue("loop");
  const take = await loopDuration(page, loop);
  expect(take.loop).toBe(true);
  expect(take.duration).toBeGreaterThan(0.35);
  expect(take.duration).toBeLessThan(3);
  await backing.getByRole("button", { name: "Stop", exact: true }).press("Enter");
  await hearTone(page, 440);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(blank).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().playing.length)).toBe(0);
});

test("fixed capture keeps its full bar count, starts in sync, and survives project reopen", async ({ page }, testInfo) => {
  test.setTimeout(50_000);
  const { backing, blank } = await setUp(page);
  const bpm = page.getByRole("spinbutton", { name: "Master BPM" });
  await bpm.fill("240");
  await bpm.press("Enter");
  await blank.getByRole("combobox", { name: "Loop length" }).selectOption("2");
  await blank.getByRole("button", { name: "Arm loop", exact: true }).click();
  await expect(bpm).toBeDisabled();
  await expect(backing.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

  const loop = captured(page);
  await expect(loop.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  const take = await loopDuration(page, loop);
  expect(take.sync).toBeCloseTo(1);
  expect(take.frames).toBe(take.rate * 2);
  await expect(bpm).toBeEnabled();
  await backing.getByRole("button", { name: "Stop", exact: true }).press("Enter");
  await hearTone(page, 440);

  const save = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const path = testInfo.outputPath("captured-loop.soundthing");
  await (await save).saveAs(path);
  const context = await page.context().browser()!.newContext();
  try {
    const fresh = await context.newPage();
    await fresh.goto(page.url());
    const picker = fresh.waitForEvent("filechooser");
    await fresh.getByRole("button", { name: "Open project", exact: true }).click();
    await (await picker).setFiles(path);
    const imported = captured(fresh);
    await expect(imported.getByRole("combobox", { name: "Mode" })).toHaveValue("loop");
    await expect(imported.getByText("Original 240 BPM", { exact: true })).toBeVisible();
    await imported.getByRole("button", { name: "Play", exact: true }).press("Enter");
    await hearTone(fresh, 440);
  } finally {
    await context.close();
  }
});

test("cancelling a loop take releases capture and keeps other cards playing", async ({ page }) => {
  const { backing, blank } = await setUp(page);
  await blank.getByRole("button", { name: "Start loop recording", exact: true }).click();
  await expect(blank.getByText("Recording loop…", { exact: true })).toBeVisible();
  await blank.getByRole("button", { name: "Cancel take", exact: true }).click();
  await expect(blank.getByText("Record loop", { exact: true })).toBeVisible();
  await expect(blank.getByRole("group", { name: "Recording preview", exact: true })).toHaveCount(0);
  await expect(captured(page)).toHaveCount(0);
  await expect(backing.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
});

test("audio-input capture leaves the input unmonitored and releases the stream", async ({ page }) => {
  await page.addInitScript(() => {
    const context = new AudioContext();
    const feed = context.createMediaStreamDestination();
    const oscillator = context.createOscillator();
    oscillator.frequency.value = 660;
    const level = context.createGain();
    level.gain.value = 0.25;
    oscillator.connect(level).connect(feed);
    oscillator.start();
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        await context.resume();
        return feed.stream;
      },
    });
    Object.defineProperty(window, "loopInputTrack", { value: feed.stream.getAudioTracks()[0] });
  });
  const { backing, blank } = await setUp(page);
  await blank.getByRole("combobox", { name: "Loop input" }).selectOption("mic");
  await blank.getByRole("button", { name: "Start loop recording", exact: true }).click();
  await expect(blank.getByText("Recording loop…", { exact: true })).toBeVisible();
  await hearTone(page, 440);
  await backing.getByRole("button", { name: "Stop", exact: true }).press("Enter");
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.rms())).toBeLessThan(0.001);
  await expectRecordingSignal(blank);
  await blank.getByRole("button", { name: "Stop and loop", exact: true }).click();
  await expect(captured(page).getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await hearTone(page, 660);
  expect(await page.evaluate(() => (window as unknown as { loopInputTrack: MediaStreamTrack }).loopInputTrack.readyState)).toBe("ended");
});
