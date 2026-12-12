import { expect, test, type Page } from "@playwright/test";
import { makeToneWav } from "../fixtures/audio";

declare global {
  interface Window { sendPad: (data: number[]) => void }
}

async function addRack(page: Page, wav = makeToneWav({ segments: [440, 880].map((freq) => ({ freq, seconds: 2 })) })) {
  await page.goto("/");
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /import audio/i }).click();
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

test("double-click adds a slice when the current bank is full", async ({ page }) => {
  const rack = await addRack(page);
  await rack.getByRole("combobox", { name: "Regions" }).selectOption("16");
  await rack.getByRole("button", { name: "Slice", exact: true }).click();
  const wave = rack.getByRole("group", { name: "Drum slices" });
  await expect(wave.locator(".slice-marker")).toHaveCount(16);
  const bounds = (await wave.boundingBox())!;
  await wave.dblclick({ position: { x: bounds.width / 32, y: bounds.height * 0.7 } });
  await expect(wave.locator(".slice-marker")).toHaveCount(17);
  await expect(wave.getByRole("button", { name: "Slice 2 marker" })).toHaveAttribute("aria-pressed", "true");
  await expect(rack.getByRole("combobox", { name: "Banks" })).toHaveValue("2");

  await wave.dblclick({ position: { x: bounds.width * 15 / 32, y: bounds.height * 0.85 } });
  await expect(wave.locator(".slice-marker")).toHaveCount(18);
});

test("double-click adds a slice after switching from a loaded pad to Slices", async ({ page }) => {
  const rack = await addRack(page);
  await rack.getByText("Pad 1 sound", { exact: true }).press("Enter");
  await rack.getByRole("button", { name: "Reverse pad", exact: true }).press("Enter");
  await expect(rack.getByRole("group", { name: "Pad sample region" })).toBeVisible();
  await rack.getByRole("button", { name: "Slices", exact: true }).click();
  const wave = rack.getByRole("group", { name: "Drum slices" });
  const bounds = (await wave.boundingBox())!;
  await wave.dblclick({ position: { x: bounds.width * 0.25, y: bounds.height * 0.6 } });
  await expect(wave.locator(".slice-marker")).toHaveCount(3);
  await expect(wave.getByRole("button", { name: "Slice 2 marker" })).toHaveAttribute("aria-pressed", "true");
});

test("reverses one slice as a pad without changing its neighbors", async ({ page }) => {
  const wav = makeToneWav({ segments: [440, 880, 660, 660].map((freq) => ({ freq, seconds: 1 })) });
  const rack = await addRack(page, wav);
  const first = rack.getByRole("button", { name: /^Pad 1,/ });
  const second = rack.getByRole("button", { name: /^Pad 2,/ });
  await rack.getByText("Pad 1 sound", { exact: true }).press("Enter");
  await rack.getByRole("button", { name: "Reverse pad", exact: true }).press("Enter");
  await expect(rack.getByRole("group", { name: "Pad sample region" })).toBeVisible();
  await expect(second).toContainText("Slice");
  await first.press("Enter");
  await frequency(page, 880);
  await page.getByRole("button", { name: "Undo", exact: true }).press("Enter");
  await expect(first).toContainText("Slice");
  await first.press("Enter");
  await frequency(page, 440);
});

async function frequency(page: Page, pitch: number) {
  await expect.poll(() => page.evaluate((pitch) => {
    const hook = window.__soundthingTest!;
    return hook.rms() > 0.01 && Math.abs(hook.dominantFrequency() - pitch) < 12;
  }, pitch)).toBe(true);
}

test("moves the first marker both ways and plays the pad with independent fades, pitch and gate", async ({ page }) => {
  const rack = await addRack(page);
  const marker = rack.getByRole("button", { name: "Slice 1 marker", exact: true });
  await marker.press("Shift+ArrowRight");
  await expect(rack.getByRole("spinbutton", { name: "Pad start" })).toHaveValue("0.01");
  await marker.press("Shift+ArrowLeft");
  await expect(rack.getByRole("spinbutton", { name: "Pad start" })).toHaveValue("0");
  const wave = rack.getByRole("group", { name: "Drum slices" });
  const bounds = (await wave.boundingBox())!;
  const handle = (await marker.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.15, handle.y + handle.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Number(await rack.getByRole("spinbutton", { name: "Pad start" }).inputValue())).toBeCloseTo(0.6, 1);

  await rack.getByText("Pad 1 sound", { exact: true }).press("Enter");
  await rack.getByRole("slider", { name: "Fade In", exact: true }).press("ArrowRight");
  await rack.getByRole("slider", { name: "Pad pitch" }).press("ArrowRight");
  await rack.getByRole("slider", { name: "Pad release" }).press("Home");
  await rack.getByRole("combobox", { name: "Pad trigger mode" }).selectOption("gate");
  await expect(wave.locator(".waveform-fade.in")).toBeVisible();
  await rack.getByRole("button", { name: "Arm", exact: true }).press("Enter");

  const pad = rack.getByRole("button", { name: /^Pad 1,/ });
  await page.keyboard.down("z");
  await expect(pad).toHaveAttribute("data-held", "true");
  await expect(rack.getByLabel("Last pad note")).toHaveText("Pad 1 · Z · MIDI 36");
  await frequency(page, 440 * 2 ** (1 / 12));
  await page.keyboard.up("z");
  await expect(pad).not.toHaveAttribute("data-playing", "true");
  await expect(pad).not.toHaveAttribute("data-held", "true");

  await rack.getByRole("combobox", { name: "Edit pad" }).selectOption({ value: "1" });
  await expect(rack.getByRole("slider", { name: "Fade In", exact: true })).toHaveValue("0");
  await expect(rack.getByRole("combobox", { name: "Pad trigger mode" })).toHaveValue("inherit");
  await rack.getByRole("combobox", { name: "Edit pad" }).selectOption({ value: "0" });
  await expect(rack.getByRole("slider", { name: "Fade In", exact: true })).toHaveValue("0.005");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await download;
  await page.reload();
  await rack.getByText("Pad 1 sound", { exact: true }).press("Enter");
  await expect(rack.getByRole("slider", { name: "Fade In", exact: true })).toHaveValue("0.005");
  await expect(rack.getByRole("slider", { name: "Pad pitch" })).toHaveValue("1");
  await expect(rack.getByRole("combobox", { name: "Pad trigger mode" })).toHaveValue("gate");
});

