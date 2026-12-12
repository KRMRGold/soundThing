import {
  applyNodeChanges,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  SelectionMode,
  ReactFlowProvider,
  useReactFlow,
  useUpdateNodeInternals,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import {
  describeAudio,
  disposeAudioEngine,
  getDecodedAudio,
  getFreeLoopPlaybackRate,
  getSoundThingPlayhead,
  hasAudioInUse,
  normalizePlaybackSettings,
  pauseSoundThing,
  playSoundThing,
  prepareAudioSource,
  readBeatAlignment,
  readInstrumentPlaying,
  releaseAudioSources,
  resumeAudioEngine,
  retainAudioSource,
  setMasterTempo,
  stopDrumRack,
  stopSoundThing,
  subscribeToNoteActivity,
  swapLoopAudio,
  synchronizeLinkedLoop,
  triggerDrumPad,
  updateSoundThingBeatOffset,
  updateSoundThingSettings,
  type PlaybackSettings,
  type PreparedAudioSource,
} from "./audio/engine";
import { largeAudioSize } from "./audio/importSize";
import { maxPlaybackRate, minPlaybackRate, normalizeSampleFades, type SampleFades } from "./audio/playback";
import { prepareLoopBuffer } from "./audio/loopBuffer";
import { maxOverdubs, renderOverdub, type OverdubSource, type OverdubVersion } from "./audio/overdub";
import { allLoopMidiActions, loopMidiActions, midiTriggerKey, recordMidiActions, type LoopMidiAction, type LoopMidiBindings, type MidiTrigger } from "./audio/loopMidi";
import { defaultBlankLoop, type BlankLoopSettings } from "./audio/loopRecordingSettings";
import { configureCardMixer } from "./audio/cardMixer";
import { defaultFilter, type FilterSettings, type RoutingGraph, type StoredFilter } from "./audio/routing";
import { appendCard, constrainCardMoves, defaultCardWidth, separateMeasuredCards } from "./cardLayout";
import { EditHistory, type HistoryDirection } from "./editHistory";
import { defaultInstrument, normalizeInstrumentSettings, type InstrumentSettings } from "./audio/instrumentSettings";
import { normalizeDrumRack, padsPerPage, padVoiceSettings, rackPadCount, sliceRack, type DrumRackSettings } from "./audio/drumRack";
import { createSilence, encodeWave, generateWave, joinWithSilence, maxParts, rebaseAudioParts, renderAudioRange, renderParts,
  renderSilencedAudio, splitSequenceForSilence, type AudioEdit, type AudioRegion, type WaveShape } from "./audio/sampleEditing";
import { useInstrumentPlayer } from "./audio/useInstrumentPlayer";
import { useMidiInput } from "./audio/useMidiInput";
import { defaultBpm, playbackBpmsMatch, type SampleTempo } from "./audio/tempo";
import InstrumentControls from "./components/InstrumentControls";
import DrumRack from "./components/DrumRack";
import EmptySound from "./components/EmptySound";
import CardKnob from "./components/CardKnob";
import FadeControls from "./components/FadeControls";
import { OverdubControl } from "./components/LoopCaptureControl";
import LoopMidiControl, { loopMidiContext } from "./components/LoopMidiControl";
import { loopCaptureContext } from "./components/loopCaptureContext";
import { useLoopCapture } from "./components/useLoopCapture";
import type { LoopTake } from "./audio/loopCapture";
import FilterCard from "./components/FilterCard";
import MasterMeter from "./components/MasterMeter";
import RecordingControl from "./components/RecordingControl";
import SilenceControls from "./components/SilenceControls";
import { cardAudioType, carriesAudio, dragCardAudio, readDraggedPad } from "./components/audioDrop";
import TempoControls, { BeatOffsetControl, BpmInput, PlaybackTempoControl, type BeatReference } from "./components/TempoControls";
import SamplerWaveform from "./components/SamplerWaveform";
import StorageStatus from "./components/StorageStatus";
import {
  backfillSourceHashes,
  deleteUnusedAudioSources,
  hashAudioBytes,
  listUnusedAudioSources,
  loadAudioSources,
  loadWorkspaces,
  normalizeStoredSoundThing,
  replaceWorkspace,
  saveWorkspace,
  storeAudioSource,
  type AudioSourceRecord,
  type StoredSoundThing,
  type WorkspaceSnapshot,
} from "./storage/workspace";
import { createProjectFile, readProjectFile } from "./storage/projectFile";
import { openWorkspaceAccess } from "./storage/workspaceAccess";
import { referencedSourceIds, remapSources } from "./storage/sourceReferences";

type SoundThingData = PlaybackSettings & {
  sourceId: string;
  sourceName: string;
  duration: number;
  waveform: number[];
  playing: boolean;
  paused: boolean;
  instrument?: InstrumentSettings;
  rack?: DrumRackSettings;
  tempo?: SampleTempo;
  parts?: AudioRegion[];
  overdubs?: OverdubVersion[];
  overdubSource?: OverdubSource;
  midiBindings?: LoopMidiBindings;
  loopRecording?: BlankLoopSettings;
  filter?: FilterSettings;
  outputFilterId?: string;
  padPage?: number;
  onPlay: (id: string, sourceId: string, settings: PlaybackSettings, tempo?: SampleTempo) => void;
  onPause: (id: string) => void;
  onStop: (id: string) => void;
  onUndoOverdub: (id: string) => void;
  onOverdub: (id: string) => void;
  onOverdubSource: (id: string, source: OverdubSource) => void;
  onLoopRecordingChange: (id: string, settings: BlankLoopSettings) => void;
  onDuplicate: (id: string) => void;
  onCreateInstrument: (id: string) => void;
  onCreateRack: (id: string) => void;
  onRackChange: (id: string, rack: DrumRackSettings) => void;
  onPadPlay: (id: string, index: number) => Promise<(() => void) | undefined>;
  onPadPage: (id: string, page: number) => void;
  onAudioDrop: (transfer: DataTransfer, id?: string, pad?: number) => void;
  onLoadFile: (id: string, file: File) => void;
  onGenerate: (id: string, shape: WaveShape, drawing: Float32Array, seconds: number, frequency: number) => void;
  onPartsChange: (id: string, parts: AudioRegion[]) => void;
  onAudioEdit: (id: string, edit: AudioEdit, slot?: number) => void;
  onArm: (id: string) => void;
  onInstrumentChange: (id: string, settings: Partial<InstrumentSettings>) => void;
  onPianoError: (message: string) => void;
  onTempoChange: (id: string, tempo: SampleTempo | undefined) => void;
  onSettingsChange: (id: string, settings: Partial<PlaybackSettings>) => void;
  onFilterChange: (id: string, settings: Partial<FilterSettings>) => void;
};

type SoundThingNode = Node<SoundThingData, "soundThing">;
type CanvasEdit = { nodes: SoundThingNode[]; bpm: number };

const playbackFields = ["playbackRate", "volumeDb", "loop", "sampleStart", "sampleEnd", "loopStart", "loopEnd", "fadeIn", "fadeOut"] as const;

function changedPlayback(current: PlaybackSettings, next: PlaybackSettings): Partial<PlaybackSettings> {
  return Object.fromEntries(playbackFields.filter((key) => current[key] !== next[key]).map((key) => [key, next[key]]));
}

function sameTempoClock(previous?: SampleTempo, next?: SampleTempo) {
  return previous?.originalBpm === next?.originalBpm && previous?.sync === next?.sync
    && previous?.quantize === next?.quantize && previous?.phaseBeat === next?.phaseBeat;
}

function sampleLoopTempo(data?: SoundThingData): SampleTempo | undefined {
  if (data?.sourceId && data.loop && !data.instrument && !data.rack) return data.tempo;
}

function runningLoopTempo(data?: SoundThingData): SampleTempo | undefined {
  return data?.playing ? sampleLoopTempo(data) : undefined;
}

function loopPlaybackBpm(data: SoundThingData, tempo: SampleTempo, masterBpm: number) {
  return tempo.sync === "repitch" ? masterBpm : tempo.originalBpm * data.playbackRate;
}

function changedLoopTiming(previous: SoundThingData | undefined, next: SoundThingData) {
  return !previous?.playing || previous.sourceId !== next.sourceId || previous.sampleStart !== next.sampleStart
    || previous.sampleEnd !== next.sampleEnd || previous.playbackRate !== next.playbackRate
    || !sameTempoClock(previous.tempo, next.tempo) || previous.tempo?.offsetBeats !== next.tempo?.offsetBeats;
}

function reconcileLinkedLoops(previous: SoundThingNode[], next: SoundThingNode[], masterBpm: number, masterChanged: boolean) {
  const toSync: string[] = [];
  if (!next.some(({ data }) => data.tempo?.linkReferenceId)) return { nodes: next, toSync };

  const cards = new Map(next.map((node) => [node.id, node.data]));
  const before = new Map(previous.map((node) => [node.id, node.data]));
  const paired = new Set<string>();
  const nodes = next.map((node) => {
    const { id, data } = node;
    const referenceId = data.tempo?.linkReferenceId;
    if (!referenceId || !data.tempo) return node;
    const { linkReferenceId: _removed, ...independentTempo } = data.tempo;
    const heldRate = data.playing ? getFreeLoopPlaybackRate(id) ?? data.playbackRate : data.playbackRate;
    const unlink = () => ({ ...node, data: { ...data, playbackRate: heldRate, tempo: independentTempo } });
    const reference = cards.get(referenceId);
    const referenceTempo = sampleLoopTempo(reference);
    if (!sampleLoopTempo(data) || data.tempo.sync !== "off" || !reference || !referenceTempo || referenceTempo.linkReferenceId
      || id === referenceId || paired.has(id) || paired.has(referenceId)) return unlink();
    const playbackRate = reference.playing ? loopPlaybackBpm(reference, referenceTempo, masterBpm) / data.tempo.originalBpm : heldRate;
    if (playbackRate < minPlaybackRate || playbackRate > maxPlaybackRate) return unlink();
    paired.add(id);
    paired.add(referenceId);
    const old = before.get(id);
    if (data.playing && reference.playing && (old?.tempo?.linkReferenceId !== referenceId || changedLoopTiming(old, data)
      || changedLoopTiming(before.get(referenceId), reference) || (masterChanged && referenceTempo.sync === "repitch"))) toSync.push(id);
    return playbackRate === data.playbackRate ? node : { ...node, data: { ...data, playbackRate } };
  });
  return { nodes, toSync };
}
const instrumentRouting = createContext<{ armedId: string | null; receiverId?: string; midiInput: boolean }>({
  armedId: null, midiInput: false,
});
const tempoPanel = createContext<{ masterBpm: number; references: readonly BeatReference[]; labels: ReadonlyMap<string, string>;
  pairs: ReadonlySet<string>; align: (targetId: string, referenceId: string) => void;
  link: (targetId: string, referenceId: string) => void; unlink: (targetId: string) => void }>({
  masterBpm: defaultBpm, references: [], labels: new Map(), pairs: new Set(), align: () => {}, link: () => {}, unlink: () => {},
});
const noFilters: StoredFilter[] = [];
const routingControls = createContext<{ filters: StoredFilter[]; setOutput: (soundId: string, filterId: string | undefined) => void }>({
  filters: noFilters,
  setOutput: () => {},
});

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
  return minutes + ":" + remainder;
}

function formatSampleTime(seconds: number): string {
  return `${Math.max(0, seconds).toFixed(2)}s`;
}

