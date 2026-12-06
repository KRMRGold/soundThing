import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { makeToneWav } from "../fixtures/audio";

declare global {
  interface Window {
    midiTest: {
      requested: MIDIOptions[];
      send: (bytes: number[], id?: string) => void;
      change: (id: string, state: "connected" | "disconnected") => void;
    };
  }
}

const tone = makeToneWav({ segments: [{ freq: 440, seconds: 2 }] });

async function installMidi(page: Page, remember = false) {
  await page.addInitScript((remember) => {
    const access = new EventTarget();
    const inputs = new Map(["main", "spare"].map((id) => [id, {
      id, name: id === "main" ? "Main keyboard" : "Spare keyboard", type: "input", state: "connected",
      onmidimessage: null as ((event: { data: Uint8Array }) => void) | null,
    }]));
    const requested: MIDIOptions[] = [];
    Object.defineProperty(access, "inputs", { value: inputs });
    const query = navigator.permissions.query.bind(navigator.permissions);
    Object.defineProperty(navigator.permissions, "query", { configurable: true, value: (descriptor: PermissionDescriptor) => {
      if (descriptor.name !== "midi") return query(descriptor);
      const state = remember && localStorage.getItem("test-midi-permission") === "granted" ? "granted" : "prompt";
      return Promise.resolve(Object.assign(new EventTarget(), { state }));
    } });
    Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async (options: MIDIOptions) => {
      requested.push(options);
      if (remember) localStorage.setItem("test-midi-permission", "granted");
      return access;
    } });
    window.midiTest = {
      requested,
      send: (bytes, id = "main") => inputs.get(id)?.onmidimessage?.({ data: Uint8Array.from(bytes) }),
      change: (id, state) => {
        const port = inputs.get(id)!;
        port.state = state;
        const event = new Event("statechange");
        Object.defineProperty(event, "port", { value: port });
        access.dispatchEvent(event);
      },
    };
  }, remember);
}

async function addInstrument(page: Page) {
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Import audio/i }).click();
  await (await chooser).setFiles({ name: "tone.wav", mimeType: "audio/wav", buffer: Buffer.from(tone) });
  await page.getByRole("button", { name: "Create instrument" }).click();
  await page.getByRole("button", { name: /fit view/i }).click();
  return page.getByRole("article", { name: "Instrument tone.wav" });
}

async function voices(page: Page, count: number) {
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.inspectEngine().noteVoices)).toBe(count);
}

async function frequency(page: Page, pitch: number) {
  await expect.poll(() => page.evaluate((target) => {
    const analyser = window.__soundthingTest!;
    return analyser.rms() > 0.015 && Math.abs(analyser.dominantFrequency() - target) < 12;
  }, pitch)).toBe(true);
}

async function send(page: Page, bytes: number[], id?: string) {
  await page.evaluate(({ bytes, id }) => window.midiTest.send(bytes, id), { bytes, id });
}

test("a saved browser MIDI grant reconnects after reload without asking again", async ({ page }) => {
  await installMidi(page, true);
  const card = await addInstrument(page);
  await card.getByRole("combobox", { name: "Hold" }).selectOption("loop");
  await page.getByRole("button", { name: "Enable MIDI" }).click();
  await expect(page.getByRole("combobox", { name: "MIDI input" })).toHaveValue("main");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await saved;
  await page.reload();
  await expect(page.getByRole("combobox", { name: "MIDI input" })).toHaveValue("main");
  await expect(page.getByRole("button", { name: "Enable MIDI" })).toHaveCount(0);
  expect(await page.evaluate(() => window.midiTest.requested)).toEqual([{ sysex: false }]);
  await page.getByRole("button", { name: /fit view/i }).click();
  await card.getByRole("button", { name: "Arm" }).click();
  await send(page, [0x90, 60, 127]);
  await frequency(page, 440);
  await send(page, [0x80, 60, 0]);
  await voices(page, 0);
});

