import { expect, test, type Page } from "@playwright/test";
import { createProjectFile } from "../../src/storage/projectFile";
import { makeToneWav } from "../fixtures/audio";

const wav = makeToneWav({ segments: [{ freq: 440, seconds: 4 }] });

async function importTone(page: Page) {
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /import audio/i }).click();
  await (await picker).setFiles({ name: "route-tone.wav", mimeType: "audio/wav", buffer: Buffer.from(wav) });
  const card = page.locator("article.sound-thing").filter({ has: page.getByText("route-tone.wav", { exact: true }) });
  await expect(card).toBeVisible();
  return card;
}

async function fit(page: Page) {
  await page.getByRole("button", { name: "Fit View" }).click();
}

function masterRms(page: Page) {
  return page.evaluate(() => window.__soundthingTest!.rms());
}

test("wires a playing sampler to an audible filter and restores saved routing", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.goto("/");
  const sound = await importTone(page);
  await sound.getByRole("combobox", { name: "Mode" }).selectOption("loop");
  await page.getByRole("button", { name: "Add filter" }).click();
  await fit(page);
  const effect = page.getByRole("article", { name: "Filter 1", exact: true });
  const cutoff = effect.getByRole("slider", { name: "Cutoff" });
  await cutoff.press("Home");
  await expect(cutoff).toHaveAttribute("aria-valuetext", "20 Hz");
  await sound.getByRole("button", { name: "Play", exact: true }).click();
  const dry = 0.25 * 10 ** (-6 / 20) / Math.SQRT2;
  await expect.poll(async () => Math.abs(await masterRms(page) - dry)).toBeLessThan(0.01);

  const output = sound.locator(".react-flow__handle.source");
  const input = effect.locator(".react-flow__handle.target");
  const from = (await output.boundingBox())!;
  const to = (await input.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator(".react-flow__edge.audio-wire")).toHaveCount(1);
  await expect(sound.getByRole("combobox", { name: "Audio output" }).locator("option:checked")).toHaveText("Filter 1");
  await expect.poll(() => masterRms(page)).toBeLessThan(dry / 20);
  await expect(sound.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

  await effect.getByRole("button", { name: "Bypass" }).click();
  await expect.poll(async () => Math.abs(await masterRms(page) - dry)).toBeLessThan(0.015);
  await effect.getByRole("button", { name: "Bypass" }).click();
  await effect.getByRole("button", { name: "Delete card" }).click();
  await expect(page.locator(".react-flow__edge.audio-wire")).toHaveCount(0);
  await expect.poll(() => masterRms(page)).toBeGreaterThan(0.05);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".react-flow__edge.audio-wire")).toHaveCount(1);
  await expect.poll(() => masterRms(page)).toBeLessThan(dry / 20);
  await sound.getByRole("button", { name: "Stop", exact: true }).click();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const path = testInfo.outputPath("fixture-routing.soundthing");
  await (await download).saveAs(path);
  await page.reload();
  await expect(page.locator(".react-flow__edge.audio-wire")).toHaveCount(1);
  await expect(cutoff).toHaveAttribute("aria-valuetext", "20 Hz");

  const context = await page.context().browser()!.newContext();
  try {
    const fresh = await context.newPage();
    await fresh.goto(page.url());
    const picker = fresh.waitForEvent("filechooser");
    await fresh.getByRole("button", { name: "Open project", exact: true }).click();
    await (await picker).setFiles(path);
    await expect(fresh.locator(".react-flow__edge.audio-wire")).toHaveCount(1);
    await expect(fresh.getByRole("slider", { name: "Cutoff" })).toHaveAttribute("aria-valuetext", "20 Hz");
    await expect(fresh.getByRole("combobox", { name: "Filter type" })).toHaveValue("lowpass");
    await fit(fresh);
    await fresh.getByRole("button", { name: "Play", exact: true }).click();
    await expect(fresh.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await expect.poll(() => masterRms(fresh)).toBeLessThan(dry / 20);
    await fresh.getByRole("button", { name: "Bypass" }).click();
    await expect.poll(() => masterRms(fresh)).toBeGreaterThan(0.05);
  } finally {
    await context.close();
  }
});

