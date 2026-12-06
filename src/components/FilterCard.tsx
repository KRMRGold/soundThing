import { Handle, Position, useReactFlow } from "@xyflow/react";
import { filterTypes, maxCutoff, maxResonance, minCutoff, type FilterSettings } from "../audio/routing";

const labels = { lowpass: "Low-pass", highpass: "High-pass", bandpass: "Band-pass" };

export default function FilterCard({ id, name, settings, onChange }: {
  id: string;
  name: string;
  settings: FilterSettings;
  onChange: (changes: Partial<FilterSettings>) => void;
}) {
  const { deleteElements } = useReactFlow();
  const frequency = `${settings.cutoff.toLocaleString()} Hz`;
  return <article className="sound-thing filter-card" aria-label={name}>
    <Handle type="target" position={Position.Left} id="audio-in" className="audio-port"
      aria-label={`Audio input for ${name}`} title={`Audio input for ${name}`} />
    <div className="sound-thing-top">
      <span className="object-mark" aria-hidden="true">F</span>
      <div className="sound-thing-heading"><strong>{name}</strong><small>To master</small></div>
      <button type="button" className="card-action nodrag nopan nowheel" aria-pressed={settings.bypass}
        onClick={() => onChange({ bypass: !settings.bypass })}>Bypass</button>
      <button type="button" className="icon-button delete-card nodrag nopan nowheel" title="Delete card" aria-label="Delete card"
        onClick={() => void deleteElements({ nodes: [{ id }] })}>×</button>
    </div>
    <label className="filter-type nodrag nopan nowheel">Type
      <select aria-label="Filter type" value={settings.type} onChange={(event) =>
        onChange({ type: event.target.value as FilterSettings["type"] })}>
        {filterTypes.map((type) => <option key={type} value={type}>{labels[type]}</option>)}
      </select>
    </label>
    <div className="filter-setting nodrag nopan nowheel">
      <label htmlFor={`cutoff-${id}`}>Cutoff</label>
      <input id={`cutoff-${id}`} type="range" min="0" max="3" step="0.001"
        aria-valuetext={frequency} value={Math.log10(settings.cutoff / minCutoff)} onChange={(event) =>
          onChange({ cutoff: Math.min(maxCutoff, Math.round(minCutoff * 10 ** event.target.valueAsNumber)) })} />
      <output aria-hidden="true">{frequency}</output>
    </div>
    <div className="filter-setting nodrag nopan nowheel">
      <label htmlFor={`resonance-${id}`}>Resonance</label>
      <input id={`resonance-${id}`} type="range" min="0.1" max={maxResonance} step="0.1"
        value={settings.resonance} onChange={(event) => onChange({ resonance: event.target.valueAsNumber })} />
      <output aria-hidden="true">{settings.resonance.toFixed(1)}</output>
    </div>
  </article>;
}
