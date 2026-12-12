import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { makePad, maxDrumBanks, maxDrumPads, midiNoteForPad, minimumSlice, normalizeDrumRack, padForMidiNote, padKeys, padsPerPage,
  padUsesGate, rackPadCount, sliceRack, type DrumRackSettings, type DrumPad, type PadTriggerMode, type SliceMode } from "../audio/drumRack";
import { getDecodedAudio, readPlayingPads, subscribeToNoteActivity } from "../audio/engine";
import { defaultPadEnvelope, maxTransposeSemitones } from "../audio/instrumentSettings";
import { midiNoteName, useNoteInputFeedback } from "../audio/noteInputFeedback";
import { carriesAudio, dragCardAudio } from "./audioDrop";
import CardKnob from "./CardKnob";
import EnvelopeControls from "./EnvelopeControls";
import FadeControls from "./FadeControls";
import SamplerWaveform from "./SamplerWaveform";
import SilenceControls from "./SilenceControls";
import type { SilenceEdit } from "../audio/sampleEditing";
import { BpmInput } from "./TempoControls";

const noPlayhead = () => null;
const ignoreRegion = () => {};
const noPeaks: number[] = [];

export default function DrumRack({ id, rack, audio, waveform, duration, start, end, page, onPage, onChange, onPlay, onDropSample, onAudioEdit, level }: {
  id: string;
  rack: DrumRackSettings;
  audio?: AudioBuffer;
  waveform: number[];
  duration: number;
  start: number;
  end: number;
  page: number;
  onPage: (page: number) => void;
  onChange: (value: DrumRackSettings) => void;
  onPlay: (index: number) => Promise<(() => void) | undefined>;
  onDropSample: (index: number, transfer: DataTransfer) => void;
  onAudioEdit: (index: number, edit: SilenceEdit | "reverse") => void;
  level: ReactNode;
}) {
  const [selected, setSelected] = useState(0);
  const [showSlices, setShowSlices] = useState(false);
  const [dropTarget, setDropTarget] = useState<number>();
  const pointerNotes = useRef(new Map<number, { release?: () => void }>());
  const { held, last } = useNoteInputFeedback(id);
  const subscribe = useCallback((listener: () => void) => subscribeToNoteActivity(id, listener), [id]);
  const readPads = useCallback(() => readPlayingPads(id), [id]);
  const activity = useSyncExternalStore(subscribe, readPads);
  const playing = new Set(activity ? activity.split(",").map(Number) : []);
  const count = rackPadCount(rack);
  const index = Math.min(selected, count - 1);
  const sample = rack.samples?.[index];
  const slice = rack.pads[index];
  const pad = sample ?? slice ?? makePad(start);
  const sliceEnd = slice ? rack.pads[index + 1]?.start ?? end : end;
  const playingSlices = [...playing].flatMap((slot) => rack.pads[slot] && !rack.samples?.[slot]
    ? [{ index: slot, sampleStart: rack.pads[slot].start, sampleEnd: rack.pads[slot + 1]?.start ?? end }] : []);
  const previewIndex = [...playing].reverse().find((slot) => rack.samples?.[slot]) ?? index;
  const preview = rack.samples?.[previewIndex];
  const previewAudio = preview && getDecodedAudio(preview.sourceId);
  const previewVisible = Boolean(previewAudio && !showSlices && playingSlices.length === 0);
  const occupied = Math.max(rack.pads.length, ...Object.keys(rack.samples ?? {}).map((slot) => Number(slot) + 1));
  const bankCount = count / padsPerPage;
  const lastPage = bankCount - 1;
  const currentPage = Math.min(lastPage, page);
  const offset = currentPage * padsPerPage;
  const rackMode = rack.triggerMode ?? "trigger";
  const canAddSlice = rack.pads.length < maxDrumPads;

  function changeBank(bank: number) {
    const first = bank * padsPerPage;
    if (index < first || index >= first + padsPerPage) setSelected(first);
    onPage(bank);
  }

  function select(slot: number) {
    setSelected(slot);
    onPage(Math.floor(slot / padsPerPage));
  }

  function selectPad(slot: number) {
    setShowSlices(false);
    select(slot);
  }

  function resizeBanks(banks: number) {
    onChange({ ...rack, padCount: banks * padsPerPage });
    changeBank(Math.min(currentPage, banks - 1));
  }

  function clamp(slot: number, time: number) {
    const min = slot === 0 ? 0 : rack.pads[slot - 1].start + minimumSlice;
    const max = Math.max(min, (rack.pads[slot + 1]?.start ?? end) - minimumSlice);
    return Math.max(min, Math.min(max, time));
  }

  function move(slot: number, time: number) {
    if (rack.pads[slot].start !== time) {
      onChange({ ...rack, pads: rack.pads.map((entry, i) => i === slot ? { ...entry, start: time } : entry) });
    }
  }

  function insert(time: number) {
    if (!canAddSlice || time < 0 || time > end - minimumSlice
      || rack.pads.some((entry) => Math.abs(entry.start - time) < minimumSlice)) return;
    const next = normalizeDrumRack({ ...rack, pads: [...rack.pads, makePad(time)] }, start, end);
    const inserted = next.pads.findIndex((entry) => entry.start === time);
    if (inserted < 0) return;
    onChange(next);
    select(inserted);
  }

  function releasePad(pointer: number) {
    const press = pointerNotes.current.get(pointer);
    pointerNotes.current.delete(pointer);
    press?.release?.();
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
      <div hidden={previewVisible}>
      <SamplerWaveform audio={audio} waveform={waveform} duration={duration} sampleStart={slice?.start ?? start} sampleEnd={sliceEnd}
        fades={sample ? undefined : slice} onDragRegion={slice && !sample ? (transfer) => dragCardAudio(transfer, id, index) : undefined}
        playing={false} paused={false} readPlayhead={noPlayhead} onRegionChange={ignoreRegion}
        activeSlices={playingSlices}
        viewSwitch={previewAudio && showSlices ? { label: `Pad ${previewIndex + 1}`, onClick: () => setShowSlices(false) } : undefined}
        slices={{ starts: rack.pads.map((entry) => entry.start), end, active: slice && !sample ? index : -1,
          onInsert: canAddSlice ? insert : undefined, onSelect: select, onMove: move, clamp }} />
      </div>
      {preview && previewAudio && <div hidden={!previewVisible}>
        <SamplerWaveform key={`${previewIndex}:${preview.sourceId}`} audio={previewAudio} duration={previewAudio.duration} waveform={noPeaks}
          sampleStart={preview.start} sampleEnd={Math.min(preview.end, previewAudio.duration)} fades={preview}
          onDragRegion={(transfer) => dragCardAudio(transfer, id, previewIndex)} readOnly
          active={playing.has(previewIndex)} viewSwitch={{ label: "Slices", onClick: () => setShowSlices(true) }}
          playing={false} paused={false} readPlayhead={noPlayhead} onRegionChange={ignoreRegion} />
      </div>}
      <div className="pad-navigation nodrag nopan nowheel">
        <label>Banks <select aria-label="Banks" value={bankCount} onChange={(event) => resizeBanks(Number(event.target.value))}>
          {Array.from({ length: maxDrumBanks }, (_, index) => index + 1).map((banks) => <option key={banks} value={banks}
            disabled={banks * padsPerPage < occupied}>{banks}</option>)}
        </select></label>
        <label>Default <select aria-label="Rack trigger mode" value={rackMode}
          onChange={(event) => onChange({ ...rack, triggerMode: event.currentTarget.value as PadTriggerMode })}>
          <option value="trigger">Trigger</option><option value="gate">Gate</option>
        </select></label>
        <output aria-label="Last pad note" className="note-readout">{last
          ? `Pad ${padForMidiNote(last.note) + 1} · ${last.key ?? midiNoteName(last.note)} · MIDI ${last.note}`
          : `Pad ${index + 1} · ${padKeys[index % padsPerPage]} · MIDI ${midiNoteForPad(index)}`}</output>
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
          const end = first + padsPerPage;
          return <button type="button" key={bank} aria-label={`Pads ${first + 1}–${end}`} aria-pressed={bank === currentPage}
            onClick={() => changeBank(bank)}
            onDragEnter={(event) => { if (carriesAudio(event.dataTransfer)) changeBank(bank); }}
            onDragOver={(event) => { if (carriesAudio(event.dataTransfer)) { event.preventDefault(); event.stopPropagation(); } }}
            onDrop={(event) => { if (carriesAudio(event.dataTransfer)) { event.preventDefault(); event.stopPropagation(); } }}>
            <span className="pad-bank-map" aria-hidden="true">
              {Array.from({ length: padsPerPage }, (_, cell) => {
                const slot = first + cell;
                return <span key={cell} style={{ gridRow: 4 - Math.floor(cell / 4), gridColumn: cell % 4 + 1 }}
                  data-filled={Boolean(rack.samples?.[slot] || rack.pads[slot])} data-playing={playing.has(slot) || undefined} />;
              })}
            </span>
            <span>{first + 1}–{end}</span>
          </button>;
        })}
      </div>}
      <div className="drum-pads nodrag nopan nowheel" role="group" aria-label="Drum pads">
        {padKeys.map((key, localIndex) => {
          const padIndex = offset + localIndex;
          const loaded = rack.samples?.[padIndex];
          const slot = loaded ?? rack.pads[padIndex];
          const filled = Boolean(slot);
          const gate = filled && padUsesGate(rack, slot);
          const note = midiNoteForPad(padIndex);
          return <button type="button" key={padIndex} style={{ gridRow: 4 - Math.floor(localIndex / 4), gridColumn: localIndex % 4 + 1 }}
            aria-label={`Pad ${padIndex + 1}, MIDI ${note}, key ${key}`}
            aria-pressed={index === padIndex} data-empty={!filled} data-playing={playing.has(padIndex) || undefined}
            data-held={held.includes(note) || undefined} data-drop-target={dropTarget === padIndex || undefined}
            title={loaded?.name ?? (filled ? `Slice ${padIndex + 1}` : "Drop audio here")}
            onDragEnter={(event) => { if (carriesAudio(event.dataTransfer)) setDropTarget(padIndex); }}
            onDragLeave={(event) => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                setDropTarget((current) => current === padIndex ? undefined : current);
              }
            }}
            onDragOver={(event) => { if (carriesAudio(event.dataTransfer)) { event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = "copy"; } }}
            onDrop={(event) => {
              if (!carriesAudio(event.dataTransfer)) return;
              event.preventDefault(); event.stopPropagation(); setDropTarget(undefined); selectPad(padIndex); onDropSample(padIndex, event.dataTransfer);
            }}
            onPointerDown={(event) => {
              if (event.button !== 0 || !gate) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              selectPad(padIndex);
              const pointer = event.pointerId;
              const press: { release?: () => void } = {};
              pointerNotes.current.set(pointer, press);
              void onPlay(padIndex).then((release) => {
                if (pointerNotes.current.get(pointer) === press) press.release = release;
                else release?.();
              });
            }} onPointerUp={(event) => releasePad(event.pointerId)}
            onLostPointerCapture={(event) => releasePad(event.pointerId)}
            onClick={(event) => {
              selectPad(padIndex);
              if (filled && (!gate || event.detail === 0)) void onPlay(padIndex).then((release) => {
                if (release) window.setTimeout(release, 150);
              });
            }}>
            <span>{padIndex + 1}{filled && <small>{loaded?.name ?? "Slice"}</small>}</span><kbd>{key}</kbd>
          </button>;
        })}
      </div>
      <div className="card-performance rack-performance">
      <div className="card-details rack-details">
      {(sample || slice) && <details className="pad-sound nodrag nopan nowheel">
        <summary>Pad {index + 1} sound</summary>
        <div className="sample-trim pad-fades" role="group" aria-label="Pad fades and pitch">
          <FadeControls fades={pad} length={(sample?.end ?? sliceEnd) - pad.start} onChange={updatePad} />
          <CardKnob label="Pad pitch" min={-maxTransposeSemitones} max={maxTransposeSemitones} step={1} value={pad.tune ?? 0}
            display={(value) => `${value > 0 ? "+" : ""}${value} st`} onChange={(tune) => updatePad({ tune })} />
        </div>
        <button type="button" className="card-action reverse-pad" onClick={() => onAudioEdit(index, "reverse")}>Reverse pad</button>
        <label className="pad-gate">Trigger mode <select aria-label="Pad trigger mode" value={pad.gate === undefined ? "inherit" : pad.gate ? "gate" : "trigger"}
          onChange={(event) => updatePad({ gate: event.currentTarget.value === "inherit" ? undefined : event.currentTarget.value === "gate" })}>
          <option value="inherit">Rack default · {rackMode === "gate" ? "Gate" : "Trigger"}</option>
          <option value="trigger">Trigger · Play through</option><option value="gate">Gate · Release on key up</option>
        </select></label>
        <EnvelopeControls settings={pad.envelope ?? defaultPadEnvelope} prefix="Pad"
          onChange={(changes) => updatePad({ envelope: { ...(pad.envelope ?? defaultPadEnvelope), ...changes } })} />
      </details>}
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
            {Array.from({ length: maxDrumPads }, (_, i) => <option key={i}>{i + 1}</option>)}
          </select></label>}
          {rack.mode === "manual" ? <button type="button" className="card-action" title="Double-click the waveform or split the selected slice"
            disabled={!canAddSlice || !slice || sliceEnd - slice.start < 2 * minimumSlice}
            onClick={() => { if (slice) insert((slice.start + sliceEnd) / 2); }}>Split pad</button>
            : <button type="button" className="card-action" disabled={rack.mode === "transient" && !audio}
              onClick={() => { onChange(sliceRack(rack, start, end, audio)); setSelected(0); }}>Slice</button>}
        </div>
        <div className="drum-options">
          <label>Pad <select aria-label="Edit pad" value={index} onChange={(event) => selectPad(Number(event.target.value))}>
            {Array.from({ length: count }, (_, padIndex) => <option value={padIndex} key={padIndex}>{padIndex + 1}</option>)}
          </select></label>
          {!sample && slice && <label>Start (s) <input type="number" aria-label="Pad start" step={0.001}
            key={`${index}:${slice.start}`} defaultValue={Number(slice.start.toFixed(6))}
            onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
            onBlur={(event) => {
              const time = event.target.valueAsNumber;
              if (!Number.isFinite(time)) { event.target.value = String(slice.start); return; }
              const next = clamp(index, time);
              event.target.value = String(Number(next.toFixed(6)));
              if (Math.abs(next - slice.start) > 0.000001) move(index, next);
            }} /></label>}
          <label>Mute group <select aria-label="Mute group" aria-description="Pads in the same group stop each other."
            value={pad.choke} disabled={!sample && !slice} onChange={(event) => updatePad({ choke: Number(event.target.value) })}>
            <option value={0}>None</option>{[1, 2, 3, 4].map((group) => <option value={group} key={group}>Group {group}</option>)}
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
        <p className="pad-group-help">Pads in the same group stop each other.</p>
        <label className="drum-level">Pad level <input type="range" min={-60} max={6} value={pad.volumeDb} disabled={!sample && !slice}
          onChange={(event) => updatePad({ volumeDb: event.target.valueAsNumber })} /><output>{pad.volumeDb} dB</output></label>
        {(sample || slice) && <SilenceControls key={index} pad start={pad.start} end={sample?.end ?? sliceEnd}
          onApply={(edit) => onAudioEdit(index, edit)} />}
      </details>
      </div>
      {level}
      </div>
    </>
  );
}