function SoundThing({ id, data }: NodeProps<SoundThingNode>) {
  const { deleteElements } = useReactFlow();
  const updateNodeInternals = useUpdateNodeInternals();
  const readPlayhead = useCallback(() => getSoundThingPlayhead(id), [id]);
  const { armedId, receiverId, midiInput } = useContext(instrumentRouting);
  const { masterBpm, references, labels, pairs, align, link, unlink } = useContext(tempoPanel);
  const { filters, setOutput } = useContext(routingControls);
  const { status: capture } = useContext(loopCaptureContext);
  const { instrument, rack } = data;
  const isInstrument = Boolean(instrument);
  const subscribe = useCallback((listener: () => void) => isInstrument ? subscribeToNoteActivity(id, listener) : () => {}, [id, isInstrument]);
  const instrumentPlaying = useSyncExternalStore(subscribe, useCallback(() => isInstrument && readInstrumentPlaying(id), [id, isInstrument]));
  const empty = !data.sourceId;
  const hasAudioOutput = !empty && filters.length > 0;
  const hadAudioOutput = useRef(false);
  useLayoutEffect(() => {
    if (hadAudioOutput.current === hasAudioOutput) return;
    hadAudioOutput.current = hasAudioOutput;
    updateNodeInternals(id);
  }, [id, hasAudioOutput, updateNodeInternals]);
  const takesDrop = !rack && !instrument;
  const loopTempo = data.loop ? data.tempo : undefined;
  const referenceId = loopTempo?.linkReferenceId;
  const followsTempo = loopTempo?.sync === "repitch";
  const manualLoopTempo = followsTempo ? undefined : loopTempo;
  const updateRegion = (region: { sampleStart: number; sampleEnd: number }) => {
    data.onSettingsChange(id, region);
  };
  const level = <CardKnob label="Level" min={-30} max={0} step={1} value={data.volumeDb} display={`${data.volumeDb} dB`}
    onChange={(volumeDb) => data.onSettingsChange(id, { volumeDb })} />;

  return (
    <article
      className={`sound-thing${rack ? " drum-rack" : instrument ? " instrument-card" : empty ? " blank-card" : " sample-card"}`}
      data-capture-phase={capture?.cardId === id ? capture.phase : undefined}
      aria-label={rack ? `Drum rack ${data.sourceName}` : instrument ? `Instrument ${data.sourceName}` : data.sourceName}
      onDragOver={(event) => {
        if (!takesDrop || !carriesAudio(event.dataTransfer)) return;
        event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        if (!takesDrop || !carriesAudio(event.dataTransfer)) return;
        event.preventDefault(); event.stopPropagation(); data.onAudioDrop(event.dataTransfer, id);
      }}
      onPointerDown={(event) => {
        if (event.button !== 1 || !(event.target instanceof Element)) return;
        const control = event.target.closest(".nopan");
        // React Flow handles middle mousedown on nodes before checking nopan.
        if (control && event.currentTarget.contains(control)) event.preventDefault();
      }}
    >
      {hasAudioOutput && <Handle type="source" position={Position.Right} id="audio-out" className="audio-port"
        aria-label={`Audio output for ${data.sourceName}`} title="Drag audio output to a filter" />}
      <div className="sound-thing-top">
        <span className="object-mark" aria-hidden="true">{rack ? "D" : instrument ? "I" : "S"}</span>
        <div className="sound-thing-heading">
          <strong>{data.sourceName}</strong>
          {!empty && <small>{formatSampleTime(data.sampleEnd - data.sampleStart)} selected · {formatTime(data.duration)} source</small>}
        </div>
        {instrument || rack ? (
          <>
            {receiverId === id && <span className="instrument-receiver" title={rack ? "Receives MIDI notes from 36 and keys in the visible bank" : "Receives MIDI and computer keys A–K"}>{midiInput ? "MIDI" : "Keys"}</span>}
            <button className="card-action nodrag nopan nowheel" aria-pressed={armedId === id} onClick={() => data.onArm(id)}>Arm</button>
          </>
        ) : !empty && (
          <button className="card-action nodrag nopan nowheel" aria-label="Create instrument" onClick={() => data.onCreateInstrument(id)}>Instrument</button>
        )}
        <button className="icon-button nodrag nopan nowheel" title="Create another sound thing" aria-label="Create another sound thing" onClick={() => data.onDuplicate(id)}>
          +
        </button>
        <button type="button" className="icon-button delete-card nodrag nopan nowheel" title="Delete card" aria-label="Delete card"
          onClick={() => void deleteElements({ nodes: [{ id }] })}>
          ×
        </button>
      </div>

      {empty ? <EmptySound id={id} settings={data.loopRecording} bindings={data.midiBindings}
        onSettingsChange={(settings) => data.onLoopRecordingChange(id, settings)} onFile={(file) => data.onLoadFile(id, file)}
        onGenerate={(shape, drawing, seconds, frequency) => data.onGenerate(id, shape, drawing, seconds, frequency)} /> : rack ? (
        <DrumRack key={data.sourceId} id={id} rack={rack} audio={getDecodedAudio(data.sourceId)} waveform={data.waveform}
          duration={data.duration} start={data.sampleStart} end={data.sampleEnd}
          page={data.padPage ?? 0} onPage={(page) => data.onPadPage(id, page)} onDropSample={(index, transfer) => data.onAudioDrop(transfer, id, index)}
          onChange={(next) => data.onRackChange(id, next)} onPlay={(index) => data.onPadPlay(id, index)}
          onAudioEdit={(slot, edit) => data.onAudioEdit(id, edit, slot)} level={level} />
      ) : (
        <>
        <SamplerWaveform
          key={data.sourceId}
          audio={getDecodedAudio(data.sourceId)}
          waveform={data.waveform}
          duration={data.duration}
          sampleStart={data.sampleStart}
          sampleEnd={data.sampleEnd}
          fades={data}
          onDragRegion={(transfer) => dragCardAudio(transfer, id)}
          playing={data.playing}
          paused={data.paused}
          active={data.playing || instrumentPlaying}
          readPlayhead={readPlayhead}
          onRegionChange={updateRegion}
        />

        <div className="sampler-readout nodrag">
          <span>IN {formatSampleTime(data.sampleStart)}</span>
          <span>OUT {formatSampleTime(data.sampleEnd)}</span>
          <span>LENGTH {formatSampleTime(data.sampleEnd - data.sampleStart)}</span>
        </div>

        <div className="sample-trim has-fades" role="group" aria-label="Selection boundaries">
          <CardKnob id={`start-${id}`} label="Start" min={0} max={data.duration} step={0.01} value={data.sampleStart} exactValue
            display={formatSampleTime(data.sampleStart)} valueText={`${data.sampleStart.toFixed(2)} seconds`}
            onChange={(start) => updateRegion({
              sampleStart: Math.min(start, data.sampleEnd - Math.min(0.01, data.duration)), sampleEnd: data.sampleEnd,
            })} />
          <CardKnob id={`end-${id}`} label="End" min={0} max={data.duration} step={0.01} value={data.sampleEnd} exactValue
            display={formatSampleTime(data.sampleEnd)} valueText={`${data.sampleEnd.toFixed(2)} seconds`}
            onChange={(end) => updateRegion({
              sampleStart: data.sampleStart, sampleEnd: Math.max(end, data.sampleStart + Math.min(0.01, data.duration)),
            })} />
          <FadeControls fades={data} length={data.sampleEnd - data.sampleStart} onChange={(fades) => data.onSettingsChange(id, fades)} />
        </div>

        {instrument ? (
          <InstrumentControls target={{ id, sourceId: data.sourceId, instrument, volumeDb: data.volumeDb,
            sampleStart: data.sampleStart, sampleEnd: data.sampleEnd, fadeIn: data.fadeIn, fadeOut: data.fadeOut }}
            onError={data.onPianoError} onChange={(changes) => data.onInstrumentChange(id, changes)} level={level} />
        ) : (
          <>
          <div className="transport nodrag nopan nowheel sampler-transport">
            <button className={data.playing ? "transport-button active" : "transport-button"} onClick={() => data.playing ? data.onPause(id) : data.onPlay(id, data.sourceId, data, data.tempo)}>
              {data.playing ? "Pause" : data.paused ? "Resume" : "Play"}
            </button>
            <button className="stop-button" disabled={!data.playing && !data.paused} onClick={() => data.onStop(id)}>Stop</button>
            <label className="mode-control">
              <span>Mode</span>
              <select value={data.loop ? "loop" : "one-shot"} onChange={(event) => data.onSettingsChange(id, { loop: event.target.value === "loop" })}>
                <option value="one-shot">One-Shot</option>
                <option value="loop">Loop</option>
              </select>
            </label>
          </div>
          <OverdubControl id={id} loop={data.loop} playing={data.playing} layerCount={data.overdubs?.length ?? 0}
            source={data.overdubSource} onSourceChange={(source) => data.onOverdubSource(id, source)}
            onRecord={() => data.onOverdub(id)} onUndo={() => data.onUndoOverdub(id)} />
          </>
        )}
        </>
      )}
      {!empty && !instrument && !rack && <div className="card-performance">
        {referenceId && loopTempo ? <output className="linked-playback-bpm" aria-label="Linked playback BPM">
          {Number((loopTempo.originalBpm * data.playbackRate).toFixed(2))} BPM
        </output> : manualLoopTempo ? <PlaybackTempoControl originalBpm={manualLoopTempo.originalBpm} rate={data.playbackRate}
          onRateChange={(playbackRate) => data.onSettingsChange(id, { playbackRate })} /> : !followsTempo && <div className="setting-row nodrag nopan nowheel card-rate">
            <label htmlFor={`rate-${id}`}>Rate</label>
            <input
              id={`rate-${id}`}
              type="range"
              min="0.5"
              max="2"
              step="0.05"
              value={data.playbackRate}
              onChange={(event) => data.onSettingsChange(id, { playbackRate: Number(event.target.value) })}
            />
            <output>{data.playbackRate.toFixed(2)}×</output>
          </div>}
        {loopTempo && <BeatOffsetControl value={loopTempo.offsetBeats ?? 0}
          onChange={(offsetBeats) => data.onTempoChange(id, { ...loopTempo, offsetBeats: offsetBeats || undefined })} />}
        {level}
      </div>}
      {!empty && (!rack || filters.length > 0) && <div className="card-utilities">
        {filters.length > 0 && <label className="card-output nodrag nopan nowheel">Output
          <select aria-label="Audio output" value={data.outputFilterId ?? ""} onChange={(event) => setOutput(id, event.target.value || undefined)}>
            <option value="">Master</option>
            {filters.map((filter) => <option key={filter.id} value={filter.id}>{filter.name}</option>)}
          </select>
        </label>}
        {!rack && <div className="card-source-actions nodrag nopan nowheel">
          <button type="button" draggable className="card-action drag-region" title="Drag the selected audio to a card, pad, or the canvas"
            onDragStart={(event) => dragCardAudio(event.dataTransfer, id)}>Drag audio</button>
          {!instrument && <button type="button" className="card-action" onClick={() => data.onCreateRack(id)}>Create drum rack</button>}
          <button type="button" className="card-action" title="Reverse the audio on this card" onClick={() => data.onAudioEdit(id, "reverse")}>Reverse</button>
          <button type="button" className="card-action" title="Trim the card to the selected range"
            disabled={data.sampleStart === 0 && data.sampleEnd === data.duration}
            onClick={() => data.onAudioEdit(id, "keep-selection")}>Keep selection</button>
      </div>}
      </div>}
      {!empty && !rack && <div className="card-details">
        {!instrument && <TempoControls id={id} tempo={data.tempo} masterBpm={masterBpm} loop={data.loop} playing={data.playing}
          rate={data.playbackRate} regionSeconds={data.sampleEnd - data.sampleStart} references={references} pairs={pairs}
          linked={referenceId ? { label: labels.get(referenceId) ?? "Reference loop", running: references.some((ref) => ref.id === referenceId) } : undefined}
          onAlign={(referenceId) => align(id, referenceId)} onLink={(referenceId) => link(id, referenceId)} onUnlink={() => unlink(id)}
          onChange={(tempo) => data.onTempoChange(id, tempo)} />}
        {!instrument && data.loop && <LoopMidiControl id={id} bindings={data.midiBindings} />}
        <SilenceControls start={data.sampleStart} end={data.sampleEnd} duration={data.duration} parts={data.parts}
          readPlayhead={data.playing || data.paused ? readPlayhead : undefined}
          onApply={(edit) => data.onAudioEdit(id, edit)} />
        {data.parts && <details className="combined-parts nodrag nopan nowheel">
          <summary>{data.parts.length} {data.parts.length === 1 ? "clip" : "clips"}</summary>
          <ol>{data.parts.map((part, index, parts) => <li key={index}>
            <span title={part.name}>{part.name}</span>
            <button type="button" className="card-action" aria-label={`Move clip ${index + 1} earlier`} disabled={index === 0} onClick={() => {
              const next = parts.slice();
              [next[index - 1], next[index]] = [next[index], next[index - 1]];
              data.onPartsChange(id, next);
            }}>↑</button>
            <button type="button" className="card-action" aria-label={`Remove clip ${index + 1}`} disabled={parts.length === 1}
              onClick={() => data.onPartsChange(id, parts.filter((_, i) => i !== index))}>×</button>
          </li>)}</ol>
        </details>}
      </div>}
    </article>
  );
}

