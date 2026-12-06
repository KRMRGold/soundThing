import { useEffect, useRef, useState } from "react";
import { isBpm, maxBpm, minBpm, type Quantize, type SampleTempo } from "../audio/tempo";

export function BpmInput({ label, value, onChange, optional = false, disabled = false }: {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
  optional?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(value?.toString() ?? "");
  useEffect(() => { setDraft(value?.toString() ?? ""); }, [value]);

  return <input
    aria-label={label}
    type="number"
    min={minBpm}
    max={maxBpm}
    step="0.01"
    value={draft}
    disabled={disabled}
    onChange={(event) => setDraft(event.target.value)}
    onBlur={(event) => {
      const next = event.target.valueAsNumber;
      if (event.target.value === "" && optional) onChange(undefined);
      else if (isBpm(next)) onChange(next);
      else setDraft(value?.toString() ?? "");
    }}
    onKeyDown={(event) => {
      if (event.key === "Enter") event.currentTarget.blur();
    }}
  />;
}

export default function TempoControls({ tempo, masterBpm, loop, rate, onChange }: {
  tempo?: SampleTempo;
  masterBpm: number;
  loop: boolean;
  rate: number;
  onChange: (tempo: SampleTempo | undefined) => void;
}) {
  const lastTap = useRef<number | null>(null);
  const intervals = useRef<number[]>([]);
  const follows = loop && tempo?.sync === "repitch";
  const effective = tempo ? (follows ? masterBpm : tempo.originalBpm * rate) : undefined;
  const format = (bpm: number) => Number(bpm.toFixed(2));

  function updateBpm(bpm: number | undefined) {
    onChange(bpm === undefined ? undefined : { sync: "off", quantize: "none", ...tempo, originalBpm: bpm });
  }

  function tap() {
    const now = performance.now();
    const interval = lastTap.current === null ? 0 : now - lastTap.current;
    lastTap.current = now;
    if (interval < 60_000 / maxBpm || interval > 60_000 / minBpm) {
      intervals.current = [];
      return;
    }
    intervals.current = [...intervals.current.slice(-3), interval];
    const average = intervals.current.reduce((sum, value) => sum + value, 0) / intervals.current.length;
    updateBpm(format(60_000 / average));
  }

  return (
    <details className="sample-tempo nodrag nopan nowheel">
      <summary>{tempo && effective !== undefined ? (
        <><span>Original {format(tempo.originalBpm)} BPM</span><span>{follows ? "Repitch" : "Sync off"}</span><span>Effective {format(effective)} BPM</span></>
      ) : "Tempo"}</summary>
      <div className="tempo-options">
        <label>Original BPM <BpmInput label="Original BPM" value={tempo?.originalBpm} onChange={updateBpm} optional /></label>
        <button type="button" className="card-action" onClick={tap}>Tap</button>
        <label>Sync <select aria-label="Tempo sync" value={tempo?.sync ?? "off"} disabled={!tempo || !loop}
          onChange={(event) => { if (tempo) onChange({ ...tempo, sync: event.target.value === "repitch" ? "repitch" : "off" }); }}>
          <option value="off">Off</option>
          <option value="repitch">Repitch</option>
        </select></label>
        <label>Start <select aria-label="Quantized start" value={tempo?.quantize ?? "none"} disabled={!follows}
          onChange={(event) => { if (tempo) onChange({ ...tempo, quantize: event.target.value as Quantize }); }}>
          <option value="none">Now</option>
          <option value="beat">Beat</option>
          <option value="bar">Bar</option>
        </select></label>
      </div>
    </details>
  );
}