test("instrument voices and rack hits can share a filter", async ({ page }) => {
  await page.goto("/");
  const sample = await importTone(page);
  await sample.getByRole("button", { name: "Create instrument" }).click();
  await fit(page);
  await sample.getByRole("button", { name: "Create drum rack", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await fit(page);

  const instrument = page.getByRole("article", { name: "Instrument route-tone.wav" });
  const rack = page.getByRole("article", { name: "Drum rack route-tone.wav" });
  const filter = page.getByRole("article", { name: "Filter 1", exact: true });
  await filter.getByRole("slider", { name: "Cutoff" }).press("Home");
  await rack.getByText("Slices & pads", { exact: true }).click();
  await rack.getByRole("combobox", { name: "Slice by" }).selectOption("region");
  await rack.getByRole("combobox", { name: "Regions" }).selectOption("1");
  await rack.getByRole("button", { name: "Slice", exact: true }).click();
  await rack.getByText("Slices & pads", { exact: true }).click();
  await instrument.getByRole("combobox", { name: "Audio output" }).selectOption({ label: "Filter 1" });
  await rack.getByRole("combobox", { name: "Audio output" }).selectOption({ label: "Filter 1" });
  await expect(page.locator(".react-flow__edge.audio-wire")).toHaveCount(2);

  await instrument.getByRole("button", { name: "Arm", exact: true }).click();
  await page.keyboard.press("a");
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().noteVoices)).toBeGreaterThan(0);
  await expect.poll(() => masterRms(page)).toBeLessThan(0.008);
  await filter.getByRole("button", { name: "Bypass" }).click();
  await expect.poll(() => masterRms(page)).toBeGreaterThan(0.025);
  await filter.getByRole("button", { name: "Bypass" }).click();
  await expect.poll(() => masterRms(page)).toBeLessThan(0.008);
  await instrument.getByRole("button", { name: "Arm", exact: true }).click();

  await rack.getByRole("button", { name: "Arm", exact: true }).click();
  await rack.getByRole("button", { name: /^Pad 1,/ }).click();
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().noteVoices)).toBe(1);
  await expect.poll(() => masterRms(page)).toBeLessThan(0.008);
  await filter.getByRole("button", { name: "Bypass" }).click();
  await expect.poll(() => masterRms(page)).toBeGreaterThan(0.025);
});

test("master meter reads the mix and latches an overload until reset", async ({ page }) => {
  await page.goto("/");
  const bass = makeToneWav({ segments: [{ freq: 50, seconds: 3 }] });
  // The synthetic signal is positive so starts at different phases still overload together.
  const pcm = new DataView(bass.buffer, bass.byteOffset, bass.byteLength);
  for (let offset = 44; offset < pcm.byteLength; offset += 2) {
    pcm.setInt16(offset, 8192 + Math.trunc(pcm.getInt16(offset, true) / 4), true);
  }
  const source = { id: "bass", name: "bass.wav", mimeType: "audio/wav", size: bass.length,
    blob: new Blob([bass], { type: "audio/wav" }), duration: 3, waveform: [0.25] };
  const cards = Array.from({ length: 4 }, (_, index) => ({
    id: `meter-${index}`, sourceId: source.id, sourceName: `Bass ${index + 1}`,
    waveform: source.waveform, duration: 3, playbackRate: 1, volumeDb: 6, loop: true,
    sampleStart: 0, sampleEnd: 3, loopStart: 0, loopEnd: 3,
    position: { x: (index % 2) * 340 + 10, y: Math.floor(index / 2) * 440 + 10 },
  }));
  const project = await createProjectFile(cards, [source]);
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open project", exact: true }).click();
  await (await picker).setFiles({ name: "levels.soundthing", mimeType: project.type, buffer: Buffer.from(await project.arrayBuffer()) });
  const peak = page.getByRole("meter", { name: "Master peak" });
  const clip = page.getByRole("button", { name: "Reset clip indicator" });
  await expect(peak).toHaveAttribute("aria-valuetext", "Silence");
  await expect(clip).toBeDisabled();

  await page.getByRole("button", { name: "Play", exact: true }).first().press("Enter");
  await expect.poll(async () => Number(await peak.getAttribute("aria-valuenow"))).toBeGreaterThan(-9);
  await expect(clip).toBeDisabled();
  await page.getByRole("button", { name: "Stop", exact: true }).first().press("Enter");
  await expect(peak).toHaveAttribute("aria-valuetext", "Silence");
  await page.getByRole("button", { name: "Play", exact: true }).evaluateAll((buttons) => buttons.forEach((button) => (button as HTMLElement).click()));
  await expect(clip).toHaveAttribute("data-clipped", "true");
  await page.getByRole("button", { name: "Stop", exact: true }).evaluateAll((buttons) => buttons.forEach((button) => (button as HTMLElement).click()));
  await expect(peak).toHaveAttribute("aria-valuetext", "Silence");
  await expect(clip).toBeEnabled();
  await clip.click();
  await expect(clip).toBeDisabled();
});
