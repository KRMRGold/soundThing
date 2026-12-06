import {
  applyNodeChanges,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  SelectionMode,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type NodeChange,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import {
  disposeAudioEngine,
  getDecodedAudio,
  getSoundThingPlayhead,
  hasAudioInUse,
  normalizePlaybackSettings,
  pauseSoundThing,
  playSoundThing,
  prepareAudioSource,
  releaseAudioSources,
  resumeAudioEngine,
  retainAudioSource,
  setMasterTempo,
  stopDrumRack,
  stopSoundThing,
  triggerDrumPad,
  updateSoundThingSettings,
  type PlaybackSettings,
  type PreparedAudioSource,
} from "./audio/engine";
import { largeAudioSize } from "./audio/importSize";
import { appendCard, constrainCardMoves, separateMeasuredCards } from "./cardLayout";
import { EditHistory, type HistoryDirection } from "./editHistory";
import { defaultInstrument, normalizeInstrumentSettings, type InstrumentSettings } from "./audio/instrumentSettings";
import { normalizeDrumRack, padsPerPage, rackPadCount, sliceRack, type DrumRackSettings } from "./audio/drumRack";
import { createSilence, encodeWave, generateWave, insertionPoint, joinWithSilence, maxParts, renderParts, splitForSilence, splitSequenceForSilence,
  type AudioRegion, type SilenceInsertion, type WaveShape } from "./audio/sampleEditing";
import { useInstrumentPlayer } from "./audio/useInstrumentPlayer";
import { useMidiInput } from "./audio/useMidiInput";
import { defaultBpm, type SampleTempo } from "./audio/tempo";
import InstrumentControls from "./components/InstrumentControls";
import DrumRack from "./components/DrumRack";
import EmptySound from "./components/EmptySound";
import RecordingControl from "./components/RecordingControl";
import SilenceControls from "./components/SilenceControls";
import { cardAudioType, carriesAudio } from "./components/audioDrop";
import TempoControls, { BpmInput } from "./components/TempoControls";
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
  padPage?: number;
  onPlay: (id: string, sourceId: string, settings: PlaybackSettings, tempo?: SampleTempo) => void;
  onPause: (id: string) => void;
  onStop: (id: string) => void;
  onDuplicate: (id: string) => void;
  onCreateInstrument: (id: string) => void;
  onCreateRack: (id: string) => void;
  onRackChange: (id: string, rack: DrumRackSettings) => void;
  onPadPlay: (id: string, index: number) => void;
  onPadPage: (id: string, page: number) => void;
  onAudioDrop: (transfer: DataTransfer, id?: string, pad?: number) => void;
  onLoadFile: (id: string, file: File) => void;
  onGenerate: (id: string, shape: WaveShape, drawing: Float32Array, seconds: number, frequency: number) => void;
  onPartsChange: (id: string, parts: AudioRegion[]) => void;
  onSilence: (id: string, insertion: SilenceInsertion, slot?: number) => void;
  onArm: (id: string) => void;
  onInstrumentChange: (id: string, settings: Partial<InstrumentSettings>) => void;
  onTempoChange: (id: string, tempo: SampleTempo | undefined) => void;
  onSettingsChange: (id: string, settings: Partial<PlaybackSettings>) => void;
};

type SoundThingNode = Node<SoundThingData, "soundThing">;
type CanvasEdit = { nodes: SoundThingNode[]; bpm: number };

const playbackFields = ["playbackRate", "volumeDb", "loop", "sampleStart", "sampleEnd", "loopStart", "loopEnd"] as const;

