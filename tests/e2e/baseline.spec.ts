import { expect, test, type FileChooser, type Page } from "@playwright/test";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { makeToneWav } from "../fixtures/audio";

const goldenProject = fileURLToPath(new URL("../fixtures/baseline-0.3.0.soundthing", import.meta.url));

async function chooseFile(page: Page, button: string | RegExp, file: Parameters<FileChooser["setFiles"]>[0]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button }).click();
  await (await chooser).setFiles(file);
}

async function expectTone(page: Page, frequency: number, timeout = 5000) {
  await expect.poll(async () => {
    const reading = await page.evaluate(() => {
      const hooks = window.__soundthingTest!;
      return { frequency: hooks.dominantFrequency(), rms: hooks.rms() };
    });
    return reading.rms > 0.01 && Math.abs(reading.frequency - frequency) < 12;
  }, { timeout, intervals: [50, 75, 100], message: `Expected ${frequency} Hz on the master output` }).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => Boolean(window.__soundthingTest))).toBe(true);
});

test("the master analyser detects each generated tone and the source stops", async ({ page }) => {
  const frequencies = [440, 880, 1320];
  const wav = makeToneWav({ segments: frequencies.map((freq) => ({ freq, seconds: 1.4 })) });
  await chooseFile(page, /import audio/i, { name: "three-tones.wav", mimeType: "audio/wav", buffer: Buffer.from(wav) });
  const card = page.locator(".sound-thing");

  await card.getByRole("button", { name: "Play", exact: true }).click();
  for (const frequency of frequencies) await expectTone(page, frequency, 2500);
  await expect(card.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.rms())).toBeLessThan(0.001);
});

test("renders a signal offline through the test hook", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const rendered = await window.__soundthingTest!.renderOffline((context) => {
      const oscillator = context.createOscillator();
      oscillator.frequency.value = 440;
      oscillator.connect(context.rawContext.destination);
      oscillator.start(0.02);
      oscillator.stop(0.08);
    }, 0.1, 1, 24_000);
    const samples = rendered.getChannelData(0);
    const result = {
      length: samples.length,
      silentBeforeStart: samples.subarray(0, 480).every((sample) => sample === 0),
      hasSignal: samples.subarray(480, 1920).some((sample) => Math.abs(sample) > 0.5),
      silentAfterStop: samples.subarray(1920).every((sample) => sample === 0),
    };
    rendered.dispose();
    return result;
  });
  expect(result).toEqual({ length: 2400, silentBeforeStart: true, hasSignal: true, silentAfterStop: true });
});

test("opens a project saved by 0.3.0 with legacy settings and a full sample region", async ({ page }) => {
  await chooseFile(page, "Open project", goldenProject);
  await expect(page.getByText(/2 sound thing\(s\) and 1 audio source\(s\)/)).toBeVisible();
  const original = page.locator(".sound-thing").first();
  const duplicate = page.locator(".sound-thing").last();
  await expect(original.getByRole("slider", { name: "Start" })).toHaveValue("0");
  await expect(original.getByRole("slider", { name: "End" })).toHaveValue("2");
  await expect(original.getByRole("slider", { name: "Rate" })).toHaveValue("1.25");
  await expect(original.getByRole("slider", { name: "Level" })).toHaveValue("-9");
  await expect(original.getByRole("combobox", { name: "Mode" })).toHaveValue("loop");
  await expect(duplicate.getByRole("slider", { name: "Rate" })).toHaveValue("1");
  await expect(duplicate.getByRole("combobox", { name: "Mode" })).toHaveValue("one-shot");
  await duplicate.getByRole("button", { name: "Play", exact: true }).press("Enter");
  await expectTone(page, 440);
});

test("keeps imported sources playable after the original moves and reopens a portable workspace", async ({ page, browser }, testInfo) => {
  await mkdir(testInfo.outputDir, { recursive: true });
  const originalPath = testInfo.outputPath("managed.wav");
  const wav = makeToneWav({ segments: [{ freq: 440, seconds: 2 }] });
  await writeFile(originalPath, wav);
  await chooseFile(page, /import audio/i, originalPath);
  await expect(page.getByText("managed.wav", { exact: true })).toBeVisible();
  await rename(originalPath, testInfo.outputPath("moved.wav"));

  const cards = page.locator(".sound-thing");
  const first = cards.nth(0);
  const second = cards.nth(1);
  const third = cards.nth(2);
  await first.getByTitle("Create another sound thing").click();
  const different = makeToneWav({ segments: [{ freq: 660, seconds: 2 }] });
  const transfer = await page.evaluateHandle((encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "dropped.wav", { type: "audio/wav" }));
    return data;
  }, Buffer.from(different).toString("base64"));
  await page.locator(".canvas-wrap").dispatchEvent("drop", { dataTransfer: transfer, clientX: 200, clientY: 220 });
  await transfer.dispose();
  await expect(cards).toHaveCount(3);
  await expect(third.getByText("dropped.wav", { exact: true })).toBeVisible();

  for (const card of [first, second, third]) await card.getByRole("combobox", { name: "Mode" }).selectOption("loop");
  await second.getByRole("slider", { name: "Rate" }).press("End");
  await second.getByRole("slider", { name: "Level" }).press("Home");
  await expect(first.getByRole("slider", { name: "Rate" })).toHaveValue("1");
  await expect(first.getByRole("slider", { name: "Level" })).toHaveValue("-6");

  await first.getByRole("button", { name: "Play", exact: true }).press("Enter");
  await expectTone(page, 440);
  await first.getByRole("button", { name: "Pause" }).press("Enter");
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().paused.length)).toBe(1);
  await first.getByRole("button", { name: "Resume" }).press("Enter");
  await expectTone(page, 440);
  for (const card of [second, third]) await card.getByRole("button", { name: "Play", exact: true }).press("Enter");
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().playing.length)).toBe(3);
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().sources.length)).toBe(2);
  for (const card of [first, second, third]) await card.getByRole("button", { name: "Stop" }).press("Enter");
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.rms())).toBeLessThan(0.001);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project" }).click();
  const project = testInfo.outputPath("portable.soundthing");
  await (await downloadPromise).saveAs(project);
  const positions = await page.locator(".react-flow__node").evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLElement).style.transform));
  await page.reload();
  await expect(page.getByText(/Restored 3 sound thing/)).toBeVisible();
  await expect(second.getByRole("slider", { name: "Rate" })).toHaveValue("2");
  await expect(second.getByRole("slider", { name: "Level" })).toHaveValue("-30");
  await expect.poll(() => page.locator(".react-flow__node").evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLElement).style.transform))).toEqual(positions);

  const separateContext = await browser.newContext();
  try {
    const otherPage = await separateContext.newPage();
    await otherPage.goto(page.url());
    await expect(otherPage.locator(".sound-thing")).toHaveCount(0);
    await chooseFile(otherPage, "Open project", project);
    await expect(otherPage.getByText(/3 sound thing\(s\) and 2 audio source\(s\)/)).toBeVisible();
    const restored = otherPage.locator(".sound-thing");
    await expect(restored.nth(1).getByRole("slider", { name: "Rate" })).toHaveValue("2");
    await restored.last().getByRole("button", { name: "Play", exact: true }).press("Enter");
    await expectTone(otherPage, 660);
  } finally {
    await separateContext.close();
  }
});
