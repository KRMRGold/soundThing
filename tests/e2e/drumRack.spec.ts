import { expect, test, type Page } from "@playwright/test";
import { makeToneWav } from "../fixtures/audio";

declare global {
  interface Window { sendPad: (data: number[]) => void }
}

async function addRack(page: Page) {
  await page.goto("/");
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /import audio/i }).click();
  const wav = makeToneWav({ segments: [440, 880].map((freq) => ({ freq, seconds: 2 })) });
  await (await picker).setFiles({ name: "two-hits.wav", mimeType: "audio/wav", buffer: Buffer.from(wav) });
  await page.getByRole("button", { name: "Create drum rack", exact: true }).click();
  await page.getByRole("button", { name: /fit view/i }).click();
  const rack = page.getByRole("article", { name: "Drum rack two-hits.wav" });
  await rack.getByText("Slices & pads", { exact: true }).click();
  await rack.getByRole("combobox", { name: "Slice by" }).selectOption("region");
  await rack.getByRole("combobox", { name: "Regions" }).selectOption("2");
  await rack.getByRole("button", { name: "Slice", exact: true }).click();
  return rack;
}

async function frequency(page: Page, pitch: number) {
  await expect.poll(() => page.evaluate((pitch) => {
    const hook = window.__soundthingTest!;
    return hook.rms() > 0.01 && Math.abs(hook.dominantFrequency() - pitch) < 12;
  }, pitch)).toBe(true);
}

test("click, keyboard and MIDI trigger slices from note 36; related pads choke each other", async ({ page }) => {
  await page.addInitScript(() => {
    const note = new EventTarget();
    const input = { id: "pads", name: "Pad controller", state: "connected", type: "input", onmidimessage: null as ((event: { data: Uint8Array }) => void) | null };
    Object.defineProperty(note, "inputs", { value: new Map([[input.id, input]]) });
    Object.defineProperty(navigator, "requestMIDIAccess", { value: async () => note });
    window.sendPad = (data: number[]) => input.onmidimessage?.({ data: Uint8Array.from(data) });
  });
  const rack = await addRack(page);
  await rack.getByRole("combobox", { name: "Choke group" }).selectOption("1");
  await rack.getByRole("combobox", { name: "Edit pad" }).selectOption({ value: "1" });
  await rack.getByRole("combobox", { name: "Choke group" }).selectOption("1");
  await rack.getByRole("button", { name: "Pad 1, MIDI 36, key Z", exact: true }).click();
  await frequency(page, 440);
  await page.keyboard.press("x");
  await frequency(page, 880);
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().noteVoices)).toBe(1);
  await page.getByRole("button", { name: "Enable MIDI" }).click();
  await expect(page.getByRole("combobox", { name: "MIDI input" })).toHaveValue("pads");
  await page.evaluate(() => window.sendPad([0x90, 36, 127]));
  await frequency(page, 440);
  expect(await page.evaluate(() => window.__soundthingTest!.inspectEngine().sources.length)).toBe(1);
});

test("manual and beat slicing save rack settings and leave the rack playable after deleting its sample card", async ({ page }, testInfo) => {
  const rack = await addRack(page);
  const mode = rack.getByRole("combobox", { name: "Slice by" });
  await mode.selectOption("beat");
  await rack.getByRole("combobox", { name: "Beats per slice" }).selectOption("4");
  await rack.getByRole("button", { name: "Slice", exact: true }).click();
  await expect(rack.locator(".slice-marker")).toHaveCount(2);
  await mode.selectOption("manual");
  const wave = rack.getByRole("group", { name: "Drum slices" });
  const bounds = (await wave.boundingBox())!;
  await wave.dblclick({ position: { x: bounds.width * 0.25, y: bounds.height / 2 } });
  await expect(rack.locator(".slice-marker")).toHaveCount(3);
  const timing = rack.getByRole("spinbutton", { name: "Pad start" });
  await timing.fill("0.9");
  await timing.press("Enter");
  await rack.getByRole("slider", { name: "Pad level" }).press("Home");
  const sample = page.locator(".sound-thing").filter({ has: page.getByRole("button", { name: "Create drum rack", exact: true }) });
  await sample.getByRole("button", { name: "Play", exact: true }).click();
  await rack.getByRole("button", { name: "Pad 3, MIDI 38, key C", exact: true }).click();
  await expect.poll(() => page.evaluate(() => {
    const engine = window.__soundthingTest!.inspectEngine();
    return [engine.playing.length, engine.noteVoices];
  })).toEqual([1, 1]);
  await sample.getByRole("button", { name: "Delete card" }).click();
  await expect(sample).toHaveCount(0);
  await rack.getByRole("button", { name: "Pad 3, MIDI 38, key C", exact: true }).click();
  await frequency(page, 880);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const path = testInfo.outputPath("rack.soundthing");
  await (await download).saveAs(path);
  await page.reload();
  await expect(rack.locator(".slice-marker")).toHaveCount(3);
  const context = await page.context().browser()!.newContext();
  try {
    const fresh = await context.newPage();
    await fresh.goto(page.url());
    const picker = fresh.waitForEvent("filechooser");
    await fresh.getByRole("button", { name: "Open project", exact: true }).click();
    await (await picker).setFiles(path);
    await expect(fresh.getByText(/Opened rack\.soundthing/)).toBeVisible();
    const reopened = fresh.getByRole("article", { name: "Drum rack two-hits.wav" });
    await reopened.getByText("Slices & pads", { exact: true }).click();
    await expect(reopened.getByRole("combobox", { name: "Slice by" })).toHaveValue("manual");
    await reopened.getByRole("combobox", { name: "Edit pad" }).selectOption({ value: "1" });
    await expect(reopened.getByRole("spinbutton", { name: "Pad start" })).toHaveValue("0.9");
    await expect(reopened.getByRole("slider", { name: "Pad level" })).toHaveValue("-60");
  } finally {
    await context.close();
  }
});