function changedPlayback(current: PlaybackSettings, next: PlaybackSettings): Partial<PlaybackSettings> {
  return Object.fromEntries(playbackFields.filter((key) => current[key] !== next[key]).map((key) => [key, next[key]]));
}
const instrumentRouting = createContext<{ armedId: string | null; receiverId?: string; midiInput: boolean }>({ armedId: null, midiInput: false });
const masterTempo = createContext(defaultBpm);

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
  const readPlayhead = useCallback(() => getSoundThingPlayhead(id), [id]);
  const { armedId, receiverId, midiInput } = useContext(instrumentRouting);
  const masterBpm = useContext(masterTempo);
  const { instrument, rack } = data;
  const empty = !data.sourceId;
  const takesDrop = !rack && !instrument;
  const followsTempo = data.loop && data.tempo?.sync === "repitch";
  const updateRegion = (region: { sampleStart: number; sampleEnd: number }) => {
    data.onSettingsChange(id, region);
  };

  return (
    <article
      className={`sound-thing${rack ? " drum-rack" : instrument ? " instrument-card" : ""}`}
      aria-label={rack ? `Drum rack ${data.sourceName}` : instrument ? `Instrument ${data.sourceName}` : undefined}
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

      {empty ? <EmptySound onFile={(file) => data.onLoadFile(id, file)}
        onGenerate={(shape, drawing, seconds, frequency) => data.onGenerate(id, shape, drawing, seconds, frequency)} /> : rack ? (
        <DrumRack key={data.sourceId} rack={rack} audio={getDecodedAudio(data.sourceId)} waveform={data.waveform}
          duration={data.duration} start={data.sampleStart} end={data.sampleEnd}
          page={data.padPage ?? 0} onPage={(page) => data.onPadPage(id, page)} onDropSample={(index, transfer) => data.onAudioDrop(transfer, id, index)}
          onChange={(next) => data.onRackChange(id, next)} onPlay={(index) => data.onPadPlay(id, index)}
          onSilence={(slot, insertion) => data.onSilence(id, insertion, slot)} />
      ) : (
        <>
        <SamplerWaveform
          key={data.sourceId}
          audio={getDecodedAudio(data.sourceId)}
          waveform={data.waveform}
          duration={data.duration}
          sampleStart={data.sampleStart}
          sampleEnd={data.sampleEnd}
          playing={data.playing}
          paused={data.paused}
          readPlayhead={readPlayhead}
          onRegionChange={updateRegion}
        />

        <div className="sampler-readout nodrag">
          <span>IN {formatSampleTime(data.sampleStart)}</span>
          <span>OUT {formatSampleTime(data.sampleEnd)}</span>
          <span>LENGTH {formatSampleTime(data.sampleEnd - data.sampleStart)}</span>
        </div>

        <div className="setting-row nodrag nopan nowheel region-setting">
          <label htmlFor={`start-${id}`}>Start</label>
          <input
            id={`start-${id}`}
            type="range"
            min="0"
            max={data.duration}
            step="0.01"
            value={data.sampleStart}
            aria-valuetext={`${data.sampleStart.toFixed(2)} seconds`}
            onChange={(event) => updateRegion({
              sampleStart: Math.min(Number(event.target.value), data.sampleEnd - Math.min(0.01, data.duration)),
              sampleEnd: data.sampleEnd,
            })}
          />
          <output>{formatSampleTime(data.sampleStart)}</output>
        </div>
        <div className="setting-row nodrag nopan nowheel region-setting">
          <label htmlFor={`end-${id}`}>End</label>
          <input
            id={`end-${id}`}
            type="range"
            min="0"
            max={data.duration}
            step="0.01"
            value={data.sampleEnd}
            aria-valuetext={`${data.sampleEnd.toFixed(2)} seconds`}
            onChange={(event) => updateRegion({
              sampleStart: data.sampleStart,
              sampleEnd: Math.max(Number(event.target.value), data.sampleStart + Math.min(0.01, data.duration)),
            })}
          />
          <output>{formatSampleTime(data.sampleEnd)}</output>
        </div>

        {instrument ? (
          <InstrumentControls settings={instrument} onChange={(changes) => data.onInstrumentChange(id, changes)} />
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
          {!followsTempo && <div className="setting-row nodrag nopan nowheel">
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
          <TempoControls tempo={data.tempo} masterBpm={masterBpm} loop={data.loop} rate={data.playbackRate}
            onChange={(tempo) => data.onTempoChange(id, tempo)} />
          </>
        )}
        </>
      )}
      {!empty && <div className="setting-row nodrag nopan nowheel">
        <label htmlFor={`volume-${id}`}>Level</label>
        <input
          id={`volume-${id}`}
          type="range"
          min="-30"
          max="0"
          step="1"
          value={data.volumeDb}
          onChange={(event) => data.onSettingsChange(id, { volumeDb: Number(event.target.value) })}
        />
        <output>{data.volumeDb} dB</output>
      </div>}
      {!empty && !rack && <div className="card-source-actions nodrag nopan nowheel">
        <button type="button" draggable className="card-action drag-region" title="Drag the selected audio to a card, pad, or the canvas"
          onDragStart={(event) => { event.dataTransfer.setData(cardAudioType, id); event.dataTransfer.effectAllowed = "copy"; }}>Drag region</button>
        {!instrument && <button type="button" className="card-action" onClick={() => data.onCreateRack(id)}>Create drum rack</button>}
      </div>}
      {!empty && !rack && <SilenceControls start={data.sampleStart} end={data.sampleEnd} parts={data.parts}
        readPlayhead={data.playing || data.paused ? readPlayhead : undefined}
        onApply={(insertion) => data.onSilence(id, insertion)} />}
      {data.parts && <details className="combined-parts nodrag nopan nowheel">
        <summary>{data.parts.length} {data.parts.length === 1 ? "region" : "regions"}</summary>
        <ol>{data.parts.map((part, index, parts) => <li key={index}>
          <span title={part.name}>{part.name}</span>
          <button type="button" className="card-action" aria-label={`Move region ${index + 1} earlier`} disabled={index === 0} onClick={() => {
            const next = parts.slice();
            [next[index - 1], next[index]] = [next[index], next[index - 1]];
            data.onPartsChange(id, next);
          }}>↑</button>
          <button type="button" className="card-action" aria-label={`Remove region ${index + 1}`} disabled={parts.length === 1}
            onClick={() => data.onPartsChange(id, parts.filter((_, i) => i !== index))}>×</button>
        </li>)}</ol>
      </details>}
    </article>
  );
}

