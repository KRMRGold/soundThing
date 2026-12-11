import { useId, useState } from "react";
import { maxSilenceMs, type AudioRegion, type SilenceEdit } from "../audio/sampleEditing";

export default function SilenceControls({ start, end, duration = end, parts, readPlayhead, onApply, pad = false }: {
  start: number;
  end: number;
  duration?: number;
  parts?: AudioRegion[];
  readPlayhead?: () => number | null;
  onApply: (edit: SilenceEdit) => void;
  pad?: boolean;
}) {
  const title = useId();
  const [time, setTime] = useState<string | undefined>();
  const [position, setPosition] = useState<string>();
  const [length, setLength] = useState("50");
  const [smoothEdges, setSmoothEdges] = useState(true);
  const gapStart = pad ? start : 0;
  const gapEnd = pad ? end : duration;
  const trimmed = !pad && (start > 0 || end < duration);
  const joins = parts?.slice(0, -1) ?? [];
  const positions = [
    { value: "-1", label: "At a time" },
    ...(trimmed ? [{ value: "before", label: "Before selection" }, { value: "after", label: "After selection" }] : []),
    ...joins.map((part, index) => ({ value: String(index), label: `After region ${index + 1} · ${part.name}` })),
  ];
  const mode = positions.some(({ value }) => value === position) ? position! : joins.length ? "0" : trimmed ? "after" : "-1";
  const afterRegion = Number(mode);
  const timeValue = time ?? ((start + end) / 2).toFixed(4);
  const at = mode === "before" ? start : mode === "after" ? end : timeValue === "" ? NaN : Number(timeValue);
  const lengthMs = Number(length);
  const valid = Number.isInteger(lengthMs) && lengthMs >= 1 && lengthMs <= maxSilenceMs && (afterRegion >= 0 || (at >= gapStart && at <= gapEnd));

  return <details className="silence-controls nodrag nopan nowheel" aria-labelledby={title}>
    <summary id={title}>Silence</summary>
    <div className="source-options">
      <button type="button" className="card-action" disabled={end <= start}
        onClick={() => onApply({ silenceSelection: true, smoothEdges })}>{pad ? "Silence pad" : "Silence selection"}</button>
      <label className="smooth-edges"><input type="checkbox" checked={smoothEdges}
        onChange={(event) => setSmoothEdges(event.target.checked)} /> Smooth edges</label>
    </div>
    <details className="silence-gap">
      <summary>Add a gap</summary>
      <div className="source-options">
      {positions.length > 1 && <label>Position <select value={mode} onChange={(event) => setPosition(event.target.value)}>
        {positions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select></label>}
      {mode === "-1" && <>
        <label>At (s) <input type="number" min={gapStart} max={gapEnd} step="any" value={timeValue}
          onChange={(event) => setTime(event.target.value)} /></label>
        {readPlayhead && <button type="button" className="card-action" onClick={() => {
          const position = readPlayhead();
          if (position !== null && position >= gapStart && position <= gapEnd) setTime(position.toFixed(4));
        }}>Use playhead</button>}
      </>}
      <label>Gap (ms) <input type="number" min="1" max={maxSilenceMs} value={length}
        onChange={(event) => setLength(event.target.value)} /></label>
      <button type="button" className="card-action" disabled={!valid} onClick={() =>
        onApply(afterRegion >= 0 ? { lengthMs, smoothEdges, afterRegion } : { lengthMs, smoothEdges, at })}>Insert gap</button>
      </div>
    </details>
  </details>;
}