test("creates a shared-source instrument, plays it from computer keys, and keeps sampler playback quiet in the UI", async ({ page }) => {
  const card = await addInstrument(page);
  await expect(card.getByText("Keys", { exact: true })).toBeVisible();
  await expect(card.locator("details[open]")).toHaveCount(0);
  await card.getByRole("combobox", { name: "Hold" }).selectOption("loop");
  await page.keyboard.down("a");
  await frequency(page, 440);
  await page.keyboard.up("a");
  await voices(page, 0);
  expect(await page.evaluate(() => window.__soundthingTest!.inspectEngine().sources.length)).toBe(1);
  const sample = page.locator(".sound-thing").filter({ has: page.getByRole("button", { name: "Create instrument" }) });
  await sample.getByRole("button", { name: "Play", exact: true }).click();
  await expect(sample.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(page.getByText(/Audio starts only after/)).toHaveCount(0);
});

test("MIDI follows the armed instrument first, then selection, and velocity-zero releases the note", async ({ page }) => {
  await installMidi(page);
  const instruments = await addInstrument(page);
  await instruments.getByRole("combobox", { name: "Hold" }).selectOption("loop");
  await instruments.getByRole("button", { name: "Create another sound thing" }).click();
  await page.getByRole("button", { name: /fit view/i }).click();
  const first = instruments.nth(0);
  const second = instruments.nth(1);
  await second.getByRole("combobox", { name: "Root note" }).selectOption("48");
  await first.getByRole("button", { name: "Arm" }).click();
  await second.locator(".sound-thing-heading").click();
  expect(await page.evaluate(() => window.midiTest.requested)).toEqual([]);
  await page.getByRole("button", { name: "Enable MIDI" }).click();
  await expect(page.getByRole("combobox", { name: "MIDI input" })).toHaveValue("main");
  await expect(first.getByText("MIDI", { exact: true })).toBeVisible();
  await expect(second.getByText("MIDI", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => window.midiTest.requested)).toEqual([{ sysex: false }]);

  await send(page, [0x90, 60, 127]);
  await frequency(page, 440);
  await first.getByRole("button", { name: "Arm" }).click();
  await second.locator(".sound-thing-heading").click();
  await voices(page, 0);
  await expect(second.getByText("MIDI", { exact: true })).toBeVisible();
  await send(page, [0x90, 60, 127]);
  await frequency(page, 880);
  await send(page, [0x90, 60, 0]);
  await voices(page, 0);
  await expect.poll(() => page.evaluate(() => window.__soundthingTest!.rms())).toBeLessThan(0.001);
  await page.locator(".react-flow__pane").click({ position: { x: 20, y: 80 } });
  await expect(page.getByText("Select or arm an instrument")).toBeVisible();
  await send(page, [0x90, 60, 127]);
  await voices(page, 0);
});

test("filters channels, caps overlapping MIDI chords, and releases on disconnect, blur, and page hide", async ({ page }) => {
  await installMidi(page);
  const card = await addInstrument(page);
  await card.getByRole("combobox", { name: "Hold" }).selectOption("loop");
  await card.getByRole("combobox", { name: "Polyphony" }).selectOption("4");
  await page.getByRole("button", { name: "Enable MIDI" }).click();
  const channel = page.getByRole("combobox", { name: "MIDI channel" });
  await expect(channel).toHaveValue("0");
  await channel.selectOption("2");
  await send(page, [0x90, 60, 100]);
  await voices(page, 0);
  await page.evaluate(() => [60, 64, 67, 65, 69, 72].forEach((note) => window.midiTest.send([0x91, note, 100])));
  await voices(page, 4);
  await page.evaluate(() => window.midiTest.change("main", "disconnected"));
  await voices(page, 0);
  const device = page.getByRole("combobox", { name: "MIDI input" });
  await expect(device).toHaveValue("spare");
  await page.evaluate(() => window.midiTest.change("main", "connected"));
  await expect(device.getByRole("option", { name: "Main keyboard" })).toBeAttached();
  await expect(device).toHaveValue("spare");
  await device.selectOption("spare");
  await send(page, [0x91, 60, 100], "spare");
  await voices(page, 1);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await voices(page, 0);
  await send(page, [0x91, 60, 100], "spare");
  await voices(page, 1);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await voices(page, 0);
});

test("restores instrument settings across reload and portable reopen", async ({ page }) => {
  const card = await addInstrument(page);
  await card.getByRole("combobox", { name: "Root note" }).selectOption("50");
  await card.getByRole("combobox", { name: "Polyphony" }).selectOption("3");
  await card.getByRole("combobox", { name: "Hold" }).selectOption("loop");
  await card.getByText("Envelope & velocity").click();
  await card.getByRole("slider", { name: "Decay" }).press("End");
  await card.getByRole("slider", { name: "Sustain" }).press("Home");
  await card.getByRole("slider", { name: "Velocity sensitivity" }).press("Home");
  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const path = await (await pendingDownload).path();
  await page.reload();
  await expect(card.getByRole("combobox", { name: "Root note" })).toHaveValue("50");
  await expect(card.getByRole("combobox", { name: "Polyphony" })).toHaveValue("3");
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open project", exact: true }).click();
  await (await picker).setFiles({ name: "instrument.soundthing", mimeType: "application/zip", buffer: await readFile(path) });
  await expect(page.getByText(/Opened instrument\.soundthing/)).toBeVisible();
  await expect(card.getByRole("combobox", { name: "Hold" })).toHaveValue("loop");
  await card.getByText("Envelope & velocity").click();
  await expect(card.getByRole("slider", { name: "Decay" })).toHaveValue("2000");
  await expect(card.getByRole("slider", { name: "Sustain" })).toHaveValue("0");
  await expect(card.getByRole("slider", { name: "Velocity sensitivity" })).toHaveValue("0");
});

test("reports unavailable MIDI and still lets a computer key play", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "requestMIDIAccess", { value: undefined }));
  await addInstrument(page);
  await page.getByRole("button", { name: "Enable MIDI" }).click();
  await expect(page.getByText("MIDI input is unavailable in this browser.")).toBeVisible();
  await page.keyboard.press("a");
  await frequency(page, 440);
  await voices(page, 0);
});

test("MIDI velocity changes the level and sensitivity zero gives a fixed level", async ({ page }) => {
  await installMidi(page);
  const card = await addInstrument(page);
  await card.getByRole("combobox", { name: "Hold" }).selectOption("loop");
  await page.getByRole("button", { name: "Enable MIDI" }).click();
  await expect(page.getByRole("combobox", { name: "MIDI input" })).toHaveValue("main");
  const rms = () => page.evaluate(() => window.__soundthingTest!.rms());
  await send(page, [0x90, 60, 20]);
  await expect.poll(rms).toBeGreaterThan(0.005);
  expect(await rms()).toBeLessThan(0.025);
  await send(page, [0x80, 60, 0]);
  await voices(page, 0);
  await card.getByText("Envelope & velocity").click();
  await card.getByRole("slider", { name: "Velocity sensitivity" }).press("Home");
  await send(page, [0x90, 60, 20]);
  await expect.poll(rms).toBeGreaterThan(0.045);
  await send(page, [0x80, 60, 0]);
  await voices(page, 0);
});