function CanvasCard(props: NodeProps<SoundThingNode>) {
  const { id, data } = props;
  if (data.filter) return <FilterCard id={id} name={data.sourceName} settings={data.filter}
    onChange={(changes) => data.onFilterChange(id, changes)} />;
  return <SoundThing {...props} />;
}

const nodeTypes: NodeTypes = { soundThing: CanvasCard };

function canvasRouting(nodes: SoundThingNode[]): RoutingGraph | undefined {
  const filters = nodes.flatMap(({ id, position, data }) => data.filter
    ? [{ id, name: data.sourceName, position, settings: data.filter }]
    : []);
  if (!filters.length) return undefined;
  const filterIds = new Set(filters.map(({ id }) => id));
  const routes = nodes.flatMap(({ id, data }) => data.sourceId && data.outputFilterId && filterIds.has(data.outputFilterId)
    ? [{ soundId: id, filterId: data.outputFilterId }]
    : []);
  return { filters, routes };
}

function snapshotKey({ soundThings, masterBpm: bpm, routing }: Omit<WorkspaceSnapshot, "hasUnsavedChanges">) {
  return JSON.stringify([bpm ?? defaultBpm, soundThings, routing ?? null]);
}

function storedSoundThings(nodes: SoundThingNode[]): StoredSoundThing[] {
  return nodes.filter((node) => !node.data.filter).map((node) => ({
    id: node.id,
    sourceId: node.data.sourceId,
    sourceName: node.data.sourceName,
    duration: node.data.duration,
    waveform: node.data.waveform,
    position: node.position,
    playbackRate: node.data.playbackRate,
    volumeDb: node.data.volumeDb,
    loop: node.data.loop,
    sampleStart: node.data.sampleStart,
    sampleEnd: node.data.sampleEnd,
    loopStart: node.data.loopStart,
    loopEnd: node.data.loopEnd,
    ...(node.data.sourceId && !node.data.rack && normalizeSampleFades(node.data)),
    ...(node.data.instrument && { mode: "instrument", instrument: node.data.instrument }),
    ...(!node.data.sourceId && { mode: "empty" }),
    ...(node.data.rack && { mode: "drumRack", rack: node.data.rack }),
    ...(node.data.tempo && !node.data.instrument && !node.data.rack && { tempo: node.data.tempo }),
    ...(node.data.parts && !node.data.instrument && !node.data.rack && { parts: node.data.parts }),
    ...(node.data.overdubs && !node.data.instrument && !node.data.rack && { overdubs: node.data.overdubs }),
    ...(node.data.overdubSource && { overdubSource: node.data.overdubSource }),
    ...(node.data.midiBindings && { midiBindings: node.data.midiBindings }),
    ...(node.data.loopRecording && { loopRecording: node.data.loopRecording }),
  }));
}

async function prepareWorkspaceAudio(snapshot: WorkspaceSnapshot) {
  const sources = await loadAudioSources([...referencedSourceIds(snapshot.soundThings)]);
  const audio = new Map<string, PreparedAudioSource>();
  for (const source of sources) audio.set(source.id, await prepareAudioSource(await source.blob.arrayBuffer()));
  return audio;
}

function confirmLargeAudio(name: string, source: PreparedAudioSource): boolean {
  const bytes = largeAudioSize(source.audio);
  return bytes === null || window.confirm(
    `"${name}" uses about ${Math.round(bytes / 1_000_000)} MB of decoded audio memory. Continue?`,
  );
}

async function manageAudio(blob: Blob, name: string) {
  const bytes = await blob.arrayBuffer();
  const managed = new Blob([bytes], { type: blob.type });
  const contentHash = await hashAudioBytes(bytes);
  const decoded = await prepareAudioSource(bytes);
  if (!confirmLargeAudio(name, decoded)) return null;
  const sourceId = await storeAudioSource({
    id: crypto.randomUUID(), name, mimeType: managed.type, size: managed.size, blob: managed,
    contentHash, duration: decoded.duration, waveform: decoded.waveform,
  });
  retainAudioSource(sourceId, decoded);
  return { sourceId, sourceName: name, duration: decoded.duration, waveform: decoded.waveform };
}

type ManagedAudio = NonNullable<Awaited<ReturnType<typeof manageAudio>>>;

async function silenceClips(parts: AudioRegion[], start: number, end: number, smoothEdges: boolean) {
  let offset = 0;
  const edited: AudioRegion[] = [];
  for (const part of parts) {
    const duration = part.end - part.start;
    const from = Math.max(0, start - offset);
    const to = Math.min(duration, end - offset);
    offset += duration;
    if (to <= from) {
      edited.push(part);
      continue;
    }
    const original = getDecodedAudio(part.sourceId);
    if (!original) throw new Error("The clip source could not be loaded.");
    const audio = await manageAudio(renderSilencedAudio(original, part.start + from, part.start + to,
      smoothEdges, part.start, part.end), part.name);
    if (!audio) return;
    edited.push({ ...part, sourceId: audio.sourceId, start: 0, end: audio.duration });
  }
  return edited;
}

function wholeAudio(audio: ManagedAudio) {
  return { ...audio, ...normalizePlaybackSettings({}, audio.duration) };
}

function selectedRegion(data: SoundThingData): Omit<AudioRegion, "fadeIn" | "fadeOut"> {
  return { sourceId: data.sourceId, name: data.sourceName, start: data.sampleStart, end: data.sampleEnd };
}

function draggedRegion(source: SoundThingData | undefined, transfer: DataTransfer) {
  if (!source?.sourceId) return undefined;
  if (!source.rack) return { part: selectedRegion(source), fades: normalizeSampleFades(source), duration: source.duration, waveform: source.waveform };
  const index = readDraggedPad(transfer);
  if (index === undefined || index >= rackPadCount(source.rack)) return undefined;
  const sample = source.rack.samples?.[index];
  const pad = sample ?? source.rack.pads[index];
  if (!pad) return undefined;
  const sourceId = sample?.sourceId ?? source.sourceId;
  const sound = getDecodedAudio(sourceId);
  if (!sound) return undefined;
  const metadata = sourceId === source.sourceId ? source : describeAudio(sound);
  const end = Math.min(sound.duration, sample?.end ?? source.rack.pads[index + 1]?.start ?? source.sampleEnd);
  if (end <= pad.start) return undefined;
  return {
    part: { sourceId, name: sample?.name ?? source.sourceName, start: pad.start, end },
    fades: normalizeSampleFades(pad), duration: metadata.duration, waveform: metadata.waveform,
  };
}

async function renderDraggedFades(part: AudioRegion, fades: SampleFades): Promise<AudioRegion | null> {
  if (!fades.fadeIn && !fades.fadeOut) return part;
  const audio = getDecodedAudio(part.sourceId);
  if (!audio) throw new Error("The dragged audio source could not be loaded.");
  const prepared = prepareLoopBuffer(audio, part.start, part.end, { ...fades, loop: false });
  if (!prepared) return part;
  const channels = Array.from({ length: prepared.audio.numberOfChannels }, (_, index) => prepared.audio.getChannelData(index));
  const managed = await manageAudio(encodeWave(channels, prepared.audio.sampleRate, true), part.name);
  return managed && { ...part, sourceId: managed.sourceId, start: part.start - prepared.sourceOffset,
    end: Math.min(managed.duration, part.end - prepared.sourceOffset) };
}

