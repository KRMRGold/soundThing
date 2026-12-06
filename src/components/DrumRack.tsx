import { useState } from "react";
import { firstPadNote, makePad, maxDrumPads, minimumSlice, normalizeDrumRack, padKeys, padsPerPage, rackPadCount, sliceRack, type DrumRackSettings, type DrumPad, type SliceMode } from "../audio/drumRack";
import { carriesAudio } from "./audioDrop";
import SamplerWaveform from "./SamplerWaveform";
import SilenceControls from "./SilenceControls";
import type { SilenceInsertion } from "../audio/sampleEditing";
import { BpmInput } from "./TempoControls";

const noPlayhead = () => null;
const ignoreRegion = () => {};

export default function DrumRack({ rack, audio, waveform, duration, start, end, page, onPage, onChange, onPlay, onDropSample, onSilence }: {
  rack: DrumRackSettings;
  audio?: AudioBuffer;
  waveform: number[];
  duration: number;
  start: number;
  end: number;
  page: number;
  onPage: (page: number) => void;
  onChange: (value: DrumRackSettings) => void;
  onPlay: (index: number) => void;
  onDropSample: (index: number, transfer: DataTransfer) => void;
  onSilence: (index: number, insertion: SilenceInsertion) => void;
}) {
  const [selected, setSelected] = useState(0);
  const count = rackPadCount(rack);
  const index = Math.min(selected, count - 1);
  const sample = rack.samples?.[index];
  const slice = rack.pads[index];
  const pad = sample ?? slice ?? makePad(start);
  const sliceEnd = slice ? rack.pads[index + 1]?.start ?? end : end;
  const occupied = Math.max(rack.pads.length, ...Object.keys(rack.samples ?? {}).map((slot) => Number(slot) + 1));
  const lastPage = Math.ceil(count / padsPerPage) - 1;
  const currentPage = Math.min(lastPage, page);
  const offset = currentPage * padsPerPage;

  function changeBank(bank: number) {
    const first = bank * padsPerPage;
    if (index < first || index >= first + padsPerPage) setSelected(first);
    onPage(bank);
  }

  function select(slot: number) {
    setSelected(slot);
    onPage(Math.floor(slot / padsPerPage));
  }

  function clamp(slot: number, time: number) {
    if (slot === 0) return start;
    const min = rack.pads[slot - 1].start + minimumSlice;
    const max = Math.max(min, (rack.pads[slot + 1]?.start ?? end) - minimumSlice);
    return Math.max(min, Math.min(max, time));
  }

  function move(slot: number, time: number) {
    if (slot > 0 && rack.pads[slot].start !== time) {
      onChange({ ...rack, pads: rack.pads.map((entry, i) => i === slot ? { ...entry, start: time } : entry) });
    }
  }

  function insert(time: number) {
    if (rack.pads.length >= count || time < start + minimumSlice || time > end - minimumSlice
      || rack.pads.some((entry) => Math.abs(entry.start - time) < minimumSlice)) return;
    const next = normalizeDrumRack({ ...rack, pads: [...rack.pads, makePad(time)] }, start, end);
    const inserted = next.pads.findIndex((entry) => entry.start === time);
    if (inserted >= 0) {
      onChange(next);
      select(inserted);
    }
  }

  function updatePad(changes: Partial<DrumPad>) {
    if (sample) {
      onChange({ ...rack, samples: { ...rack.samples, [index]: { ...sample, ...changes } } });
      return;
    }
    const pads = rack.pads.map((entry, padIndex) => padIndex === index ? { ...entry, ...changes } : entry);
    onChange({ ...rack, pads });
  }

  return (
    <>
      <SamplerWaveform audio={audio} waveform={waveform} duration={duration} sampleStart={slice?.start ?? start} sampleEnd={sliceEnd}
        playing={false} paused={false} readPlayhead={noPlayhead} onRegionChange={ignoreRegion}
        slices={{ starts: rack.pads.map((entry) => entry.start), active: index, onInsert: insert, onSelect: select, onMove: move, clamp }} />
      <div className="pad-navigation nodrag nopan nowheel">
        <label>Pads <select aria-label="Pad count" value={count} onChange={(event) => {
          const padCount = Number(event.target.value);
          onChange({ ...rack, padCount, regions: Math.min(rack.regions, padCount) });
          onPage(Math.min(currentPage, Math.ceil(padCount / padsPerPage) - 1));
        }}>
          {Array.from({ length: maxDrumPads }, (_, i) => i + 1).map((size) => <option key={size} disabled={size < occupied}>{size}</option>)}
        </select></label>
      </div>
      {lastPage > 0 && <div className="pad-overview nodrag nopan nowheel" role="group" aria-label="Pad banks" onKeyDown={(event) => {
        const steps = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
        if (!(event.key in steps)) return;
        const step = steps[event.key as keyof typeof steps];
        const bank = Math.max(0, Math.min(lastPage, currentPage + step));
        event.preventDefault();
        event.stopPropagation();
        changeBank(bank);
        event.currentTarget.querySelectorAll("button")[bank]?.focus();
      }}>
        {Array.from({ length: lastPage + 1 }, (_, bank) => {
          const first = bank * padsPerPage;
          const end = Math.min(count, first + padsPerPage);
          return <button type="button" key={bank} aria-label={`Pads ${first + 1}–${end}`} aria-pressed={bank === currentPage}
            onClick={() => changeBank(bank)}>
            <span className="pad-bank-map" aria-hidden="true">
              {Array.from({ length: padsPerPage }, (_, cell) => {
                const slot = first + cell;
                return <span key={cell} style={{ gridRow: 4 - Math.floor(cell / 4), gridColumn: cell % 4 + 1 }}
                  data-filled={Boolean(rack.samples?.[slot] || rack.pads[slot])}
                  data-unused={slot >= end || undefined} />;
              })}
            </span>
            <span>{first + 1}–{end}</span>
          </button>;
        })}
      </div>}
      <div className="drum-pads nodrag nopan nowheel" role="group" aria-label="Drum pads">
        {padKeys.slice(0, count - offset).map((key, localIndex) => {
          const padIndex = offset + localIndex;
          const loaded = rack.samples?.[padIndex];
          const filled = Boolean(loaded || rack.pads[padIndex]);
          return <button type="button" key={padIndex} style={{ gridRow: 4 - Math.floor(localIndex / 4), gridColumn: localIndex % 4 + 1 }}
            aria-label={`Pad ${padIndex + 1}, MIDI ${firstPadNote + padIndex}, key ${key}`}
            aria-pressed={index === padIndex} data-empty={!filled}
            title={loaded?.name ?? (filled ? `Slice ${padIndex + 1}` : "Drop audio here")}
            onDragOver={(event) => { if (carriesAudio(event.dataTransfer)) { event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = "copy"; } }}
            onDrop={(event) => {
              if (!carriesAudio(event.dataTransfer)) return;
              event.preventDefault(); event.stopPropagation(); select(padIndex); onDropSample(padIndex, event.dataTransfer);
            }}
            onClick={() => { select(padIndex); if (filled) onPlay(padIndex); }}>
            <span>{padIndex + 1}{filled && <small>{loaded?.name ?? "Slice"}</small>}</span><kbd>{key}</kbd>
          </button>;
        })}
      </div>
      <details className="drum-settings nodrag nopan nowheel">
        <summary>Slices &amp; pads</summary>
        <div className="drum-options">
          <label>Slice by <select aria-label="Slice by" value={rack.mode} onChange={(event) => onChange({ ...rack, mode: event.target.value as SliceMode })}>
            <option value="transient">Transients</option><option value="beat">Beats</option>
            <option value="region">Equal regions</option><option value="manual">Manual</option>
          </select></label>
          {rack.mode === "transient" && <label>Sensitivity <input type="range" min={0} max={100} value={rack.sensitivity}
            onChange={(event) => onChange({ ...rack, sensitivity: event.target.valueAsNumber })} /></label>}
          {rack.mode === "beat" && <>
            <label>BPM <BpmInput label="Slice BPM" value={rack.bpm} onChange={(bpm) => { if (bpm !== undefined) onChange({ ...rack, bpm }); }} /></label>
            <label>Beats per slice <select value={rack.beatDivision} onChange={(event) => onChange({ ...rack, beatDivision: Number(event.target.value) })}>
              {[0.25, 0.5, 1, 2, 4].map((beats) => <option key={beats} value={beats}>{beats}</option>)}
            </select></label>
          </>}
          {rack.mode === "region" && <label>Regions <select value={rack.regions} onChange={(event) => onChange({ ...rack, regions: Number(event.target.value) })}>
            {Array.from({ length: count }, (_, i) => <option key={i}>{i + 1}</option>)}
          </select></label>}
          {rack.mode === "manual" ? <button type="button" className="card-action" title="Double-click the waveform or split the selected slice"
            disabled={rack.pads.length >= count || !slice || sliceEnd - slice.start < 2 * minimumSlice}
            onClick={() => { if (slice) insert((slice.start + sliceEnd) / 2); }}>Split pad</button>
            : <button type="button" className="card-action" disabled={rack.mode === "transient" && !audio}
              onClick={() => { onChange(sliceRack(rack, start, end, audio)); setSelected(0); }}>Slice</button>}
        </div>
        <div className="drum-options">
          <label>Pad <select aria-label="Edit pad" value={index} onChange={(event) => select(Number(event.target.value))}>
            {Array.from({ length: count }, (_, padIndex) => <option value={padIndex} key={padIndex}>{padIndex + 1}</option>)}
          </select></label>
          {!sample && slice && <label>Start (s) <input type="number" aria-label="Pad start" step={0.001}
            key={`${index}:${slice.start}`} defaultValue={Number(slice.start.toFixed(6))} disabled={index === 0}
            onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
            onBlur={(event) => {
              const time = event.target.valueAsNumber;
              if (!Number.isFinite(time)) { event.target.value = String(slice.start); return; }
              const next = clamp(index, time);
              event.target.value = String(Number(next.toFixed(6)));
              if (Math.abs(next - slice.start) > 0.000001) move(index, next);
            }} /></label>}
          <label>Choke <select aria-label="Choke group" value={pad.choke} disabled={!sample && !slice} onChange={(event) => updatePad({ choke: Number(event.target.value) })}>
            <option value={0}>Off</option>{[1, 2, 3, 4].map((group) => <option key={group}>{group}</option>)}
          </select></label>
          <button type="button" className="card-action" disabled={!sample && (!slice || index === 0)} onClick={() => {
            if (sample) {
              const samples = { ...rack.samples };
              delete samples[index];
              onChange({ ...rack, samples: Object.keys(samples).length ? samples : undefined });
            } else {
              onChange({ ...rack, pads: rack.pads.filter((_, padIndex) => padIndex !== index) });
              setSelected(index - 1);
            }
          }}>{sample ? "Clear sound" : "Remove slice"}</button>
        </div>
        <label className="drum-level">Pad level <input type="range" min={-60} max={6} value={pad.volumeDb} disabled={!sample && !slice}
          onChange={(event) => updatePad({ volumeDb: event.target.valueAsNumber })} /><output>{pad.volumeDb} dB</output></label>
        {(sample || slice) && <SilenceControls key={index} start={pad.start} end={sample?.end ?? sliceEnd}
          onApply={(insertion) => onSilence(index, insertion)} />}
      </details>
    </>
  );
}
