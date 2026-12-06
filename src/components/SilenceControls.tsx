import { useId, useState } from "react";
import { maxSilenceMs, type AudioRegion, type SilenceInsertion } from "../audio/sampleEditing";

export default function SilenceControls({ start, end, parts, readPlayhead, onApply }: {
  start: number;
  end: number;
  parts?: AudioRegion[];
  readPlayhead?: () => number | null;
  onApply: (insertion: SilenceInsertion) => void;
}) {
  const title = useId();
  const [time, setTime] = useState<string | undefined>();
  const [join, setJoin] = useState<number | undefined>();
  const [length, setLength] = useState("50");
  const [smoothEdges, setSmoothEdges] = useState(true);
  const joins = parts && parts.length > 1 ? parts.slice(0, -1) : undefined;
  const afterRegion = joins ? Math.min(join ?? 0, joins.length - 1) : -1;
  const timeValue = time ?? ((start + end) / 2).toFixed(4);
  const at = Number(timeValue);
  const lengthMs = Number(length);
  const valid = Number.isInteger(lengthMs) && lengthMs >= 1 && lengthMs <= maxSilenceMs && (afterRegion >= 0 || (at > start && at < end));

  return <details className="silence-controls nodrag nopan nowheel" aria-labelledby={title}>
    <summary id={title}>Insert silence</summary>
    <div className="source-options">
      {joins && <label>Position <select value={afterRegion} onChange={(event) => setJoin(Number(event.target.value))}>
        <option value={-1}>At a time</option>
        {joins.map((part, index) => <option key={index} value={index}>After region {index + 1} · {part.name}</option>)}
      </select></label>}
      {afterRegion < 0 && <>
        <label>At (s) <input type="number" min={start} max={end} step="any" value={timeValue}
          onChange={(event) => setTime(event.target.value)} /></label>
        {readPlayhead && <button type="button" className="card-action" onClick={() => {
          const position = readPlayhead();
          if (position !== null && position > start && position < end) setTime(position.toFixed(4));
        }}>Use playhead</button>}
      </>}
      <label>Gap (ms) <input type="number" min="1" max={maxSilenceMs} value={length}
        onChange={(event) => setLength(event.target.value)} /></label>
      <label className="smooth-edges"><input type="checkbox" checked={smoothEdges}
        onChange={(event) => setSmoothEdges(event.target.checked)} /> Smooth cut</label>
      <button type="button" className="card-action" disabled={!valid} onClick={() =>
        onApply(afterRegion >= 0 ? { lengthMs, smoothEdges, afterRegion } : { lengthMs, smoothEdges, at })}>Insert gap</button>
    </div>
  </details>;
}
