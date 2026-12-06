import { instrumentRanges, type InstrumentSettings } from "../audio/instrumentSettings";

const pitchNames = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const notes = Array.from({ length: 128 }, (_, note) => `${pitchNames[note % 12]}${Math.floor(note / 12) - 1}`);
const voiceCounts = Array.from({ length: instrumentRanges.polyphony[1] }, (_, index) => index + 1);
const envelopeControls = [
  { key: "attack", label: "Attack", units: "ms", scale: 1000 },
  { key: "decay", label: "Decay", units: "ms", scale: 1000 },
  { key: "sustain", label: "Sustain", units: "%", scale: 100 },
  { key: "release", label: "Release", units: "ms", scale: 1000 },
  { key: "velocitySensitivity", label: "Velocity sensitivity", units: "%", scale: 100 },
] as const;

export default function InstrumentControls({ settings, onChange }: {
  settings: InstrumentSettings;
  onChange: (changes: Partial<InstrumentSettings>) => void;
}) {
  return (
    <div className="instrument-controls nodrag nopan nowheel">
      <div className="instrument-options">
        <label>Root
          <select aria-label="Root note" value={settings.rootNote} onChange={(event) => onChange({ rootNote: Number(event.target.value) })}>
            {notes.map((name, note) => <option key={note} value={note}>{name}</option>)}
          </select>
        </label>
        <label>Voices
          <select aria-label="Polyphony" value={settings.polyphony} onChange={(event) => onChange({ polyphony: Number(event.target.value) })}>
            {voiceCounts.map((count) => <option key={count}>{count}</option>)}
          </select>
        </label>
        <label>Hold
          <select value={settings.hold} onChange={(event) => onChange({ hold: event.target.value === "loop" ? "loop" : "play-through" })}>
            <option value="play-through">Play through</option>
            <option value="loop">Loop held</option>
          </select>
        </label>
      </div>
      <details>
        <summary>Envelope &amp; velocity</summary>
        {envelopeControls.map(({ key, label, units, scale }) => (
          <label className="envelope-control" key={key}>
            <span>{label}</span>
            <input
              type="range"
              min={0}
              max={instrumentRanges[key][1] * scale}
              step={1}
              value={Math.round(settings[key] * scale)}
              aria-label={label}
              aria-valuetext={`${Math.round(settings[key] * scale)} ${units === "ms" ? "milliseconds" : "percent"}`}
              onChange={(event) => onChange({ [key]: event.target.valueAsNumber / scale })}
            />
            <output>{Math.round(settings[key] * scale)}{units}</output>
          </label>
        ))}
      </details>
    </div>
  );
}