function Canvas() {
  const [nodes, renderNodes] = useState<SoundThingNode[]>([]);
  const nodesRef = useRef<SoundThingNode[]>([]);
  const masterBpmRef = useRef(defaultBpm);
  const lastLinkBpm = useRef(defaultBpm);
  const linkRetries = useRef(new Map<string, number>());
  const syncTempoLink = useCallback(function sync(id: string) {
    window.clearTimeout(linkRetries.current.get(id));
    linkRetries.current.delete(id);
    const target = nodesRef.current.find((node) => node.id === id)?.data;
    const tempo = runningLoopTempo(target);
    const referenceId = tempo?.linkReferenceId;
    const referenceTempo = referenceId && runningLoopTempo(nodesRef.current.find((node) => node.id === referenceId)?.data);
    if (!tempo || !referenceId || !referenceTempo) return;
    const wait = synchronizeLinkedLoop(id, tempo, referenceId, referenceTempo);
    if (wait !== undefined) linkRetries.current.set(id, window.setTimeout(() => sync(id), Math.max(10, Math.ceil(wait * 1000))));
  }, []);
  const setNodes = useCallback((update: SoundThingNode[] | ((current: SoundThingNode[]) => SoundThingNode[])) => {
    const previous = nodesRef.current;
    const next = typeof update === "function" ? update(previous) : update;
    const bpm = masterBpmRef.current;
    const linked = reconcileLinkedLoops(previous, next, bpm, lastLinkBpm.current !== bpm);
    lastLinkBpm.current = bpm;
    nodesRef.current = linked.nodes;
    renderNodes(linked.nodes);
    for (const id of linked.toSync) syncTempoLink(id);
  }, [syncTempoLink]);
  useEffect(() => {
    const retries = linkRetries.current;
    return () => { for (const timer of retries.values()) window.clearTimeout(timer); retries.clear(); };
  }, []);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>("Restoring workspace…");
  const [hasPreviousWorkspace, setHasPreviousWorkspace] = useState(false);
  const [armedId, setArmedId] = useState<string | null>(null);
  const [masterBpm, setMasterBpm] = useState(defaultBpm);
  const [history] = useState(() => new EditHistory<CanvasEdit>());
  const rangeGesture = useRef<{ pointer: number; key: symbol } | null>(null);
  const cardGesture = useRef<symbol | undefined>(undefined);
  const [historyControls, setHistoryControls] = useState("empty");
  const refreshHistoryControls = useCallback(() => {
    setHistoryControls(history.canUndo ? history.canRedo ? "both" : "undo" : history.canRedo ? "redo" : "empty");
  }, [history]);

  const recordEdit = useCallback((group?: symbol) => {
    history.record({ nodes: nodesRef.current, bpm: masterBpmRef.current }, group);
    refreshHistoryControls();
  }, [history, refreshHistoryControls]);

  const editNodes = useCallback((update: (current: SoundThingNode[]) => SoundThingNode[], group = rangeGesture.current?.key) => {
    const next = update(nodesRef.current);
    if (next === nodesRef.current) return;
    recordEdit(group);
    setNodes(next);
  }, [recordEdit, setNodes]);
  const operationInProgress = useRef(true);
  const workspaceAccess = useRef<ReturnType<typeof openWorkspaceAccess> | null>(null);
  const lastSavedWorkspace = useRef<string | null>(snapshotKey({ soundThings: [] }));
  const fileInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const { screenToFlowPosition, flowToScreenPosition, getZoom } = useReactFlow();
  const { onMidiNote, onMidiPitchBend, releaseAll, setTarget, padPage } = useInstrumentPlayer(operationInProgress, setMessage);
  const [learning, setLearning] = useState<{ id: string; action: LoopMidiAction } | null>(null);
  const learningRef = useRef<typeof learning>(null);
  const cancelMidiLearning = useCallback((id?: string) => {
    if (!learningRef.current || (id !== undefined && learningRef.current.id !== id)) return;
    learningRef.current = null;
    setLearning(null);
  }, []);
  const selectedReceivers = nodes.filter((node) => node.selected && (node.data.instrument || node.data.rack));
  const armed = nodes.find((node) => node.id === armedId && (node.data.instrument || node.data.rack));
  const receiver = armed ?? (selectedReceivers.length === 1 ? selectedReceivers[0] : undefined);
  const receiverId = receiver?.id;
  const { sourceId, sampleStart, sampleEnd, volumeDb, instrument, rack, fadeIn, fadeOut } = receiver?.data ?? {};
  const activePage = rack ? Math.min(receiver?.data.padPage ?? 0, Math.ceil(rackPadCount(rack) / padsPerPage) - 1) : 0;
  useLayoutEffect(() => { padPage.current = activePage; }, [activePage, padPage]);

  useLayoutEffect(() => {
    if (!receiverId || !sourceId || sampleStart === undefined || sampleEnd === undefined || volumeDb === undefined) {
      setTarget(null);
      return;
    }
    if (rack) setTarget({ id: receiverId, sourceId, sampleEnd, volumeDb, rack });
    else if (instrument) setTarget({ id: receiverId, sourceId, sampleStart, sampleEnd, volumeDb, instrument, fadeIn, fadeOut });
  }, [receiverId, sourceId, sampleStart, sampleEnd, volumeDb, instrument, rack, fadeIn, fadeOut, setTarget]);

  const routing = useMemo(() => canvasRouting(nodes), [nodes]);
  const filterCards = routing?.filters ?? noFilters;
  useLayoutEffect(() => {
    configureCardMixer(new Set(nodes.filter((node) => node.data.sourceId).map((node) => node.id)), filterCards, routing?.routes ?? []);
  }, [nodes, filterCards, routing]);

  const setOutput = useCallback((soundId: string, filterId: string | undefined) => {
    if (operationInProgress.current) return;
    const source = nodesRef.current.find((node) => node.id === soundId);
    if (!source?.data.sourceId || source.data.outputFilterId === filterId) return;
    if (filterId && !nodesRef.current.some((node) => node.id === filterId && node.data.filter)) return;
    editNodes((current) => current.map((node) => node.id === soundId
      ? { ...node, data: { ...node.data, outputFilterId: filterId } } : node));
  }, [editNodes]);
  const routingValue = useMemo(() => ({ filters: filterCards, setOutput }), [filterCards, setOutput]);
  const edges = useMemo<Edge[]>(() => (routing?.routes ?? []).map(({ soundId, filterId }) => ({
    id: `audio:${soundId}`, source: soundId, target: filterId, sourceHandle: "audio-out", targetHandle: "audio-in",
    className: "audio-wire", selectable: false, deletable: false,
  })), [routing]);

  const validConnection = useCallback((wire: Connection | Edge) =>
    wire.sourceHandle === "audio-out" && wire.targetHandle === "audio-in"
    && nodesRef.current.some((node) => node.id === wire.source && node.data.sourceId)
    && nodesRef.current.some((node) => node.id === wire.target && node.data.filter), []);

  const updateFilter = useCallback((id: string, changes: Partial<FilterSettings>) => {
    if (operationInProgress.current) return;
    editNodes((current) => current.map((node) => node.id === id && node.data.filter
      ? { ...node, data: { ...node.data, filter: { ...node.data.filter, ...changes } } } : node));
  }, [editNodes]);

  const beginOperation = useCallback((status: string) => {
    if (operationInProgress.current) return false;
    operationInProgress.current = true;
    setMessage("");
    setBusy(status);
    return true;
  }, []);

  const finishOperation = useCallback(() => {
    operationInProgress.current = false;
    setBusy(null);
  }, []);

  const updateInstrument = useCallback((id: string, settings: Partial<InstrumentSettings>) => {
    editNodes((current) => current.map((node) => node.id === id && node.data.instrument
      ? { ...node, data: { ...node.data, instrument: normalizeInstrumentSettings({ ...node.data.instrument, ...settings }) } }
      : node));
  }, [editNodes]);

  const toggleArm = useCallback((id: string) => {
    releaseAll();
    setArmedId((current) => current === id ? null : id);
  }, [releaseAll]);

  const play = useCallback(async (id: string, sourceId: string, settings: PlaybackSettings, tempo?: SampleTempo) => {
    if (operationInProgress.current) return;
    try {
      const started = await playSoundThing(id, sourceId, settings, () => {
        setNodes((current) => current.map((node) =>
          node.id === id ? { ...node, data: { ...node.data, playing: false, paused: false } } : node,
        ));
      }, tempo);
      if (!started) return;
      setNodes((current) => current.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, playing: true, paused: false } } : node,
      ));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to play this audio file.");
    }
  }, [setNodes]);

  const saveLoopTake = useCallback(async (id: string, take: LoopTake) => {
    if ("channels" in take) {
      if (!beginOperation("Saving overdub…")) return false;
      try {
        const before = nodesRef.current.find((node) => node.id === id)?.data;
        const base = before && getDecodedAudio(before.sourceId);
        if (!before || !base || !take.valid()) {
          setMessage("The loop changed during the overdub. Start another pass when it is playing.");
          return true;
        }
        const blob = renderOverdub(base, take.channels, before.sampleStart, before.sampleEnd);
        if (!blob) return "No audio captured. Play or check the selected input.";
        const audio = await manageAudio(blob, "Overdub.wav");
        if (!audio) return false;
        const current = nodesRef.current.find((node) => node.id === id)?.data;
        if (!current || !take.valid() || !swapLoopAudio(id, audio.sourceId, current)) {
          setMessage("The loop changed before the overdub could be added.");
          return true;
        }
        const overdubs = [...(before.overdubs ?? []), { sourceId: before.sourceId, parts: before.parts }].slice(-maxOverdubs);
        editNodes((nodes) => nodes.map((node) => node.id === id ? {
          ...node, data: { ...node.data, sourceId: audio.sourceId, waveform: audio.waveform, parts: undefined, overdubs },
        } : node));
        return true;
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Could not save the overdub.");
        return false;
      } finally {
        finishOperation();
      }
    }
    if (!beginOperation("Saving recorded loop…")) return false;
    let stored: { audio: ManagedAudio; settings: PlaybackSettings } | undefined;
    try {
      const audio = await manageAudio(take.blob, "Recorded loop.wav");
      if (!audio) return false;
      const settings = { ...normalizePlaybackSettings({}, audio.duration), loop: true };
      if (!nodesRef.current.some((node) => node.id === id && !node.data.sourceId)) return false;
      editNodes((current) => current.map((node) => {
        if (node.id !== id) return node;
        const recordBinding = node.data.midiBindings?.record;
        return {
          ...node,
          data: {
            ...node.data, ...audio, ...settings, tempo: take.tempo, loopRecording: undefined,
            midiBindings: recordBinding && { overdub: recordBinding },
            overdubSource: recordBinding && node.data.loopRecording?.source === "mic" ? "mic" : undefined,
          },
        };
      }));
      stored = { audio, settings };
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the recorded loop.");
    } finally {
      finishOperation();
    }
    if (!stored) return false;
    await play(id, stored.audio.sourceId, stored.settings, take.tempo);
    return true;
  }, [beginOperation, editNodes, finishOperation, play]);

  const loopCapture = useLoopCapture(saveLoopTake, setMessage);
  const captureActive = loopCapture.active;
  const cancelLoopCapture = loopCapture.cancel;
  const stopLoopCapture = loopCapture.stop;
  const capturing = loopCapture.status !== null;
  const startLoopCapture = loopCapture.start;
  const startCapture = useCallback(async (id: string, settings: Parameters<typeof startLoopCapture>[1]) => {
    if (operationInProgress.current || captureActive.current) return;
    if (settings.source === "card" && !nodesRef.current.some((node) =>
      node.id === settings.sourceCardId && node.id !== id && node.data.sourceId)) {
      setMessage("Choose an available card as the overdub input.");
      return;
    }
    cancelMidiLearning();
    setMessage("");
    await startLoopCapture(id, settings);
  }, [cancelMidiLearning, captureActive, startLoopCapture]);

  const overdub = useCallback((id: string) => {
    const data = nodesRef.current.find((node) => node.id === id)?.data;
    if (!data?.playing || !data.loop) return;
    const source = data.overdubSource;
    if (source?.startsWith("card:")) {
      void startCapture(id, { source: "card", overdubId: id, sourceCardId: source.slice(5) });
    } else {
      void startCapture(id, { source: source === "mic" ? "mic" : "otherCards", overdubId: id });
    }
  }, [startCapture]);

  const changeLoopRecording = useCallback((id: string, settings: BlankLoopSettings) => {
    if (operationInProgress.current || captureActive.current?.cardId === id) return;
    const loopRecording = settings.source === defaultBlankLoop.source && settings.bars === defaultBlankLoop.bars ? undefined : settings;
    editNodes((current) => current.map((node) => node.id === id && !node.data.sourceId && !node.data.filter
      ? { ...node, data: { ...node.data, loopRecording } } : node));
  }, [captureActive, editNodes]);

  const setOverdubSource = useCallback((id: string, source: OverdubSource) => {
    if (operationInProgress.current || captureActive.current) return;
    editNodes((current) => current.map((node) => node.id === id
      ? { ...node, data: { ...node.data, overdubSource: source === "otherCards" ? undefined : source } } : node));
  }, [captureActive, editNodes]);

  const overdubInputs = useMemo(() => {
    const totals = new Map<string, number>();
    const inputs = nodes.flatMap(({ id, data }) => {
      if (!data.sourceId) return [];
      const kind = data.instrument ? "Instrument · " : data.rack ? "Drum rack · " : "";
      const label = kind + data.sourceName;
      totals.set(label, (totals.get(label) ?? 0) + 1);
      return [{ id, label }];
    });
    const ordered = new Map<string, number>();
    return inputs.map(({ id, label }) => {
      if (totals.get(label) === 1) return { id, label };
      const number = (ordered.get(label) ?? 0) + 1;
      ordered.set(label, number);
      return { id, label: `${label} (${number})` };
    });
  }, [nodes]);
  const captureValue = useMemo(() => ({
    status: loopCapture.status,
    notice: loopCapture.notice,
    inputs: overdubInputs,
    start: startCapture,
    cancel: loopCapture.cancel, stop: loopCapture.stop, retry: loopCapture.retry,
  }), [loopCapture.status, loopCapture.notice, overdubInputs, startCapture, loopCapture.cancel, loopCapture.stop, loopCapture.retry]);

  const cancelOverdub = useCallback((id: string) => {
    if (captureActive.current?.overdub && captureActive.current.cardId === id) cancelLoopCapture();
  }, [captureActive, cancelLoopCapture]);

  const stop = useCallback((id: string) => {
    cancelOverdub(id);
    stopSoundThing(id);
    setNodes((current) => current.map((node) =>
      node.id === id ? { ...node, data: { ...node.data, playing: false, paused: false } } : node,
    ));
  }, [cancelOverdub, setNodes]);

  const updateSettings = useCallback((id: string, settings: Partial<PlaybackSettings>) => {
    const current = nodesRef.current.find((node) => node.id === id)?.data;
    if (!current) return;
    const changes = changedPlayback(current, { ...current, ...settings });
    if (!Object.keys(changes).length) return;
    if (changes.loop === false) cancelMidiLearning(id);
    if (Object.keys(changes).some((key) => key !== "volumeDb")) cancelOverdub(id);
    updateSoundThingSettings(id, changes);
    if (changes.volumeDb !== undefined) stopDrumRack(id);
    editNodes((nodes) => nodes.map((node) =>
      node.id === id ? { ...node, data: { ...node.data, ...changes } } : node,
    ));
  }, [cancelMidiLearning, cancelOverdub, editNodes]);

  const updateTempo = useCallback((id: string, tempo: SampleTempo | undefined) => {
    const current = nodesRef.current.find((node) => node.id === id)?.data;
    if (!current) return;
    const offsetOnly = sameTempoClock(current.tempo, tempo);
    const difference = (tempo?.offsetBeats ?? 0) - (current.tempo?.offsetBeats ?? 0);
    const changedLink = current.tempo?.linkReferenceId !== tempo?.linkReferenceId;
    if (offsetOnly && !difference && !changedLink) return;
    cancelOverdub(id);
    if (offsetOnly && tempo && !changedLink) updateSoundThingBeatOffset(id, current, tempo, difference);
    if (!offsetOnly) stopSoundThing(id);
    const playbackRate = changedLink && !tempo?.linkReferenceId ? getFreeLoopPlaybackRate(id) ?? current.playbackRate : current.playbackRate;
    editNodes((current) => current.map((node) => node.id === id
      ? { ...node, data: { ...node.data, tempo, playbackRate, ...(!offsetOnly && { playing: false, paused: false }) } } : node));
  }, [cancelOverdub, editNodes]);

  const alignBeats = useCallback((targetId: string, referenceId: string) => {
    if (operationInProgress.current || targetId === referenceId) return;
    const target = nodesRef.current.find((node) => node.id === targetId)?.data;
    const reference = nodesRef.current.find((node) => node.id === referenceId)?.data;
    const targetTempo = target && runningLoopTempo(target);
    const referenceTempo = reference && runningLoopTempo(reference);
    if (!target || !reference || !targetTempo || !referenceTempo) {
      setMessage("Start both loops to align their beats.");
      return;
    }
    const bpm = masterBpmRef.current;
    if (!playbackBpmsMatch(loopPlaybackBpm(target, targetTempo, bpm), loopPlaybackBpm(reference, referenceTempo, bpm))) {
      setMessage("Match playback BPM first.");
      return;
    }
    const offset = readBeatAlignment(targetId, targetTempo, referenceId, referenceTempo);
    if (offset === undefined) {
      setMessage("Wait for both loops to start, then align their beats.");
      return;
    }
    updateTempo(targetId, { ...targetTempo, offsetBeats: offset || undefined });
    setMessage("");
  }, [updateTempo]);

  const linkTempo = useCallback((targetId: string, referenceId: string) => {
    if (operationInProgress.current || targetId === referenceId) return;
    const current = nodesRef.current;
    const target = current.find((node) => node.id === targetId)?.data;
    const reference = current.find((node) => node.id === referenceId)?.data;
    const tempo = runningLoopTempo(target);
    const referenceTempo = runningLoopTempo(reference);
    if (!tempo || !referenceTempo || !reference || tempo.sync !== "off" || tempo.linkReferenceId || referenceTempo.linkReferenceId
      || current.some(({ data }) => data.tempo?.linkReferenceId === targetId || data.tempo?.linkReferenceId === referenceId)) return;
    const rate = loopPlaybackBpm(reference, referenceTempo, masterBpmRef.current) / tempo.originalBpm;
    if (rate < minPlaybackRate || rate > maxPlaybackRate) {
      setMessage("The reference BPM is outside this loop's speed range.");
      return;
    }
    updateTempo(targetId, { ...tempo, linkReferenceId: referenceId, offsetBeats: undefined });
    setMessage("");
  }, [updateTempo]);

  const unlinkTempo = useCallback((id: string) => {
    const tempo = nodesRef.current.find((node) => node.id === id)?.data.tempo;
    if (tempo?.linkReferenceId) updateTempo(id, { ...tempo, linkReferenceId: undefined });
  }, [updateTempo]);

  const tempoPanelValue = useMemo(() => {
    const playingBpms = new Map<string, number>();
    const pairs = new Set<string>();
    for (const { id, data } of nodes) {
      const tempo = runningLoopTempo(data);
      if (tempo) playingBpms.set(id, loopPlaybackBpm(data, tempo, masterBpm));
      if (data.tempo?.linkReferenceId) {
        pairs.add(id);
        pairs.add(data.tempo.linkReferenceId);
      }
    }
    const references = overdubInputs.flatMap((input) => {
      const bpm = playingBpms.get(input.id);
      return bpm === undefined ? [] : [{ ...input, bpm }];
    });
    const labels = new Map(overdubInputs.map(({ id, label }) => [id, label]));
    return { masterBpm, references, pairs, labels, align: alignBeats, link: linkTempo, unlink: unlinkTempo };
  }, [alignBeats, linkTempo, masterBpm, nodes, overdubInputs, unlinkTempo]);

  const undoOverdub = useCallback((id: string) => {
    if (operationInProgress.current || captureActive.current) return;
    const data = nodesRef.current.find((node) => node.id === id)?.data;
    const last = data?.overdubs?.at(-1);
    const original = last && getDecodedAudio(last.sourceId);
    if (!data || !last || !original) return;
    const waveform = describeAudio(original).waveform;
    if (data.playing && data.loop) swapLoopAudio(id, last.sourceId, data);
    else if (data.playing) stop(id);
    const overdubs = data.overdubs?.slice(0, -1);
    editNodes((nodes) => nodes.map((node) => node.id === id ? {
      ...node, data: { ...node.data, ...last, waveform, overdubs: overdubs?.length ? overdubs : undefined },
    } : node));
    setMessage("");
  }, [captureActive, editNodes, stop]);

  const pause = useCallback((id: string) => {
    cancelOverdub(id);
    const didPause = pauseSoundThing(id);
    if (!didPause) return;
    setNodes((current) => current.map((node) =>
      node.id === id ? { ...node, data: { ...node.data, playing: false, paused: true } } : node,
    ));
  }, [cancelOverdub, setNodes]);

  const learnMidi = useCallback((id: string, action: LoopMidiAction) => {
    if (operationInProgress.current || captureActive.current) return;
    const next = { id, action };
    setMessage("");
    learningRef.current = next;
    setLearning(next);
  }, [captureActive]);

  const clearMidi = useCallback((id: string, action: LoopMidiAction) => {
    if (operationInProgress.current || captureActive.current) return;
    cancelMidiLearning(id);
    editNodes((current) => current.map((node) => {
      if (node.id !== id || !node.data.midiBindings?.[action]) return node;
      const midiBindings = { ...node.data.midiBindings };
      delete midiBindings[action];
      return { ...node, data: { ...node.data, midiBindings: Object.keys(midiBindings).length ? midiBindings : undefined } };
    }));
  }, [cancelMidiLearning, captureActive, editNodes]);

  const onLoopMidi = useCallback((trigger: MidiTrigger) => {
    if (operationInProgress.current || document.visibilityState === "hidden") return false;
    const key = midiTriggerKey(trigger);
    const current = nodesRef.current;
    const pending = learningRef.current;
    if (pending) {
      cancelMidiLearning();
      const target = current.find((node) => node.id === pending.id && !node.data.filter);
      if (!target) return false;
      const { data } = target;
      const allowed = pending.action === "record" ? !data.sourceId : data.sourceId && data.loop && !data.instrument && !data.rack;
      if (!allowed) return false;
      const collision = current.some((node) => allLoopMidiActions.some((action) => {
        const binding = node.data.midiBindings?.[action];
        return binding && midiTriggerKey(binding) === key && (node.id !== pending.id || action !== pending.action);
      }));
      if (collision) {
        setMessage("That MIDI control is already assigned. Clear its binding to reuse it.");
        return true;
      }
      editNodes((nodes) => nodes.map((node) => node.id === target.id
        ? { ...node, data: { ...node.data, midiBindings: { ...node.data.midiBindings, [pending.action]: trigger } } } : node));
      return true;
    }
    for (const { id, data } of current) {
      if (!data.midiBindings || data.filter) continue;
      const actions = !data.sourceId ? recordMidiActions : data.loop ? loopMidiActions : [];
      const action = actions.find((candidate) => {
        const binding = data.midiBindings?.[candidate];
        return binding && midiTriggerKey(binding) === key;
      });
      if (!action) continue;
      if (action === "record") {
        if (captureActive.current?.cardId === id) stopLoopCapture();
        else if (!captureActive.current) void startCapture(id, data.loopRecording ?? defaultBlankLoop);
      } else if (action === "overdub") overdub(id);
      else if (action === "undoOverdub") undoOverdub(id);
      else if (data.playing) stop(id);
      else void play(id, data.sourceId, data, data.tempo);
      return true;
    }
    return false;
  }, [cancelMidiLearning, captureActive, editNodes, overdub, play, startCapture, stop, stopLoopCapture, undoOverdub]);

  const midi = useMidiInput(onMidiNote, releaseAll, onLoopMidi, onMidiPitchBend);
  const { enable: enableMidi } = midi;
  const midiAvailable = Boolean(midi.input);
  useEffect(() => {
    if (!midiAvailable) cancelMidiLearning();
  }, [cancelMidiLearning, midiAvailable]);
  const midiControls = useMemo(() => ({
    enabled: midi.enabled, connected: midiAvailable, pending: midi.pending, blocked: capturing, error: midi.error, learning,
    enable: () => void enableMidi(), learn: learnMidi, clear: clearMidi, cancel: cancelMidiLearning,
  }), [midi.enabled, midiAvailable, midi.pending, midi.error, capturing, learning, enableMidi, learnMidi, clearMidi, cancelMidiLearning]);

  const layoutFrame = useRef<number | null>(null);
  const resizedCards = useRef(new Set<string>());
  const cancelLayout = useCallback(() => {
    if (layoutFrame.current !== null) cancelAnimationFrame(layoutFrame.current);
    layoutFrame.current = null;
    resizedCards.current.clear();
  }, []);

  useEffect(() => cancelLayout, [cancelLayout]);

  const onNodesChange = useCallback((changes: NodeChange<SoundThingNode>[]) => {
    const moving = new Set(changes.flatMap((change) => change.type === "position" && change.position ? [change.id] : []));
    const measured = new Set(changes.flatMap((change) => change.type === "dimensions" && change.dimensions ? [change.id] : []));
    const snapDistance = Math.min(42, 22 / getZoom());
    const current = nodesRef.current;
    let next = applyNodeChanges(changes, current);
    if (moving.size) next = constrainCardMoves(current, next, moving, snapDistance);
    const removed = new Set(changes.flatMap((change) => change.type === "remove" ? [change.id] : []));
    if (removed.size) next = next.map((node) => node.data.outputFilterId && removed.has(node.data.outputFilterId)
      ? { ...node, data: { ...node.data, outputFilterId: undefined } } : node);
    if (changes.some((change) => change.type === "position" && change.dragging === true)) {
      cardGesture.current ??= Symbol();
    }
    const moved = moving.size > 0 && next.some((node, index) => moving.has(node.id) && (
      node.position.x !== current[index]?.position.x || node.position.y !== current[index]?.position.y
    ));
    if (next.length !== current.length || moved) recordEdit(cardGesture.current);
    if (changes.some((change) => change.type === "position" && change.dragging === false)) cardGesture.current = undefined;
    setNodes(next);
    if (!measured.size) return;
    for (const card of nodesRef.current) {
      if (measured.has(card.id) && card.measured?.height) resizedCards.current.add(card.id);
    }
    if (layoutFrame.current === null) {
      // Wait for React Flow to apply the measured sizes before moving adjacent cards.
      layoutFrame.current = requestAnimationFrame(() => {
        layoutFrame.current = null;
        const resized = resizedCards.current;
        resizedCards.current = new Set();
        setNodes((current) => separateMeasuredCards(current, resized));
      });
    }
  }, [getZoom, recordEdit, setNodes]);

  const applyHistory = useCallback((direction: HistoryDirection) => {
    if (operationInProgress.current || captureActive.current || cardGesture.current || rangeGesture.current) return;
    const current = nodesRef.current;
    const entry = history.step(direction, { nodes: current, bpm: masterBpmRef.current });
    if (!entry) return;
    cancelMidiLearning();
    cancelLayout();
    const present = new Map(current.map((node) => [node.id, node]));
    const retained = new Set(entry.nodes.map((node) => node.id));
    for (const node of current) {
      if (!retained.has(node.id)) {
        stopSoundThing(node.id);
        stopDrumRack(node.id);
      }
    }
    const restored = entry.nodes.map((node) => {
      const old = present.get(node.id);
      const oldData = old?.data;
      const sameAudio = oldData?.sourceId === node.data.sourceId && sameTempoClock(oldData?.tempo, node.data.tempo);
      if (oldData && oldData.rack && (!sameAudio || oldData.rack !== node.data.rack || oldData.volumeDb !== node.data.volumeDb)) {
        stopDrumRack(node.id);
      }
      const sameLoop = oldData && oldData.tempo === node.data.tempo && oldData.loop && node.data.loop
        && (oldData.overdubs || node.data.overdubs)
        && (oldData.overdubs?.[0]?.sourceId ?? oldData.sourceId) === (node.data.overdubs?.[0]?.sourceId ?? node.data.sourceId);
      const swapped = !sameAudio && sameLoop && oldData.playing && swapLoopAudio(node.id, node.data.sourceId, node.data);
      if (sameAudio && oldData) {
        const changed = changedPlayback(oldData, node.data);
        if (Object.keys(changed).length) updateSoundThingSettings(node.id, changed);
        const difference = (node.data.tempo?.offsetBeats ?? 0) - (oldData.tempo?.offsetBeats ?? 0);
        if (node.data.tempo && difference) {
          cancelOverdub(node.id);
          updateSoundThingBeatOffset(node.id, node.data, node.data.tempo, difference);
        }
      } else if (oldData && !swapped && !(sameLoop && oldData.paused)) {
        stopSoundThing(node.id);
      }
      const live = nodesRef.current.find((liveNode) => liveNode.id === node.id)?.data;
      return { ...node, measured: old?.measured, selected: old?.selected ?? node.selected, dragging: false,
        data: { ...node.data, playing: (sameAudio || Boolean(swapped)) && Boolean(live?.playing),
          paused: (sameAudio || Boolean(sameLoop)) && Boolean(live?.paused) } };
    });
    setArmedId((id) => id && retained.has(id) ? id : null);
    if (entry.bpm !== masterBpmRef.current) {
      masterBpmRef.current = entry.bpm;
      setMasterBpm(entry.bpm);
      setMasterTempo(entry.bpm);
    }
    setNodes(restored);
    refreshHistoryControls();
  }, [cancelLayout, cancelMidiLearning, cancelOverdub, captureActive, history, refreshHistoryControls, setNodes]);

  useEffect(() => {
    function endRange(event: PointerEvent) {
      if (rangeGesture.current?.pointer === event.pointerId) rangeGesture.current = null;
    }
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.isComposing || (!event.ctrlKey && !event.metaKey)
        || (event.target instanceof Element && event.target.closest("input:not([type=range]), select, textarea, [contenteditable]"))) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      if (operationInProgress.current) return;
      event.preventDefault();
      applyHistory(key === "y" || event.shiftKey ? "redo" : "undo");
    }
    const clearRange = () => { rangeGesture.current = null; };
    window.addEventListener("blur", clearRange);
    window.addEventListener("pointerup", endRange);
    window.addEventListener("pointercancel", endRange);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("blur", clearRange);
      window.removeEventListener("pointerup", endRange);
      window.removeEventListener("pointercancel", endRange);
      window.removeEventListener("keydown", keydown);
    };
  }, [applyHistory]);

  const readWorkspace = useCallback((): WorkspaceSnapshot => {
    const snapshot = {
      soundThings: storedSoundThings(nodesRef.current), masterBpm: masterBpmRef.current, routing: canvasRouting(nodesRef.current),
    };
    return { ...snapshot, hasUnsavedChanges: snapshotKey(snapshot) !== lastSavedWorkspace.current };
  }, []);

  const duplicate = useCallback((id: string) => {
    const original = nodesRef.current.find((node) => node.id === id);
    if (!original) return;
    const copy: SoundThingNode = {
      ...original,
      id: crypto.randomUUID(),
      selected: original.data.instrument || original.data.rack ? false : original.selected,
      position: { x: original.position.x + defaultCardWidth + 40, y: original.position.y + 45 },
      data: {
        ...original.data,
        playbackRate: 1,
        volumeDb: -6,
        loop: false,
        midiBindings: undefined,
        playing: false,
        paused: false,
      },
    };
    editNodes((current) => appendCard(current, copy));
  }, [editNodes]);

  const createInstrument = useCallback((id: string) => {
    const original = nodesRef.current.find((node) => node.id === id);
    if (!original || original.data.instrument || original.data.rack || operationInProgress.current) return;
    const copy: SoundThingNode = {
      id: crypto.randomUUID(), type: "soundThing", selected: true,
      position: { x: original.position.x + defaultCardWidth + 40, y: original.position.y + 45 },
      data: { ...original.data, instrument: defaultInstrument, parts: undefined, overdubs: undefined,
        midiBindings: undefined, overdubSource: undefined, playing: false, paused: false },
    };
    editNodes((current) => appendCard(current.map((node) => node.selected ? { ...node, selected: false } : node), copy));
    setMessage("");
  }, [editNodes]);

  const createRack = useCallback((id: string) => {
    const original = nodesRef.current.find((node) => node.id === id);
    if (!original || original.data.instrument || original.data.rack || operationInProgress.current) return;
    const { sourceId, sampleStart, sampleEnd, tempo } = original.data;
    const audio = getDecodedAudio(sourceId);
    if (!audio) { setMessage("The source audio could not be loaded."); return; }
    const range = normalizePlaybackSettings({ sampleStart, sampleEnd }, audio.duration);
    const initial = normalizeDrumRack(undefined, range.sampleStart, range.sampleEnd);
    initial.bpm = tempo?.originalBpm ?? masterBpmRef.current;
    const rack = sliceRack(initial, range.sampleStart, range.sampleEnd, audio);
    const copy: SoundThingNode = {
      id: crypto.randomUUID(), type: "soundThing", selected: true,
      position: { x: original.position.x + defaultCardWidth + 40, y: original.position.y + 45 },
      data: { ...original.data, ...range, duration: audio.duration, volumeDb: original.data.volumeDb, tempo: undefined,
        fadeIn: undefined, fadeOut: undefined, parts: undefined, overdubs: undefined, midiBindings: undefined,
        overdubSource: undefined, rack, playing: false, paused: false },
    };
    editNodes((current) => appendCard(current.map((node) => node.selected ? { ...node, selected: false } : node), copy));
  }, [editNodes]);

  const updateRack = useCallback((id: string, rack: DrumRackSettings) => {
    stopDrumRack(id);
    editNodes((current) => current.map((node) => node.id === id ? { ...node, data: { ...node.data, rack } } : node));
  }, [editNodes]);

  const changePadPage = useCallback((id: string, page: number) => {
    setNodes((current) => current.map((node) => node.id === id && node.data.padPage !== page
      ? { ...node, data: { ...node.data, padPage: page } } : node));
  }, [setNodes]);

  const appendOrEditParts = useCallback(async (id: string, parts: AudioRegion[], incoming?: {
    part: AudioRegion; fades: SampleFades; baseFades?: SampleFades;
  }) => {
    if (parts.length === 0 || parts.length + Number(Boolean(incoming)) > maxParts) { setMessage(`A card can hold up to ${maxParts} regions.`); return; }
    if (!beginOperation("Combining regions…")) return;
    try {
      if (incoming) {
        const added = await renderDraggedFades(incoming.part, incoming.fades);
        if (!added) return;
        if (incoming.baseFades) {
          const base = await renderDraggedFades(parts[0], incoming.baseFades);
          if (!base) return;
          parts = [base, ...parts.slice(1), added];
        } else parts = [...parts, added];
      }
      const audio = await manageAudio(await renderParts(parts, getDecodedAudio), "Combined regions.wav");
      if (!audio) return;
      stopSoundThing(id);
      editNodes((current) => current.map((node) => node.id === id ? {
        ...node, data: { ...node.data, ...audio, ...normalizePlaybackSettings({ playbackRate: node.data.playbackRate, volumeDb: node.data.volumeDb, loop: node.data.loop }, audio.duration),
          ...(incoming?.baseFades && { fadeIn: undefined, fadeOut: undefined }), parts, overdubs: undefined, tempo: undefined, playing: false, paused: false },
      } : node));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not combine the regions.");
    } finally { finishOperation(); }
  }, [beginOperation, finishOperation, editNodes]);

  const writeCardAudio = useCallback(async (id: string, load: () => Promise<ManagedAudio | null>) => {
    if (captureActive.current?.cardId === id || !beginOperation("Preparing audio…")) return;
    cancelMidiLearning(id);
    try {
      const audio = await load();
      if (!audio) return;
      editNodes((current) => current.map((node) => node.id === id && !node.data.sourceId ? {
        ...node, data: { ...node.data, ...wholeAudio(audio), midiBindings: undefined, loopRecording: undefined },
      } : node));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load the sound.");
    } finally { finishOperation(); }
  }, [beginOperation, cancelMidiLearning, captureActive, finishOperation, editNodes]);

  const loadCardFile = useCallback((id: string, file: File) => void writeCardAudio(id, () => manageAudio(file, file.name)), [writeCardAudio]);
  const generateCardAudio = useCallback((id: string, shape: WaveShape, drawing: Float32Array, seconds: number, frequency: number) => {
    void writeCardAudio(id, async () => manageAudio(await generateWave(shape, drawing, seconds, frequency), `${shape === "Draw" ? "Drawn waveform" : shape}.wav`));
  }, [writeCardAudio]);

  const dropOnCard = useCallback(async (transfer: DataTransfer, id?: string, slot?: number) => {
    if (id === undefined || operationInProgress.current) return;
    const fromId = transfer.getData(cardAudioType);
    const file = transfer.files[0];
    const region = draggedRegion(nodesRef.current.find((node) => node.id === fromId)?.data, transfer);
    const into = nodesRef.current.find((node) => node.id === id)?.data;
    if (!into || captureActive.current?.cardId === id) return;
    if (slot !== undefined && into.rack) {
      const rack = into.rack;
      if (slot >= rackPadCount(rack) || (fromId === id && readDraggedPad(transfer) === slot)
        || (!region && !file) || !beginOperation("Loading pad…")) return;
      try {
        const audio = region ? null : await manageAudio(file, file.name);
        const part = region?.part ?? (audio && { sourceId: audio.sourceId, name: audio.sourceName, start: 0, end: audio.duration });
        if (part) {
          const pad = rack.samples?.[slot] ?? rack.pads[slot];
          updateRack(id, { ...rack, samples: { ...rack.samples, [slot]: {
            ...part, ...padVoiceSettings(pad), ...region?.fades, volumeDb: pad?.volumeDb ?? 0, choke: pad?.choke ?? 0,
          } } });
        }
      } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load pad audio."); }
      finally { finishOperation(); }
      return;
    }
    if (into.rack || into.instrument || fromId === id) return;
    if (region) {
      if (into.sourceId) {
        await appendOrEditParts(id, into.parts ?? [selectedRegion(into)], {
          part: region.part, fades: region.fades, baseFades: into.parts ? undefined : normalizeSampleFades(into),
        });
      } else {
        cancelMidiLearning(id);
        editNodes((current) => current.map((node) => node.id === id ? {
          ...node, data: { ...node.data, sourceId: region.part.sourceId, sourceName: region.part.name, duration: region.duration,
            waveform: region.waveform, midiBindings: undefined, loopRecording: undefined,
            ...normalizePlaybackSettings({ sampleStart: region.part.start, sampleEnd: region.part.end, ...region.fades }, region.duration) },
        } : node));
      }
    } else if (file && !into.sourceId) loadCardFile(id, file);
    else if (file) setMessage("Drop files on a blank card, drum pad, or the canvas.");
  }, [appendOrEditParts, beginOperation, cancelMidiLearning, captureActive, finishOperation, loadCardFile, editNodes, updateRack]);

  const editSoundAudio = useCallback(async (id: string, edit: AudioEdit, slot?: number) => {
    const node = nodesRef.current.find((entry) => entry.id === id);
    if (!node?.data.sourceId) return;
    const { data } = node;
    const { rack, instrument } = data;
    const sample = slot === undefined ? undefined : rack?.samples?.[slot];
    const pad = slot === undefined ? undefined : sample ?? rack?.pads[slot];
    const status = edit === "reverse" ? "Reversing audio…" : edit === "keep-selection" ? "Keeping selection…"
      : "silenceSelection" in edit ? "Silencing audio…" : "Adding a gap…";
    if ((rack && (!pad || edit === "keep-selection")) || !beginOperation(status)) return;
    cancelOverdub(id);
    try {
      const keepParts = !rack && !instrument;
      const sourceId = sample?.sourceId ?? data.sourceId;
      const originalName = sample?.name ?? data.sourceName;
      const original = getDecodedAudio(sourceId);
      if (!original) throw new Error("The audio source could not be loaded.");
      const trim = selectedRegion(data);
      const padRange = pad && rack && slot !== undefined ? {
        sourceId, name: originalName, start: pad.start,
        end: Math.min(original.duration, sample?.end ?? rack.pads[slot + 1]?.start ?? data.sampleEnd),
      } : undefined;
      const full = padRange ?? { ...trim, start: 0, end: original.duration };

      function applyAudio(audio: ManagedAudio, parts?: AudioRegion[], settings?: PlaybackSettings) {
        if (rack && pad && slot !== undefined) {
          updateRack(id, { ...rack, samples: { ...rack.samples, [slot]: {
            ...padVoiceSettings(pad), sourceId: audio.sourceId, name: audio.sourceName, start: 0, end: audio.duration, volumeDb: pad.volumeDb, choke: pad.choke,
          } } });
        } else {
          stopSoundThing(id);
          editNodes((current) => current.map((entry) => entry.id === id ? {
            ...entry, data: { ...entry.data, ...audio, ...settings, parts: parts?.length ? parts : undefined,
              overdubs: undefined, playing: false, paused: false },
          } : entry));
        }
      }

      if (typeof edit === "string") {
        const reverse = edit === "reverse";
        const range = reverse ? full : trim;
        const audio = await manageAudio(renderAudioRange(original, range.start, range.end, reverse), originalName);
        if (!audio) return;
        const parts = data.parts && rebaseAudioParts(data.parts, audio.sourceId, range.start, audio.duration, reverse);
        const region = reverse ? {
          sampleStart: audio.duration - data.sampleEnd, sampleEnd: audio.duration - data.sampleStart,
          loopStart: audio.duration - data.loopEnd, loopEnd: audio.duration - data.loopStart,
        } : { sampleStart: 0, sampleEnd: audio.duration, loopStart: data.loopStart - trim.start, loopEnd: data.loopEnd - trim.start };
        applyAudio(audio, parts, normalizePlaybackSettings({ ...data, ...region }, audio.duration));
        return;
      }

      if ("silenceSelection" in edit) {
        const selection = padRange ?? trim;
        const wav = renderSilencedAudio(original, selection.start, selection.end, edit.smoothEdges, full.start, full.end);
        const edited = await manageAudio(wav, originalName);
        if (!edited) return;
        const parts = data.parts && await silenceClips(data.parts, trim.start, trim.end, edit.smoothEdges);
        if (data.parts && !parts) return;
        applyAudio(edited, parts);
        return;
      }

      const silence = createSilence(edit.lengthMs);
      const name = `Silence · ${edit.lengthMs} ms`;
      const gap: AudioRegion = { sourceId: "", name, start: 0, end: silence.duration };
      const sourceParts = data.parts ?? [full];
      const split = "afterRegion" in edit ? { parts: sourceParts, after: edit.afterRegion }
        : edit.at === full.end ? { parts: sourceParts, after: sourceParts.length - 1 }
        : splitSequenceForSilence(sourceParts, edit.at - full.start);
      let parts = joinWithSilence(split.parts, split.after, gap, edit.smoothEdges);

      if (keepParts) {
        const stored = await manageAudio(encodeWave([silence.getChannelData(0)], silence.sampleRate), name);
        if (!stored) return;
        parts = parts.map((part) => part === gap ? { ...part, sourceId: stored.sourceId, end: stored.duration } : part);
      }
      const wav = await renderParts(parts, (sourceId) => sourceId === "" ? silence : getDecodedAudio(sourceId));
      const audio = await manageAudio(wav, originalName);
      if (!audio) return;
      const { playbackRate, volumeDb, loop, fadeIn, fadeOut } = data;
      applyAudio(audio, keepParts ? parts : undefined, normalizePlaybackSettings({ playbackRate, volumeDb, loop, fadeIn, fadeOut }, audio.duration));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not edit the audio.");
    } finally { finishOperation(); }
  }, [beginOperation, cancelOverdub, editNodes, finishOperation, updateRack]);

  const playPad = useCallback(async (id: string, index: number) => {
    const node = nodesRef.current.find((entry) => entry.id === id);
    const rack = node?.data.rack;
    if (!rack || operationInProgress.current) return;
    try {
      await resumeAudioEngine();
      const current = nodesRef.current.find((entry) => entry.id === id)?.data;
      if (current?.rack === rack && !operationInProgress.current) return triggerDrumPad({ ...current, id, rack }, index, 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not play the pad.");
    }
  }, []);

  const makeNode = useCallback((stored: StoredSoundThing): SoundThingNode => {
    const normalized = normalizeStoredSoundThing(stored);
    const settings = normalizePlaybackSettings(normalized, normalized.duration);
    return {
      id: normalized.id,
      type: "soundThing",
      position: normalized.position,
      data: {
        sourceId: normalized.sourceId,
        sourceName: normalized.sourceName,
        duration: normalized.duration,
        waveform: normalized.waveform,
        ...settings,
        instrument: normalized.instrument,
        rack: normalized.rack,
        parts: normalized.parts,
        overdubs: normalized.overdubs,
        overdubSource: normalized.overdubSource,
        midiBindings: normalized.midiBindings,
        loopRecording: normalized.loopRecording,
        tempo: normalized.tempo,
        playing: false,
        paused: false,
        onPlay: play,
        onPause: pause,
        onStop: stop,
        onUndoOverdub: undoOverdub,
        onOverdub: overdub,
        onOverdubSource: setOverdubSource,
        onLoopRecordingChange: changeLoopRecording,
        onDuplicate: duplicate,
        onCreateInstrument: createInstrument,
        onCreateRack: createRack,
        onRackChange: updateRack,
        onPadPlay: playPad,
        onPadPage: changePadPage,
        onAudioDrop: dropOnCard,
        onLoadFile: loadCardFile,
        onGenerate: generateCardAudio,
        onPartsChange: appendOrEditParts,
        onAudioEdit: editSoundAudio,
        onArm: toggleArm,
        onInstrumentChange: updateInstrument,
        onPianoError: setMessage,
        onTempoChange: updateTempo,
        onSettingsChange: updateSettings,
        onFilterChange: updateFilter,
      },
    };
  }, [appendOrEditParts, changeLoopRecording, changePadPage, createInstrument, createRack, dropOnCard, duplicate, editSoundAudio, generateCardAudio, loadCardFile,
    overdub, pause, play, playPad, setOverdubSource, stop, toggleArm, undoOverdub, updateFilter, updateInstrument, updateRack, updateSettings, updateTempo]);

  const makeFilter = useCallback(({ id, name, position, settings }: StoredFilter): SoundThingNode => {
    const node = makeNode({ id, sourceId: "", sourceName: name, duration: 0, waveform: [], position,
      ...normalizePlaybackSettings({}, 0), mode: "empty" });
    return { ...node, data: { ...node.data, filter: settings } };
  }, [makeNode]);

  const applyWorkspace = useCallback((snapshot: WorkspaceSnapshot, audio: Map<string, PreparedAudioSource>) => {
    cancelLayout();
    cancelMidiLearning();
    history.clear();
    cardGesture.current = undefined;
    rangeGesture.current = null;
    refreshHistoryControls();
    const outputs = new Map(snapshot.routing?.routes.map(({ soundId, filterId }) => [soundId, filterId]));
    const nextNodes: SoundThingNode[] = snapshot.soundThings.map((stored) => {
      const source = audio.get(stored.sourceId);
      const node = makeNode((stored.mode === "instrument" || stored.mode === "drumRack") && source ? { ...stored, duration: source.duration } : stored);
      return { ...node, data: { ...node.data, outputFilterId: outputs.get(node.id) } };
    });
    nextNodes.push(...(snapshot.routing?.filters ?? []).map(makeFilter));
    setTarget(null);
    setArmedId(null);
    const bpm = snapshot.masterBpm ?? defaultBpm;
    masterBpmRef.current = bpm;
    setMasterBpm(bpm);
    disposeAudioEngine(bpm);
    for (const [sourceId, source] of audio) retainAudioSource(sourceId, source);
    lastSavedWorkspace.current = snapshot.hasUnsavedChanges ? null
      : snapshotKey({ masterBpm: bpm, soundThings: storedSoundThings(nextNodes), routing: canvasRouting(nextNodes) });

    setNodes(nextNodes);
  }, [cancelLayout, cancelMidiLearning, history, makeFilter, makeNode, refreshHistoryControls, setNodes, setTarget]);

  const addFiles = useCallback(async (files: FileList | File[], position: { x: number; y: number }) => {
    if (operationInProgress.current) return;
    const audioFiles = Array.from(files).filter((file) =>
      file.type.startsWith("audio/") || /\.(wav|mp3|ogg|oga|flac|m4a|aac|aiff?)$/i.test(file.name),
    );
    if (audioFiles.length === 0) {
      setMessage("No supported audio file found. Try WAV, MP3, OGG, FLAC, M4A, or AIFF.");
      return;
    }

    if (!beginOperation("Importing audio…")) return;
    const batch: SoundThingNode[] = [];
    for (const file of audioFiles) {
      try {
        const audio = await manageAudio(file, file.name);
        if (!audio) {
          setMessage(`Skipped ${file.name}.`);
          continue;
        }
        const stored: StoredSoundThing = {
          id: crypto.randomUUID(),
          ...wholeAudio(audio),
          position,
        };
        batch.push(makeNode(stored));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : `Could not import ${file.name}.`);
      }
    }
    if (batch.length) editNodes((current) => batch.reduce(appendCard, current));
    finishOperation();
  }, [beginOperation, editNodes, finishOperation, makeNode]);

  const placeCard = useCallback(() => {
    const center = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const origin = { x: center.x - defaultCardWidth / 2, y: center.y - 180 };
    const candidates = [
      origin,
      { x: origin.x - defaultCardWidth - 30, y: origin.y },
      { x: origin.x + defaultCardWidth + 30, y: origin.y },
      { x: origin.x, y: origin.y - 450 },
      { x: origin.x, y: origin.y + 450 },
    ];
    return candidates.find((position) => {
      const top = flowToScreenPosition(position);
      const right = flowToScreenPosition({ x: position.x + defaultCardWidth, y: position.y + 310 });
      return top.x >= 12 && top.y >= 112 && right.x <= window.innerWidth - 12 && right.y <= window.innerHeight - 44
        && nodesRef.current.every((node) => (
          position.x + defaultCardWidth + 16 <= node.position.x || node.position.x + (node.measured?.width ?? defaultCardWidth) + 16 <= position.x
          || position.y + 436 <= node.position.y || node.position.y + (node.measured?.height ?? 420) + 16 <= position.y
        ));
    }) ?? { x: origin.x + 24, y: origin.y + 24 };
  }, [flowToScreenPosition, screenToFlowPosition]);

  const newCard = useCallback(() => {
    if (operationInProgress.current) return;
    const node = makeNode({ id: crypto.randomUUID(), sourceId: "", sourceName: "Blank sound", duration: 0,
      waveform: [], ...normalizePlaybackSettings({}, 0), mode: "empty", position: placeCard() });
    editNodes((current) => appendCard(current.map((card) => card.selected ? { ...card, selected: false } : card), { ...node, selected: true }));
  }, [makeNode, placeCard, editNodes]);

  const addFilter = useCallback(() => {
    if (operationInProgress.current) return;
    const names = new Set(nodesRef.current.filter((node) => node.data.filter).map((node) => node.data.sourceName));
    let index = 1;
    while (names.has(`Filter ${index}`)) index += 1;
    const card = makeFilter({ id: crypto.randomUUID(), name: `Filter ${index}`, position: placeCard(), settings: defaultFilter });
    editNodes((current) => appendCard(current.map((node) => node.selected ? { ...node, selected: false } : node), { ...card, selected: true }));
  }, [editNodes, makeFilter, placeCard]);

  const addRecording = useCallback(async (file: File) => {
    if (!beginOperation("Preparing recording…")) { setMessage("The recording is ready. Choose Add recorded take when the current operation finishes."); return false; }
    try {
      const audio = await manageAudio(file, file.name);
      if (!audio) return false;
      const node = makeNode({ id: crypto.randomUUID(), ...wholeAudio(audio), position: placeCard() });
      editNodes((current) => appendCard(current.map((card) => card.selected ? { ...card, selected: false } : card), { ...node, selected: true }));
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The recording could not be added.");
      return false;
    } finally { finishOperation(); }
  }, [beginOperation, finishOperation, makeNode, placeCard, editNodes]);

  useEffect(() => {
    let cancelled = false;
    const access = openWorkspaceAccess();
    workspaceAccess.current = access;
    function releaseOnExit(event: PageTransitionEvent) {
      if (!event.persisted) access.close();
    }
    window.addEventListener("pagehide", releaseOnExit);
    async function restore() {
      try {
        await access.ready;
        if (cancelled) return;
        const { current, previous } = await loadWorkspaces();
        if (cancelled) return;
        setHasPreviousWorkspace(previous !== null);
        let audio: Map<string, PreparedAudioSource>;
        try {
          audio = await prepareWorkspaceAudio(current);
        } catch (error) {
          if (!cancelled) applyWorkspace(current, new Map());
          throw error;
        }
        if (cancelled) return;
        applyWorkspace(current, audio);
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Could not restore the saved workspace.");
      } finally {
        if (!cancelled) {
          try {
            await backfillSourceHashes();
          } catch {
            if (!cancelled) setMessage("Some older audio sources could not be indexed for reuse.");
          }
          if (!cancelled) finishOperation();
        }
      }
    }
    void restore();
    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", releaseOnExit);
      access.close();
    };
  }, [applyWorkspace, finishOperation]);

  const saveProject = useCallback(async (cleanUnused = false) => {
    if (!beginOperation("Saving project…")) return;
    try {
      const { soundThings: stored, masterBpm = defaultBpm, routing } = readWorkspace();
      const sources = await loadAudioSources([...referencedSourceIds(stored)]);
      const project = await createProjectFile(stored, sources, masterBpm, routing);
      await saveWorkspace(stored, masterBpm, routing);
      lastSavedWorkspace.current = snapshotKey({ masterBpm, soundThings: stored, routing });
      const url = URL.createObjectURL(project);
      const link = document.createElement("a");
      link.href = url;
      link.download = `soundthing-${new Date().toISOString().replace(/[:.]/g, "-")}.soundthing`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      const saved = `Saved and downloaded a project containing ${stored.length} sound thing(s).`;
      if (!cleanUnused) {
        setMessage(saved);
        return;
      }
      setBusy("Checking unused audio…");
      try {
        const result = await workspaceAccess.current?.exclusively(async () => {
          if (hasAudioInUse()) return "Stop playback, including paused sounds, before cleaning audio.";
          const protectedCards = [...stored, ...history.snapshots().flatMap((entry) => storedSoundThings(entry.nodes))];
          const unused = await listUnusedAudioSources(protectedCards);
          if (unused.length === 0) return "There is no unused audio to remove.";
          const noun = unused.length === 1 ? "audio source" : "audio sources";
          if (!window.confirm(
            `Remove ${unused.length} unused ${noun} from this browser? Close any older SoundThing tabs before continuing.`,
          )) return "Kept the unused audio.";
          const removed = await deleteUnusedAudioSources(unused, protectedCards);
          releaseAudioSources(removed);
          return `Removed ${removed.length} unused ${removed.length === 1 ? "audio source" : "audio sources"}.`;
        });
        const feedback = result === null
          ? "Close the other SoundThing tabs to clean unused audio."
          : result ?? "Audio cleanup is unavailable in this browser.";
        setMessage(`${saved} ${feedback}`);
      } catch {
        setMessage(`${saved} Audio cleanup could not finish.`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Project could not be saved.");
    } finally {
      finishOperation();
    }
  }, [beginOperation, finishOperation, history, readWorkspace]);

  const openProject = useCallback(async (file: File) => {
    if (captureActive.current || !beginOperation("Opening project…")) return;
    try {
      const project = await readProjectFile(file);
      const previous = readWorkspace();
      if (previous.hasUnsavedChanges && !window.confirm(
        "Open this project? Your unsaved canvas will be kept under Restore previous workspace.",
      )) {
        setMessage("Kept the current workspace.");
        return;
      }
      const sourceIdMap = new Map<string, string>();
      const audio = new Map<string, PreparedAudioSource>();
      const audioByHash = new Map<string, PreparedAudioSource>();
      const importedSources: AudioSourceRecord[] = [];

      for (const source of project.audioSources) {
        const newId = crypto.randomUUID();
        const bytes = await source.blob.arrayBuffer();
        const contentHash = await hashAudioBytes(bytes);
        let decoded = audioByHash.get(contentHash);
        if (!decoded) {
          try {
            decoded = await prepareAudioSource(bytes);
          } catch (error) {
            throw new Error(`Audio in "${source.name}" could not be decoded.`, { cause: error });
          }
          if (!confirmLargeAudio(source.name, decoded)) {
            setMessage("Kept the current workspace.");
            return;
          }
          audioByHash.set(contentHash, decoded);
        }
        sourceIdMap.set(source.id, newId);
        audio.set(newId, decoded);
        importedSources.push({
          ...source,
          id: newId,
          contentHash,
          duration: decoded.duration,
          waveform: decoded.waveform,
        });
      }

      const importedThings = project.soundThings.map((thing) => remapSources(thing, sourceIdMap));
      const result = await replaceWorkspace({ soundThings: importedThings, hasUnsavedChanges: false, masterBpm: project.masterBpm, routing: project.routing }, previous, importedSources);
      const resolvedAudio = new Map(Array.from(audio, ([id, source]) => [result.remappedIds.get(id)!, source]));
      applyWorkspace(result.current, resolvedAudio);
      setHasPreviousWorkspace(true);
      setMessage(`Opened ${file.name}: ${importedThings.length} sound thing(s) and ${resolvedAudio.size} audio source(s).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Project could not be opened.");
    } finally {
      finishOperation();
    }
  }, [applyWorkspace, beginOperation, captureActive, finishOperation, readWorkspace]);

  const restorePreviousWorkspace = useCallback(async () => {
    if (captureActive.current || !beginOperation("Restoring previous workspace…")) return;
    try {
      const { previous } = await loadWorkspaces();
      if (!previous) {
        setHasPreviousWorkspace(false);
        setMessage("There is no previous workspace to restore.");
        return;
      }
      const current = readWorkspace();
      if (current.hasUnsavedChanges && !window.confirm(
        "Restore the previous workspace? Your unsaved canvas will take its place in the recovery slot.",
      )) {
        setMessage("Kept the current workspace.");
        return;
      }
      const audio = await prepareWorkspaceAudio(previous);
      const restored = await replaceWorkspace(previous, current);
      applyWorkspace(restored.current, audio);
      setMessage("Restored the previous workspace.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not restore the previous workspace.");
    } finally {
      finishOperation();
    }
  }, [applyWorkspace, beginOperation, captureActive, finishOperation, readWorkspace]);

  const onDrop = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (operationInProgress.current) return;
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const id = event.dataTransfer.getData(cardAudioType);
    const region = draggedRegion(nodesRef.current.find((node) => node.id === id)?.data, event.dataTransfer);
    if (region) {
      const card = makeNode({ id: crypto.randomUUID(), sourceId: region.part.sourceId, sourceName: region.part.name, duration: region.duration,
        waveform: region.waveform, ...normalizePlaybackSettings({ sampleStart: region.part.start, sampleEnd: region.part.end, ...region.fades }, region.duration), position });
      editNodes((current) => appendCard(current, card));
    } else if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files, position);
  }, [addFiles, makeNode, screenToFlowPosition, editNodes]);

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, []);

  const openPicker = () => fileInput.current?.click();

  return (
    <main className="app-shell" onPointerDownCapture={(event) => {
      if (event.button === 0 && event.target instanceof HTMLInputElement && event.target.type === "range") {
        rangeGesture.current = { pointer: event.pointerId, key: Symbol() };
      }
    }}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-symbol">s</span>
          <div><strong>soundThing</strong><small>playable canvas · prototype 0.34.0</small></div>
        </div>
        <div className="toolbar">
          <label className="master-tempo">BPM <BpmInput label="Master BPM" value={masterBpm} disabled={busy !== null || Boolean(loopCapture.status?.fixed)} onChange={(bpm) => {
            if (bpm === undefined || bpm === masterBpmRef.current || operationInProgress.current || captureActive.current?.fixed) return;
            recordEdit();
            masterBpmRef.current = bpm;
            setMasterBpm(bpm);
            setMasterTempo(bpm);
            setNodes(nodesRef.current);
          }} /></label>
          <button className="toolbar-button" disabled={busy !== null || capturing} onClick={() => projectInput.current?.click()}>Open project</button>
          {hasPreviousWorkspace && (
            <button className="toolbar-button" disabled={busy !== null || capturing} onClick={() => void restorePreviousWorkspace()}>
              Restore previous workspace
            </button>
          )}
          <input
            ref={projectInput}
            className="hidden-input"
            type="file"
            accept=".soundthing,.zip,application/zip"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void openProject(file);
              event.target.value = "";
            }}
          />
          <button className="toolbar-button" disabled={busy !== null} onClick={openPicker}>＋ Import audio</button>
          <button className="toolbar-button" disabled={busy !== null} onClick={newCard}>New card</button>
          <button className="toolbar-button" disabled={busy !== null} onClick={addFilter}>Add filter</button>
          <div className="history-controls" role="group" aria-label="Edit history">
            <button type="button" className="toolbar-button" title="Undo (Ctrl or Command + Z)" aria-label="Undo"
              disabled={busy !== null || capturing || (historyControls !== "undo" && historyControls !== "both")} onClick={() => applyHistory("undo")}>↶</button>
            <button type="button" className="toolbar-button" title="Redo (Ctrl + Y or Shift + Ctrl / Command + Z)" aria-label="Redo"
              disabled={busy !== null || capturing || (historyControls !== "redo" && historyControls !== "both")} onClick={() => applyHistory("redo")}>↷</button>
          </div>
          <RecordingControl disabled={busy !== null} onRecorded={addRecording} onError={setMessage} />
          <input
            ref={fileInput}
            className="hidden-input"
            type="file"
            accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a,.aiff"
            multiple
            onChange={(event) => {
              if (event.target.files) {
                addFiles(event.target.files, screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }));
                event.target.value = "";
              }
            }}
          />
          <button className="toolbar-button primary" disabled={busy !== null} onClick={() => void saveProject()}>Save project</button>
          <button className="toolbar-button" disabled={busy !== null} onClick={() => void saveProject(true)}>
            Save and clean unused audio
          </button>
          {(midi.enabled || nodes.some((node) => node.data.instrument || node.data.rack)) && (
            <div className="midi-controls">
              {!midi.enabled ? (
                <button className="toolbar-button" disabled={busy !== null || midi.pending} onClick={() => void midi.enable()}>
                  {midi.pending ? "Enabling MIDI…" : "Enable MIDI"}
                </button>
              ) : midi.input ? (
                <>
                  <select aria-label="MIDI input" value={midi.input.id} onChange={(event) => midi.setSelected(event.target.value)}>
                    {midi.inputs.map((input, index) => <option key={input.id} value={input.id}>{input.name || `MIDI input ${index + 1}`}</option>)}
                  </select>
                  <select aria-label="MIDI channel" value={midi.channel} onChange={(event) => midi.setChannel(Number(event.target.value))}>
                    <option value={0}>Omni</option>
                    {Array.from({ length: 16 }, (_, index) => <option key={index + 1} value={index + 1}>Ch {index + 1}</option>)}
                  </select>
                </>
              ) : <span role="status">No MIDI input</span>}
              {midi.enabled && !receiverId && nodes.some((node) => node.data.instrument || node.data.rack)
                && <span role="status">Select or arm an instrument</span>}
              {midi.error && <span role="status">{midi.error}</span>}
            </div>
          )}
        </div>
      </header>

      <section className="canvas-wrap" onDrop={onDrop} onDragOver={onDragOver}>
        <tempoPanel.Provider value={tempoPanelValue}>
          <instrumentRouting.Provider value={{ armedId: armed?.id ?? null, receiverId, midiInput: Boolean(midi.input) }}>
            <routingControls.Provider value={routingValue}>
            <loopCaptureContext.Provider value={captureValue}>
            <loopMidiContext.Provider value={midiControls}>
            <ReactFlow
              inert={busy !== null}
              deleteKeyCode={busy === null ? "Backspace" : null}
              nodes={nodes}
              edges={edges}
              isValidConnection={validConnection}
              onConnect={(wire) => { if (validConnection(wire)) setOutput(wire.source, wire.target); }}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onNodesDelete={(removed) => {
                const active = captureActive.current;
                for (const node of removed) cancelMidiLearning(node.id);
                if (active && removed.some((node) => node.id === active.cardId || node.id === active.sourceCardId)) {
                  cancelLoopCapture();
                }
                  for (const node of removed) {
                    stopSoundThing(node.id);
                    stopDrumRack(node.id);
                  }
                if (removed.some((node) => node.id === receiverId)) setTarget(null);
                setArmedId((id) => removed.some((node) => node.id === id) ? null : id);
              }}
              selectionOnDrag
              selectionMode={SelectionMode.Partial}
              panOnDrag={[1]}
              fitView
              minZoom={0.15}
              maxZoom={2}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#34302c" gap={28} size={1} />
              <Controls position="bottom-right" />
              <MiniMap position="bottom-left" pannable zoomable nodeColor="#a78368" maskColor="rgba(12, 11, 10, 0.7)" />
            </ReactFlow>
            </loopMidiContext.Provider>
            </loopCaptureContext.Provider>
            </routingControls.Provider>
          </instrumentRouting.Provider>
        </tempoPanel.Provider>
        {nodes.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">↳</div>
            <h1>Make a sound thing.</h1>
            <p>Drop an audio file here, or import one to get started.</p>
            <button className="toolbar-button primary" disabled={busy !== null} onClick={openPicker}>Choose an audio file</button>
          </div>
        )}
      </section>
      <footer className="statusbar">
        <span>{nodes.length} sound thing{nodes.length === 1 ? "" : "s"}</span>
        <span className="project-status" role="status">{busy ?? message}</span>
        <MasterMeter />
        <StorageStatus />
      </footer>
    </main>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Canvas />
    </ReactFlowProvider>
  );
}
