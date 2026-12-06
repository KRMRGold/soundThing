import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { makeToneWav } from "../fixtures/audio";

function sample(page: Page, name: string) {
  return page.locator(".sound-thing").filter({
    has: page.getByText(name, { exact: true }),
  });
}

async function importTone(page: Page, name: string, frequencies: number[]) {
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /import audio/i }).click();
  const wav = makeToneWav({ segments: frequencies.map((freq) => ({ freq, seconds: 2 })) });
  await (await picker).setFiles({ name, mimeType: "audio/wav", buffer: Buffer.from(wav) });
  await expect(sample(page, name)).toBeVisible();
  return sample(page, name);
}

async function fit(page: Page) {
  await page.getByRole("button", { name: /fit view/i }).click();
}

async function hear(page: Page, pitch?: number) {
  await expect.poll(() => page.evaluate((expected) => {
    const hooks = window.__soundthingTest!;
    return hooks.rms() > 0.01 && (expected === undefined || Math.abs(hooks.dominantFrequency() - expected) < 15);
  }, pitch)).toBe(true);
}

async function copyRegion(page: Page, source: Locator, target: Locator) {
  const transfer = await page.evaluateHandle(() => new DataTransfer());
  await source.getByRole("button", { name: "Drag region" }).dispatchEvent("dragstart", { dataTransfer: transfer });
  await target.dispatchEvent("drop", { dataTransfer: transfer });
  await transfer.dispose();
}

async function saveAndOpen(page: Page, testInfo: TestInfo) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const path = testInfo.outputPath("audio-sources.soundthing");
  await (await download).saveAs(path);
  const context = await page.context().browser()!.newContext();
  const other = await context.newPage();
  await other.goto(page.url());
  const picker = other.waitForEvent("filechooser");
  await other.getByRole("button", { name: "Open project", exact: true }).click();
  await (await picker).setFiles(path);
  await expect(other.getByText(/Opened audio-sources\.soundthing/)).toBeVisible();
  return other;
}

test("drag slice boundaries and play dropped audio in the last pad bank after portable reopen", async ({ page }, testInfo) => {
  await page.goto("/");
  const original = await importTone(page, "rack-source.wav", [440, 880]);
  await original.getByRole("button", { name: "Create drum rack", exact: true }).click();
  await fit(page);
  const rack = page.getByRole("article", { name: "Drum rack rack-source.wav" });
  await rack.getByText("Slices & pads", { exact: true }).click();
  await rack.getByRole("combobox", { name: "Slice by" }).selectOption("region");
  await rack.getByRole("combobox", { name: "Regions" }).selectOption("2");
  await rack.getByRole("button", { name: "Slice", exact: true }).click();
  const wave = rack.getByRole("group", { name: "Drum slices" });
  const marker = rack.getByRole("button", { name: "Slice 2 marker" });
  const waveBounds = (await wave.boundingBox())!;
  const markerBounds = (await marker.boundingBox())!;
  const y = markerBounds.y + markerBounds.height / 2;
  await page.mouse.move(markerBounds.x + markerBounds.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(waveBounds.x + waveBounds.width * 0.35, y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Number(await rack.getByRole("spinbutton", { name: "Pad start" }).inputValue())).toBeCloseTo(1.4, 1);

  await rack.getByRole("combobox", { name: "Pad count" }).selectOption("92");
  const banks = rack.getByRole("group", { name: "Pad banks", exact: true });
  await expect(banks.getByRole("button")).toHaveCount(6);
  const bank = banks.getByRole("button", { name: "Pads 81–92" });
  await bank.click();
  await expect(bank).toHaveAttribute("aria-pressed", "true");
  await bank.press("ArrowLeft");
  await expect(banks.getByRole("button", { name: "Pads 65–80" })).toBeFocused();
  await bank.click();
  const pad = rack.getByRole("button", { name: /^Pad 92,/ });
  const wav = makeToneWav({ segments: [{ freq: 660, seconds: 2 }] });
  const transfer = await page.evaluateHandle((bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], "pad-tone.wav", { type: "audio/wav" }));
    return data;
  }, Array.from(new Uint8Array(wav)));
  await pad.dispatchEvent("drop", { dataTransfer: transfer });
  await transfer.dispose();
  await expect(pad).toContainText("pad-tone.wav");
  await expect(bank.locator('[data-filled="true"]')).toHaveCount(1);
  await pad.click();
  await hear(page, 660);

  const other = await saveAndOpen(page, testInfo);
  try {
    const reopened = other.getByRole("article", { name: "Drum rack rack-source.wav" });
    await expect(reopened.getByRole("combobox", { name: "Pad count" })).toHaveValue("92");
    await reopened.getByRole("button", { name: "Pads 81–92" }).click();
    await reopened.getByRole("button", { name: /^Pad 92,/ }).click();
    await hear(other, 660);
  } finally {
    await other.context().close();
  }
});