const nodeTypes: NodeTypes = { soundThing: SoundThing };

function storedSoundThings(nodes: SoundThingNode[]): StoredSoundThing[] {
  return nodes.map((node) => ({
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
    ...(node.data.instrument && { mode: "instrument", instrument: node.data.instrument }),
    ...(!node.data.sourceId && { mode: "empty" }),
    ...(node.data.rack && { mode: "drumRack", rack: node.data.rack }),
    ...(node.data.tempo && !node.data.instrument && !node.data.rack && { tempo: node.data.tempo }),
    ...(node.data.parts && !node.data.instrument && !node.data.rack && { parts: node.data.parts }),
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

function wholeAudio(audio: ManagedAudio) {
  return { ...audio, ...normalizePlaybackSettings({}, audio.duration) };
}

function selectedRegion(data: SoundThingData): AudioRegion {
  return { sourceId: data.sourceId, name: data.sourceName, start: data.sampleStart, end: data.sampleEnd };
}

function Canvas() {
  const [nodes, renderNodes] = useState<SoundThingNode[]>([]);
  const nodesRef = useRef<SoundThingNode[]>([]);
  const setNodes = useCallback((update: SoundThingNode[] | ((current: SoundThingNode[]) => SoundThingNode[])) => {
    const next = typeof update === "function" ? update(nodesRef.current) : update;
    nodesRef.current = next;
    renderNodes(next);
  }, []);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>("Restoring workspace…");
  const [hasPreviousWorkspace, setHasPreviousWorkspace] = useState(false);
  const [armedId, setArmedId] = useState<string | null>(null);
  const [masterBpm, setMasterBpm] = useState(defaultBpm);
  const masterBpmRef = useRef(defaultBpm);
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
  const lastSavedWorkspace = useRef<string | null>(JSON.stringify([defaultBpm, []]));
  const fileInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const { screenToFlowPosition, flowToScreenPosition, getZoom } = useReactFlow();
  const { onMidiNote, releaseAll, setTarget, padPage } = useInstrumentPlayer(operationInProgress, setMessage);
  const midi = useMidiInput(onMidiNote, releaseAll);
  const selectedReceivers = nodes.filter((node) => node.selected && (node.data.instrument || node.data.rack));
  const armed = nodes.find((node) => node.id === armedId && (node.data.instrument || node.data.rack));
  const receiver = armed ?? (selectedReceivers.length === 1 ? selectedReceivers[0] : undefined);
  const receiverId = receiver?.id;
  const { sourceId, sampleStart, sampleEnd, volumeDb, instrument, rack } = receiver?.data ?? {};
  const activePage = rack ? Math.min(receiver?.data.padPage ?? 0, Math.ceil(rackPadCount(rack) / padsPerPage) - 1) : 0;
  useLayoutEffect(() => { padPage.current = activePage; }, [activePage, padPage]);

  useLayoutEffect(() => {
    if (!receiverId || !sourceId || sampleStart === undefined || sampleEnd === undefined || volumeDb === undefined) {
      setTarget(null);
      return;
    }
    if (rack) setTarget({ id: receiverId, sourceId, sampleEnd, volumeDb, rack });
    else if (instrument) setTarget({ sourceId, sampleStart, sampleEnd, volumeDb, instrument });
  }, [receiverId, sourceId, sampleStart, sampleEnd, volumeDb, instrument, rack, setTarget]);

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

  const updateSettings = useCallback((id: string, settings: Partial<PlaybackSettings>) => {
    const current = nodesRef.current.find((node) => node.id === id)?.data;
    if (!current) return;
    const changes = changedPlayback(current, { ...current, ...settings });
    if (!Object.keys(changes).length) return;
    updateSoundThingSettings(id, changes);
    if (changes.volumeDb !== undefined) stopDrumRack(id);
    editNodes((nodes) => nodes.map((node) =>
      node.id === id ? { ...node, data: { ...node.data, ...changes } } : node,
    ));
  }, [editNodes]);

  const updateInstrument = useCallback((id: string, settings: Partial<InstrumentSettings>) => {
    editNodes((current) => current.map((node) => node.id === id && node.data.instrument
      ? { ...node, data: { ...node.data, instrument: normalizeInstrumentSettings({ ...node.data.instrument, ...settings }) } }
      : node));
  }, [editNodes]);

  const toggleArm = useCallback((id: string) => {
    releaseAll();
    setArmedId((current) => current === id ? null : id);
  }, [releaseAll]);

  const stop = useCallback((id: string) => {
    stopSoundThing(id);
    setNodes((current) => current.map((node) =>
      node.id === id ? { ...node, data: { ...node.data, playing: false, paused: false } } : node,
    ));
  }, [setNodes]);

  const updateTempo = useCallback((id: string, tempo: SampleTempo | undefined) => {
    const previous = nodesRef.current.find((node) => node.id === id)?.data.tempo;
    if (previous?.originalBpm === tempo?.originalBpm && previous?.sync === tempo?.sync && previous?.quantize === tempo?.quantize) return;
    stopSoundThing(id);
    editNodes((current) => current.map((node) => node.id === id
      ? { ...node, data: { ...node.data, tempo, playing: false, paused: false } } : node));
  }, [editNodes]);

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

  const pause = useCallback((id: string) => {
    const didPause = pauseSoundThing(id);
    if (!didPause) return;
    setNodes((current) => current.map((node) =>
      node.id === id ? { ...node, data: { ...node.data, playing: false, paused: true } } : node,
    ));
  }, [setNodes]);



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
    if (operationInProgress.current || cardGesture.current || rangeGesture.current) return;
    const current = nodesRef.current;
    const entry = history.step(direction, { nodes: current, bpm: masterBpmRef.current });
    if (!entry) return;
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
      const sameAudio = oldData?.sourceId === node.data.sourceId && oldData?.tempo === node.data.tempo;
      if (oldData && oldData.rack && (!sameAudio || oldData.rack !== node.data.rack || oldData.volumeDb !== node.data.volumeDb)) {
        stopDrumRack(node.id);
      }
      if (sameAudio && oldData) {
        const changed = changedPlayback(oldData, node.data);
        if (Object.keys(changed).length) updateSoundThingSettings(node.id, changed);
      } else if (oldData) {
        stopSoundThing(node.id);
      }
      const live = nodesRef.current.find((liveNode) => liveNode.id === node.id)?.data;
      return { ...node, measured: old?.measured, selected: old?.selected ?? node.selected, dragging: false,
        data: { ...node.data, playing: sameAudio && Boolean(live?.playing), paused: sameAudio && Boolean(live?.paused) } };
    });
    setArmedId((id) => id && retained.has(id) ? id : null);
    if (entry.bpm !== masterBpmRef.current) {
      masterBpmRef.current = entry.bpm;
      setMasterBpm(entry.bpm);
      setMasterTempo(entry.bpm);
    }
    setNodes(restored);
    refreshHistoryControls();
  }, [cancelLayout, history, refreshHistoryControls, setNodes]);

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
    const soundThings = storedSoundThings(nodesRef.current);
    const bpm = masterBpmRef.current;
    return { soundThings, masterBpm: bpm, hasUnsavedChanges: JSON.stringify([bpm, soundThings]) !== lastSavedWorkspace.current };
  }, []);

  const duplicate = useCallback((id: string) => {
    const original = nodesRef.current.find((node) => node.id === id);
    if (!original) return;
    const copy: SoundThingNode = {
      ...original,
      id: crypto.randomUUID(),
      selected: original.data.instrument || original.data.rack ? false : original.selected,
      position: { x: original.position.x + 340, y: original.position.y + 45 },
      data: {
        ...original.data,
        playbackRate: 1,
        volumeDb: -6,
        loop: false,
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
      position: { x: original.position.x + 340, y: original.position.y + 45 },
      data: { ...original.data, instrument: defaultInstrument, parts: undefined, playing: false, paused: false },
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
      position: { x: original.position.x + 340, y: original.position.y + 45 },
      data: { ...original.data, ...range, duration: audio.duration, volumeDb: original.data.volumeDb, tempo: undefined, parts: undefined, rack, playing: false, paused: false },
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

  const appendOrEditParts = useCallback(async (id: string, parts: AudioRegion[]) => {
    if (parts.length === 0 || parts.length > maxParts) { setMessage(`A card can hold up to ${maxParts} regions.`); return; }
    if (!beginOperation("Combining regions…")) return;
    try {
      const audio = await manageAudio(await renderParts(parts, getDecodedAudio), "Combined regions.wav");
      if (!audio) return;
      stopSoundThing(id);
      editNodes((current) => current.map((node) => node.id === id ? {
        ...node, data: { ...node.data, ...audio, ...normalizePlaybackSettings({ playbackRate: node.data.playbackRate, volumeDb: node.data.volumeDb, loop: node.data.loop }, audio.duration), parts, tempo: undefined, playing: false, paused: false },
      } : node));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not combine the regions.");
    } finally { finishOperation(); }
  }, [beginOperation, finishOperation, editNodes]);

  const writeCardAudio = useCallback(async (id: string, load: () => Promise<ManagedAudio | null>) => {
    if (!beginOperation("Preparing audio…")) return;
    try {
      const audio = await load();
      if (!audio) return;
      editNodes((current) => current.map((node) => node.id === id && !node.data.sourceId ? {
        ...node, data: { ...node.data, ...wholeAudio(audio) },
      } : node));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load the sound.");
    } finally { finishOperation(); }
  }, [beginOperation, finishOperation, editNodes]);

  const loadCardFile = useCallback((id: string, file: File) => void writeCardAudio(id, () => manageAudio(file, file.name)), [writeCardAudio]);
  const generateCardAudio = useCallback((id: string, shape: WaveShape, drawing: Float32Array, seconds: number, frequency: number) => {
    void writeCardAudio(id, async () => manageAudio(await generateWave(shape, drawing, seconds, frequency), `${shape === "Draw" ? "Drawn waveform" : shape}.wav`));
  }, [writeCardAudio]);

  const dropOnCard = useCallback(async (transfer: DataTransfer, id?: string, slot?: number) => {
    if (id === undefined || operationInProgress.current) return;
    const fromId = transfer.getData(cardAudioType);
    const file = transfer.files[0];
    const from = nodesRef.current.find((node) => node.id === fromId)?.data;
    const into = nodesRef.current.find((node) => node.id === id)?.data;
    if (!into) return;
    if (slot !== undefined && into.rack) {
      const rack = into.rack;
      if (slot >= rackPadCount(rack) || (!from?.sourceId && !file) || !beginOperation("Loading pad…")) return;
      try {
        const audio = from?.sourceId ? null : await manageAudio(file, file.name);
        const region = from?.sourceId ? selectedRegion(from) : audio && { sourceId: audio.sourceId, name: audio.sourceName, start: 0, end: audio.duration };
        if (region) {
          const pad = rack.samples?.[slot] ?? rack.pads[slot];
          updateRack(id, { ...rack, samples: { ...rack.samples, [slot]: { ...region, volumeDb: pad?.volumeDb ?? 0, choke: pad?.choke ?? 0 } } });
        }
      } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load pad audio."); }
      finally { finishOperation(); }
      return;
    }
    if (into.rack || into.instrument || fromId === id) return;
    if (from?.sourceId) {
      if (into.sourceId) {
        await appendOrEditParts(id, [...(into.parts ?? [selectedRegion(into)]), selectedRegion(from)]);
      } else {
        editNodes((current) => current.map((node) => node.id === id ? {
          ...node, data: { ...node.data, sourceId: from.sourceId, sourceName: from.sourceName, duration: from.duration,
            waveform: from.waveform, ...normalizePlaybackSettings({ sampleStart: from.sampleStart, sampleEnd: from.sampleEnd }, from.duration) },
        } : node));
      }
    } else if (file && !into.sourceId) loadCardFile(id, file);
    else if (file) setMessage("Drop files on a blank card, drum pad, or the canvas.");
  }, [appendOrEditParts, beginOperation, finishOperation, loadCardFile, editNodes, updateRack]);

  const addSilence = useCallback(async (id: string, insertion: SilenceInsertion, slot?: number) => {
    const node = nodesRef.current.find((entry) => entry.id === id);
    if (!node?.data.sourceId) return;
    const { data } = node;
    const { rack, instrument } = data;
    const sample = slot === undefined ? undefined : rack?.samples?.[slot];
    const pad = slot === undefined ? undefined : sample ?? rack?.pads[slot];
    if ((rack && !pad) || !beginOperation("Inserting silence…")) return;
    try {
      const silence = createSilence(insertion.lengthMs);
      const name = `Silence · ${insertion.lengthMs} ms`;
      const gap: AudioRegion = { sourceId: "", name, start: 0, end: silence.duration };
      const keepParts = !rack && !instrument;

      const source = sample?.sourceId ?? data.sourceId;
      const originalName = sample?.name ?? data.sourceName;
      const trim = selectedRegion(data);
      const range: AudioRegion = pad && rack && slot !== undefined ? {
        sourceId: source, name: originalName, start: pad.start,
        end: sample?.end ?? rack.pads[slot + 1]?.start ?? data.sampleEnd,
      } : keepParts ? { ...trim, start: 0, end: data.duration } : trim;
      const sourceParts = data.parts ?? [range];
      const cut = "at" in insertion ? insertion.at : insertionPoint(sourceParts, insertion.afterRegion);
      const split = "afterRegion" in insertion ? { parts: sourceParts, after: insertion.afterRegion }
        : data.parts ? splitSequenceForSilence(sourceParts, cut)
        : { parts: splitForSilence(range, cut), after: 0 };
      let parts = joinWithSilence(split.parts, split.after, gap, insertion.smoothEdges);

      if (keepParts) {
        const stored = await manageAudio(encodeWave([silence.getChannelData(0)], silence.sampleRate), name);
        if (!stored) return;
        parts = parts.map((part) => part === gap ? { ...part, sourceId: stored.sourceId, end: stored.duration } : part);
      }
      const wav = await renderParts(parts, (sourceId) => sourceId === "" ? silence : getDecodedAudio(sourceId));
      const edited = await manageAudio(wav, originalName);
      if (!edited) return;
      if (rack && pad && slot !== undefined) {
        updateRack(id, { ...rack, samples: { ...rack.samples, [slot]: {
          sourceId: edited.sourceId, name: edited.sourceName, start: 0, end: edited.duration, volumeDb: pad.volumeDb, choke: pad.choke,
        } } });
        return;
      }
      stopSoundThing(id);
      const region = keepParts ? {
        sampleStart: cut < trim.start ? trim.start + silence.duration : trim.start,
        sampleEnd: cut <= trim.end ? trim.end + silence.duration : trim.end,
      } : {};
      const settings = normalizePlaybackSettings({
        ...region, playbackRate: data.playbackRate, volumeDb: data.volumeDb, loop: data.loop,
      }, edited.duration);
      editNodes((current) => current.map((entry) => entry.id === id ? {
        ...entry, data: { ...entry.data, ...edited, ...settings, parts: keepParts ? parts : undefined, playing: false, paused: false },
      } : entry));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not insert silence.");
    } finally { finishOperation(); }
  }, [beginOperation, editNodes, finishOperation, updateRack]);

  const playPad = useCallback(async (id: string, index: number) => {
    const node = nodesRef.current.find((entry) => entry.id === id);
    const rack = node?.data.rack;
    if (!rack || operationInProgress.current) return;
    try {
      await resumeAudioEngine();
      const current = nodesRef.current.find((entry) => entry.id === id)?.data;
      if (current?.rack === rack && !operationInProgress.current) triggerDrumPad({ ...current, id, rack }, index, 1);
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
        tempo: normalized.tempo,
        playing: false,
        paused: false,
        onPlay: play,
        onPause: pause,
        onStop: stop,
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
        onSilence: addSilence,
        onArm: toggleArm,
        onInstrumentChange: updateInstrument,
        onTempoChange: updateTempo,
        onSettingsChange: updateSettings,
      },
    };
  }, [addSilence, appendOrEditParts, changePadPage, createInstrument, createRack, dropOnCard, duplicate, generateCardAudio, loadCardFile,
    pause, play, playPad, stop, toggleArm, updateInstrument, updateRack, updateSettings, updateTempo]);

  const applyWorkspace = useCallback((snapshot: WorkspaceSnapshot, audio: Map<string, PreparedAudioSource>) => {
    cancelLayout();
    history.clear();
    cardGesture.current = undefined;
    rangeGesture.current = null;
    refreshHistoryControls();
    const nextNodes = snapshot.soundThings.map((stored) => {
      const source = audio.get(stored.sourceId);
      return makeNode((stored.mode === "instrument" || stored.mode === "drumRack") && source ? { ...stored, duration: source.duration } : stored);
    });
    setTarget(null);
    setArmedId(null);
    const bpm = snapshot.masterBpm ?? defaultBpm;
    masterBpmRef.current = bpm;
    setMasterBpm(bpm);
    disposeAudioEngine(bpm);
    for (const [sourceId, source] of audio) retainAudioSource(sourceId, source);
    lastSavedWorkspace.current = snapshot.hasUnsavedChanges ? null : JSON.stringify([bpm, storedSoundThings(nextNodes)]);

    setNodes(nextNodes);
  }, [cancelLayout, history, makeNode, refreshHistoryControls, setNodes, setTarget]);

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
    const origin = { x: center.x - 150, y: center.y - 180 };
    const candidates = [
      origin,
      { x: origin.x - 330, y: origin.y },
      { x: origin.x + 330, y: origin.y },
      { x: origin.x, y: origin.y - 450 },
      { x: origin.x, y: origin.y + 450 },
    ];
    return candidates.find((position) => {
      const top = flowToScreenPosition(position);
      const right = flowToScreenPosition({ x: position.x + 300, y: position.y + 310 });
      return top.x >= 12 && top.y >= 112 && right.x <= window.innerWidth - 12 && right.y <= window.innerHeight - 44
        && nodesRef.current.every((node) => (
          position.x + 316 <= node.position.x || node.position.x + (node.measured?.width ?? 300) + 16 <= position.x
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
      const { soundThings: stored, masterBpm = defaultBpm } = readWorkspace();
      const sources = await loadAudioSources([...referencedSourceIds(stored)]);
      const project = await createProjectFile(stored, sources, masterBpm);
      await saveWorkspace(stored, masterBpm);
      lastSavedWorkspace.current = JSON.stringify([masterBpm, stored]);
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
    if (!beginOperation("Opening project…")) return;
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
      const result = await replaceWorkspace({ soundThings: importedThings, hasUnsavedChanges: false, masterBpm: project.masterBpm }, previous, importedSources);
      const resolvedAudio = new Map(Array.from(audio, ([id, source]) => [result.remappedIds.get(id)!, source]));
      applyWorkspace(result.current, resolvedAudio);
      setHasPreviousWorkspace(true);
      setMessage(`Opened ${file.name}: ${importedThings.length} sound thing(s) and ${resolvedAudio.size} audio source(s).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Project could not be opened.");
    } finally {
      finishOperation();
    }
  }, [applyWorkspace, beginOperation, finishOperation, readWorkspace]);

  const restorePreviousWorkspace = useCallback(async () => {
    if (!beginOperation("Restoring previous workspace…")) return;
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
  }, [applyWorkspace, beginOperation, finishOperation, readWorkspace]);

  const onDrop = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (operationInProgress.current) return;
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const id = event.dataTransfer.getData(cardAudioType);
    const source = nodesRef.current.find((node) => node.id === id)?.data;
    if (source?.sourceId) {
      const card = makeNode({ id: crypto.randomUUID(), sourceId: source.sourceId, sourceName: source.sourceName, duration: source.duration,
        waveform: source.waveform, ...normalizePlaybackSettings({ sampleStart: source.sampleStart, sampleEnd: source.sampleEnd }, source.duration), position });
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
          <div><strong>soundThing</strong><small>playable canvas · prototype 0.14.3</small></div>
        </div>
        <div className="toolbar">
          <label className="master-tempo">BPM <BpmInput label="Master BPM" value={masterBpm} disabled={busy !== null} onChange={(bpm) => {
            if (bpm === undefined || bpm === masterBpmRef.current || operationInProgress.current) return;
            recordEdit();
            masterBpmRef.current = bpm;
            setMasterBpm(bpm);
            setMasterTempo(bpm);
          }} /></label>
          <button className="toolbar-button" disabled={busy !== null} onClick={() => projectInput.current?.click()}>Open project</button>
          {hasPreviousWorkspace && (
            <button className="toolbar-button" disabled={busy !== null} onClick={() => void restorePreviousWorkspace()}>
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
          <div className="history-controls" role="group" aria-label="Edit history">
            <button type="button" className="toolbar-button" title="Undo (Ctrl or Command + Z)" aria-label="Undo"
              disabled={busy !== null || (historyControls !== "undo" && historyControls !== "both")} onClick={() => applyHistory("undo")}>↶</button>
            <button type="button" className="toolbar-button" title="Redo (Ctrl + Y or Shift + Ctrl / Command + Z)" aria-label="Redo"
              disabled={busy !== null || (historyControls !== "redo" && historyControls !== "both")} onClick={() => applyHistory("redo")}>↷</button>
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
              {midi.enabled && !receiverId && <span role="status">Select or arm an instrument</span>}
              {midi.error && <span role="status">{midi.error}</span>}
            </div>
          )}
        </div>
      </header>

      <section className="canvas-wrap" onDrop={onDrop} onDragOver={onDragOver}>
        <masterTempo.Provider value={masterBpm}>
          <instrumentRouting.Provider value={{ armedId: armed?.id ?? null, receiverId, midiInput: Boolean(midi.input) }}>
            <ReactFlow
              inert={busy !== null}
              deleteKeyCode={busy === null ? "Backspace" : null}
              nodes={nodes}
              edges={[]}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onNodesDelete={(removed) => {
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
          </instrumentRouting.Provider>
        </masterTempo.Provider>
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
