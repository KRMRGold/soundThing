import { useContext } from "react";
import { loopCaptureContext } from "./loopCaptureContext";
import type { CaptureStatus } from "./useLoopCapture";
import { isOverdubSource, type OverdubSource } from "../audio/overdub";
import { defaultBlankLoop, isBlankLoopSettings, loopBarCounts, type BlankLoopSettings } from "../audio/loopRecordingSettings";
import type { LoopMidiBindings } from "../audio/loopMidi";
import LoopMidiControl, { loopMidiContext } from "./LoopMidiControl";

function ActiveLoopCapture({ capture }: { capture: CaptureStatus }) {
  const { cancel, stop, retry } = useContext(loopCaptureContext);
  const labels = capture.overdub
    ? {
        preparing: "Preparing input…", waiting: "Waiting for the loop…", recording: "Overdubbing…",
        finishing: "Saving overdub…", retry: "Overdub ready",
      }
    : {
        preparing: "Preparing input…", waiting: "Waiting for the bar…", recording: "Recording loop…",
        finishing: "Saving loop…", retry: "Loop ready",
      };
  return <div className="loop-capture-row">
      <span role="status">{labels[capture.phase]}</span>
      {capture.phase === "recording" && !capture.fixed &&
        <button type="button" className="card-action loop-record-active" onClick={stop}>Stop and loop</button>}
      {capture.phase === "retry" && <button type="button" className="card-action" onClick={retry}>Keep take</button>}
      {capture.phase !== "finishing" &&
        <button type="button" className="card-action" onClick={cancel}>Cancel take</button>}
  </div>;
}

export type LoopCaptureControlProps = {
  id: string;
  settings?: BlankLoopSettings;
  bindings?: LoopMidiBindings;
  onSettingsChange: (settings: BlankLoopSettings) => void;
};

export default function LoopCaptureControl({ id, settings = defaultBlankLoop, bindings, onSettingsChange }: LoopCaptureControlProps) {
  const { status, start } = useContext(loopCaptureContext);
  const { cancel } = useContext(loopMidiContext);
  if (status?.cardId === id) return <ActiveLoopCapture capture={status} />;

  const { source, bars } = settings;
  return <details className="loop-capture" onToggle={(event) => {
    if (!event.currentTarget.open) cancel(id);
  }}>
    <summary>Record loop</summary>
    <div className="source-options">
      <label>Input <select aria-label="Loop input" value={source} onChange={(event) =>
        onSettingsChange({ ...settings, source: event.target.value === "mic" ? "mic" : "master" })}>
        <option value="master">SoundThing mix</option>
        <option value="mic">Mic / audio input</option>
      </select></label>
      <label>Length <select aria-label="Loop length" value={bars} onChange={(event) => {
        const choice = { ...settings, bars: Number(event.target.value) };
        if (isBlankLoopSettings(choice)) onSettingsChange(choice);
      }}>
        {loopBarCounts.map((count) => <option key={count} value={count}>
          {count === 0 ? "Manual" : `${count} ${count === 1 ? "bar" : "bars"}`}
        </option>)}
      </select></label>
      <button type="button" className="card-action" disabled={status !== null} onClick={() => void start(id, { source, bars })}>
        {bars ? "Arm loop" : "Start loop recording"}
      </button>
    </div>
    <LoopMidiControl id={id} bindings={bindings} blank />
  </details>;
}

export function OverdubControl({ id, loop, playing, canUndo, source = "otherCards", onSourceChange, onRecord, onUndo }: {
  id: string; loop: boolean; playing: boolean; canUndo: boolean; source?: OverdubSource;
  onSourceChange: (source: OverdubSource) => void; onRecord: () => void; onUndo: () => void;
}) {
  const { status, inputs } = useContext(loopCaptureContext);
  if (!loop && !canUndo && status?.cardId !== id) return null;
  const choices = inputs.filter((input) => input.id !== id);
  const selected = choices.find((input) => source === `card:${input.id}`);
  const inputMissing = source.startsWith("card:") && !selected;

  return <div className="loop-overdub nodrag nopan nowheel">
    {status?.cardId === id ? <ActiveLoopCapture capture={status} /> : <div className="loop-capture-row">
      {loop && <>
        <button type="button" className="card-action" disabled={!playing || status !== null || inputMissing}
          title={inputMissing ? "Choose an overdub input" : playing ? "Record one pass at the next loop start" : "Play the loop to overdub"}
          onClick={onRecord}>Overdub</button>
        <select aria-label="Overdub input" disabled={status !== null} value={source} onChange={(event) => {
          if (isOverdubSource(event.target.value)) onSourceChange(event.target.value);
        }}>
          {inputMissing && <option value={source} disabled>Input removed</option>}
          <option value="otherCards">Other cards</option>
          <option value="mic">Mic / audio input</option>
          {choices.length > 0 && <optgroup label="Choose a card">
            {choices.map((input) => <option key={input.id} value={`card:${input.id}`}>{input.label}</option>)}
          </optgroup>}
        </select>
      </>}
      {canUndo && <button type="button" className="card-action" disabled={status !== null} onClick={onUndo}>
        Undo overdub
      </button>}
    </div>}
  </div>;
}