test("draw audio on a blank card and combine selected regions on a single card", async ({ page }, testInfo) => {
  await page.goto("/");
  const newCard = page.getByRole("button", { name: "New card", exact: true });
  await newCard.click();
  const blank = page.locator(".sound-thing").filter({ hasText: "Drop audio or browse" });
  await blank.getByText("Generate sound", { exact: true }).click();
  await blank.getByRole("combobox", { name: "Shape" }).selectOption("Draw");
  await fit(page);
  const drawing = (await blank.getByRole("img", { name: "Draw waveform" }).boundingBox())!;
  const x = (fraction: number) => drawing.x + drawing.width * fraction;
  const y = (fraction: number) => drawing.y + drawing.height * fraction;
  await page.mouse.move(x(0.05), y(0.5));
  await page.mouse.down();
  await page.mouse.move(x(0.24), y(0.15), { steps: 5 });
  await page.mouse.move(x(0.74), y(0.85), { steps: 9 });
  await page.mouse.move(x(0.95), y(0.5), { steps: 5 });
  await page.mouse.up();
  await blank.getByRole("button", { name: "Create sample" }).click();
  const drawn = sample(page, "Drawn waveform.wav");
  await drawn.getByRole("button", { name: "Play", exact: true }).click();
  await hear(page);

  const matches = await importTone(page, "two-tones.wav", [440, 880]);
  await matches.getByRole("slider", { name: "Start", exact: true }).focus();
  const start = await matches.getByRole("slider", { name: "Start", exact: true }).getAttribute("id");
  await page.locator(`[id="${start}"]`).evaluate((node) => {
    const input = node as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "2");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(matches.getByRole("slider", { name: "Start", exact: true })).toHaveValue("2");
  await newCard.click();
  await copyRegion(page, matches, blank);
  await expect(sample(page, "two-tones.wav")).toHaveCount(2);
  await copyRegion(page, drawn, sample(page, "two-tones.wav").last());
  await fit(page);
  const destination = page.locator(".sound-thing").filter({ hasText: "2 regions" });
  await destination.getByText("Insert silence", { exact: true }).click();
  await destination.getByRole("combobox", { name: "Position" }).selectOption("0");
  await destination.getByRole("spinbutton", { name: "Gap (ms)" }).fill("125");
  await destination.getByRole("button", { name: "Insert gap", exact: true }).click();
  const combined = page.locator(".sound-thing").filter({ hasText: "3 regions" });
  await combined.getByText("3 regions", { exact: true }).click();
  await expect(combined.getByText("Silence · 125 ms", { exact: true })).toBeVisible();
  await expect(combined.getByRole("button", { name: "Move region 2 earlier" })).toBeEnabled();
  await combined.getByRole("button", { name: "Play", exact: true }).click();
  await hear(page, 880);

  const other = await saveAndOpen(page, testInfo);
  try {
    const restored = other.locator(".sound-thing").filter({ hasText: "3 regions" });
    await restored.getByRole("button", { name: "Play", exact: true }).click();
    await hear(other, 880);
    await restored.getByText("3 regions", { exact: true }).click();
    await expect(restored.getByText("Silence · 125 ms", { exact: true })).toBeVisible();
    await restored.getByRole("button", { name: "Remove region 2" }).click();
    await expect(restored).toHaveCount(0);
    await expect(other.getByText("2 regions", { exact: true })).toBeVisible();
    await expect(other.getByText("Silence · 125 ms", { exact: true })).toHaveCount(0);
  } finally {
    await other.context().close();
  }
});

test("inserts silence inside a sample and applies gaps to instruments and pads", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.goto("/");
  const original = await importTone(page, "tone.wav", [440, 880]);

  async function insertGap(card: Locator, at: string, gap: string) {
    await card.getByText("Insert silence", { exact: true }).click();
    await fit(page);
    const position = card.getByRole("combobox", { name: "Position" });
    if (await position.count()) await position.selectOption("-1");
    await card.getByRole("spinbutton", { name: "At (s)" }).fill(at);
    await card.getByRole("spinbutton", { name: "Gap (ms)" }).fill(gap);
    await card.getByRole("button", { name: "Insert gap", exact: true }).click();
  }

  await insertGap(original, "2", "250");
  await expect(original.getByText("3 regions", { exact: true })).toBeVisible();
  await expect(page.locator(".sound-thing")).toHaveCount(1);
  const rendered = await page.evaluate(async () => {
    const { getDecodedAudio } = await import("/src/audio/engine.ts");
    const sources = window.__soundthingTest!.inspectEngine().sources;
    const audio = getDecodedAudio(sources.at(-1)!)!;
    const pcm = audio.getChannelData(0);
    const at = (seconds: number) => Math.round(seconds * audio.sampleRate);
    return {
      duration: audio.duration,
      gap: pcm.subarray(at(2), at(2.25)).every((value) => value === 0),
      fadeBefore: Math.abs(pcm[at(2) - 2]) < 0.01,
      fadeAfter: Math.abs(pcm[at(2.25) + 2]) < 0.01,
      signalBefore: pcm.subarray(0, at(0.03)).some((value) => Math.abs(value) > 0.1),
      signalAfter: pcm.subarray(at(4.22), at(4.25)).some((value) => Math.abs(value) > 0.1),
    };
  });
  expect(rendered.duration).toBeCloseTo(4.25, 3);
  expect(rendered).toMatchObject({ gap: true, fadeBefore: true, fadeAfter: true, signalBefore: true, signalAfter: true });

  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  const end = original.getByRole("slider", { name: "End", exact: true });
  await undo.click();
  await expect(end).toHaveValue("4");
  await redo.click();
  await expect(end).toHaveValue("4.25");

  await fit(page);
  await original.getByRole("button", { name: "Create instrument" }).click();
  await fit(page);
  const instrument = page.getByRole("article", { name: "Instrument tone.wav" });
  await insertGap(instrument, "1", "300");
  await expect(instrument.getByRole("slider", { name: "End", exact: true })).toHaveValue("4.55");

  await fit(page);
  await original.getByRole("button", { name: "Create drum rack", exact: true }).click();
  await fit(page);
  const rack = page.getByRole("article", { name: "Drum rack tone.wav" });
  await rack.getByText("Slices & pads", { exact: true }).click();
  await fit(page);
  await insertGap(rack, "0.5", "200");
  await expect(rack.getByRole("button", { name: /^Pad 1,/ })).toContainText("tone.wav");

  const other = await saveAndOpen(page, testInfo);
  try {
    const reopened = other.getByRole("article", { name: "Drum rack tone.wav" }).getByRole("button", { name: /^Pad 1,/ });
    await expect(reopened).toContainText("tone.wav");
    await fit(other);
    await reopened.click();
    await hear(other, 440);
  } finally {
    await other.context().close();
  }
});


test("record audio already playing and play the take back", async ({ page }) => {
  await page.goto("/");
  const source = await importTone(page, "master-tone.wav", [440, 440]);
  await source.getByRole("button", { name: "Play", exact: true }).click();
  await hear(page, 440);
  await page.getByText("Record", { exact: true }).click();
  await page.getByRole("button", { name: "Start recording" }).click();
  const stop = page.getByRole("button", { name: /stop recording/i });
  await expect(stop).toBeVisible();
  await page.waitForTimeout(750);
  await stop.click();
  const take = page.locator(".sound-thing").filter({ hasText: /Recording\.(webm|ogg|m4a)/ });
  await expect(take).toBeVisible();
  await fit(page);
  await expect(source.getByRole("button", { name: "Stop", exact: true })).toBeDisabled({ timeout: 8000 });
  await take.getByRole("button", { name: "Play", exact: true }).click();
  await hear(page, 440);
});