test("rack Gate applies to held pads and a Trigger override plays through after key release", async ({ page }) => {
  const rack = await addRack(page);
  const first = rack.getByRole("button", { name: /^Pad 1,/ });
  const second = rack.getByRole("button", { name: /^Pad 2,/ });
  await rack.getByRole("combobox", { name: "Rack trigger mode" }).selectOption("gate");
  await rack.getByRole("button", { name: "Arm", exact: true }).press("Enter");
  await page.keyboard.down("z");
  await expect(first).toHaveAttribute("data-playing", "true");
  await page.keyboard.up("z");
  await expect(first).not.toHaveAttribute("data-playing", "true");

  await rack.getByRole("combobox", { name: "Edit pad" }).selectOption({ value: "1" });
  await rack.getByText("Pad 2 sound", { exact: true }).press("Enter");
  const mode = rack.getByRole("combobox", { name: "Pad trigger mode" });
  await expect(mode).toHaveValue("inherit");
  await mode.selectOption("trigger");
  await second.press("x");
  await expect(second).not.toHaveAttribute("data-held", "true");
  await expect(second).toHaveAttribute("data-playing", "true");
  await frequency(page, 880);

  await mode.selectOption("inherit");
  await second.focus();
  await page.keyboard.down("x");
  await expect(second).toHaveAttribute("data-playing", "true");
  await page.keyboard.up("x");
  await expect(second).not.toHaveAttribute("data-playing", "true");
});

test("click, keyboard and MIDI trigger slices from note 36; related pads choke each other", async ({ page }) => {
  await page.addInitScript(() => {
    const note = new EventTarget();
    const input = { id: "pads", name: "Pad controller", state: "connected", type: "input", onmidimessage: null as ((event: { data: Uint8Array }) => void) | null };
    Object.defineProperty(note, "inputs", { value: new Map([[input.id, input]]) });
    Object.defineProperty(navigator, "requestMIDIAccess", { value: async () => note });
    window.sendPad = (data: number[]) => input.onmidimessage?.({ data: Uint8Array.from(data) });
  });
  const rack = await addRack(page);
  await rack.getByRole("combobox", { name: "Mute group" }).selectOption("1");
  await rack.getByRole("combobox", { name: "Edit pad" }).selectOption({ value: "1" });
  await rack.getByRole("combobox", { name: "Mute group" }).selectOption("1");
  const first = rack.getByRole("button", { name: "Pad 1, MIDI 36, key Z", exact: true });
  const second = rack.getByRole("button", { name: "Pad 2, MIDI 37, key X", exact: true });
  await first.click();
  await frequency(page, 440);
  await expect(first).toHaveAttribute("data-playing", "true");
  const waveform = rack.getByRole("group", { name: "Drum slices" });
  await expect(waveform.locator('[data-playing-slice="1"]')).toBeVisible();
  await page.keyboard.press("x");
  await frequency(page, 880);
  await expect(second).toHaveAttribute("data-playing", "true");
  await expect(first).not.toHaveAttribute("data-playing", "true");
  await expect(waveform.locator('[data-playing-slice="2"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().noteVoices)).toBe(1);
  await page.getByRole("button", { name: "Enable MIDI" }).click();
  await expect(page.getByRole("combobox", { name: "MIDI input" })).toHaveValue("pads");
  await page.evaluate(() => window.sendPad([0x90, 37, 127]));
  await frequency(page, 880);
  await expect(waveform.locator('[data-playing-slice="2"]')).toBeVisible();
  await expect(waveform.getByRole("button", { name: "Slice 1 marker" })).toHaveAttribute("aria-pressed", "true");
  await expect(waveform.locator(".waveform-activity")).toHaveCount(0);
  expect(await page.evaluate(() => window.__soundthingTest!.inspectEngine().sources.length)).toBe(1);

  const numberPad = rack.getByRole("button", { name: "Pad 13, MIDI 48, key 1", exact: true });
  const sample = makeToneWav({ segments: [{ freq: 660, seconds: 2 }] });
  const transfer = await page.evaluateHandle((bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], "number-pad.wav", { type: "audio/wav" }));
    return data;
  }, Array.from(sample));
  await numberPad.dispatchEvent("drop", { dataTransfer: transfer });
  await transfer.dispose();
  await expect(numberPad).toContainText("number-pad.wav");
  await page.keyboard.press("1");
  await expect(numberPad).toHaveAttribute("data-playing", "true");
  await frequency(page, 660);
  await expect(rack.getByRole("group", { name: "Pad sample region" }).locator(".waveform-activity")).toBeVisible();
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
  await wave.click({ position: { x: bounds.width * 0.75, y: bounds.height / 2 } });
  await expect(rack.getByRole("combobox", { name: "Edit pad" })).toHaveValue("1");
  await expect(wave.locator(".waveform-selection")).toHaveCSS("width", await wave.evaluate((el) => `${el.clientWidth / 2}px`));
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
