import { useCallback, useEffect, useRef, type RefObject } from "react";
import { createNoteVoiceBank, isAudioEngineRunning, resumeAudioEngine, stopDrumRack, triggerDrumPad, type DrumTarget } from "./engine";
import { firstPadNote, padKeys, padsPerPage } from "./drumRack";
import type { InstrumentSettings } from "./instrumentSettings";
import type { MidiNote } from "./midiMessages";

type Bank = ReturnType<typeof createNoteVoiceBank>;
type Press = { released: boolean; voice?: ReturnType<Bank["noteOn"]> };

export type InstrumentTarget = {
  id: string;
  sourceId: string;
  sampleStart: number;
  sampleEnd: number;
  volumeDb: number;
  instrument: InstrumentSettings;
};

const keys = ["KeyA", "KeyW", "KeyS", "KeyE", "KeyD", "KeyF", "KeyT", "KeyG", "KeyY", "KeyH", "KeyU", "KeyJ", "KeyK"];
const drumKeys = padKeys.map((key) => /[0-9]/.test(key) ? `Digit${key}` : `Key${key}`);

export function useInstrumentPlayer(busy: RefObject<boolean>, onError: (message: string) => void) {
  const target = useRef<InstrumentTarget | DrumTarget | null>(null);
  const padPage = useRef(0);
  const bank = useRef<Bank | null>(null);
  const held = useRef(new Map<string, Press[]>());
  const generation = useRef(0);

  const releaseAll = useCallback(() => {
    generation.current += 1;
    held.current.clear();
    bank.current?.releaseAll();
    if (target.current && "rack" in target.current) stopDrumRack(target.current.id);
  }, []);

  const setTarget = useCallback((next: InstrumentTarget | DrumTarget | null) => {
    releaseAll();
    bank.current?.dispose();
    bank.current = null;
    target.current = next;
  }, [releaseAll]);

  const noteOff = useCallback((key: string) => {
    const presses = held.current.get(key);
    const press = presses?.shift();
    if (!press) return;
    if (presses?.length === 0) held.current.delete(key);
    press.released = true;
    press.voice?.release();
  }, []);

  const noteOn = useCallback((key: string, note: number, velocity: number, keyboard: boolean) => {
    const current = target.current;
    if (!current || busy.current || document.visibilityState === "hidden") return;
    const running = isAudioEngineRunning();
    if (!running && !keyboard && !navigator.userActivation?.hasBeenActive) return;
    const previousGeneration = generation.current;
    const press: Press = { released: false };
    if ("instrument" in current && current.instrument.hold === "loop") {
      const presses = held.current.get(key) ?? [];
      presses.push(press);
      held.current.set(key, presses);
    }
    function start() {
      if (!current || press.released || busy.current || previousGeneration !== generation.current) return;
      try {
        if ("rack" in current) {
          triggerDrumPad(current, note - firstPadNote, velocity);
          return;
        }
        const { instrument } = current;
        bank.current ??= createNoteVoiceBank(current.sourceId, {
          ...instrument, loop: instrument.hold === "loop",
          sampleStart: current.sampleStart, sampleEnd: current.sampleEnd, volumeDb: current.volumeDb,
        }, current.id);
        press.voice = bank.current.noteOn(note, 1 - instrument.velocitySensitivity * (1 - velocity));
      } catch (error) {
        onError(error instanceof Error ? error.message : "The instrument could not play.");
      }
    }
    if (!running) {
      void resumeAudioEngine().then(start, () => {
        if (previousGeneration === generation.current) onError("The browser could not start audio.");
      });
    } else {
      start();
    }
  }, [busy, onError]);

  const onMidiNote = useCallback(({ type, channel, note, velocity }: MidiNote) => {
    const key = `midi:${channel}:${note}`;
    if (type === "on") noteOn(key, note, velocity, false);
    else noteOff(key);
  }, [noteOff, noteOn]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey
        || (event.target instanceof Element && event.target.closest("input, select, textarea, [contenteditable]"))
        || !target.current || busy.current) return;
      const isDrum = "rack" in target.current;
      const index = (isDrum ? drumKeys : keys).indexOf(event.code);
      if (index < 0) return;
      event.preventDefault();
      if (!event.repeat) noteOn(event.code, (isDrum ? firstPadNote + padPage.current * padsPerPage : 60) + index, 0.8, true);
    }
    function onKeyUp(event: KeyboardEvent) { noteOff(event.code); }
    function onVisibilityChange() { if (document.visibilityState === "hidden") releaseAll(); }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    window.addEventListener("pagehide", releaseAll);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
      window.removeEventListener("pagehide", releaseAll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      setTarget(null);
    };
  }, [busy, noteOff, noteOn, releaseAll, setTarget]);

  return { onMidiNote, releaseAll, setTarget, padPage };
}
