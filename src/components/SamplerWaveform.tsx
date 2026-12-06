import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { drawWaveform } from "../audio/waveform";

const playheads = new Map<Element, () => void>();
const visiblePlayheads = new Set<() => void>();
let playheadObserver: IntersectionObserver | undefined;
let playheadFrame = 0;

function drawPlayheads() {
  playheadFrame = 0;
  for (const draw of visiblePlayheads) draw();
  if (visiblePlayheads.size) playheadFrame = requestAnimationFrame(drawPlayheads);
}

function animatePlayhead(waveform: Element, draw: () => void) {
  playheadObserver ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const paint = playheads.get(entry.target);
      if (!paint) continue;
      if (entry.isIntersecting) visiblePlayheads.add(paint);
      else visiblePlayheads.delete(paint);
    }
    if (!playheadFrame && visiblePlayheads.size) playheadFrame = requestAnimationFrame(drawPlayheads);
  });
  playheads.set(waveform, draw);
  playheadObserver.observe(waveform);
  return () => {
    playheadObserver?.unobserve(waveform);
    playheads.delete(waveform);
    visiblePlayheads.delete(draw);
    if (!visiblePlayheads.size && playheadFrame) {
      cancelAnimationFrame(playheadFrame);
      playheadFrame = 0;
    }
  };
}

type Region = { sampleStart: number; sampleEnd: number };
type View = { start: number; length: number };
type DragState = {
  kind: "select" | "start" | "end";
  anchor: number;
  sampleStart: number;
  sampleEnd: number;
};

type SamplerWaveformProps = {
  audio?: AudioBuffer;
  waveform: number[];
  duration: number;
  sampleStart: number;
  sampleEnd: number;
  playing: boolean;
  paused: boolean;
  readPlayhead: () => number | null;
  onRegionChange: (region: Region) => void;
  slices?: {
    starts: number[];
    active: number;
    onInsert?: (time: number) => void;
    onSelect: (index: number) => void;
    onMove: (index: number, time: number) => void;
    clamp: (index: number, time: number) => number;
  };
};

export default function SamplerWaveform({
  audio,
  waveform,
  duration,
  sampleStart,
  sampleEnd,
  playing,
  paused,
  readPlayhead,
  onRegionChange,
  slices,
}: SamplerWaveformProps) {
  const [draft, setDraft] = useState<Region | null>(null);
  const drag = useRef<DragState | null>(null);
  const draftRef = useRef<Region | null>(null);
  const waveformRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [panning, setPanning] = useState(false);
  const panDrag = useRef<{ pointer: number; x: number; start: number; secondsPerPixel: number } | null>(null);
  const sliceDrag = useRef<{ index: number; pointer: number; time: number; moved: boolean } | null>(null);
  const [sliceDraft, setSliceDraft] = useState<{ index: number; time: number } | null>(null);
  const region = draft ?? { sampleStart, sampleEnd };
  const minimum = Math.min(0.01, duration);
  const minView = Math.min(duration, audio ? 24 / audio.sampleRate : duration);
  const viewLength = Math.max(minView, Math.min(duration, view?.length ?? duration));
  const viewStart = Math.max(0, Math.min(duration - viewLength, view?.start ?? 0));
  const viewEnd = viewStart + viewLength;
  const zoomed = viewLength < duration;

  const changeZoom = useCallback((factor: number, anchor = 0.5) => {
    setView((previous) => {
      const oldLength = Math.max(minView, Math.min(previous?.length ?? duration, duration));
      const oldStart = Math.min(previous?.start ?? 0, duration - oldLength);
      const length = Math.min(duration, Math.max(minView, oldLength * factor));
      const start = Math.max(0, Math.min(duration - length, oldStart + anchor * (oldLength - length)));
      return { start, length };
    });
  }, [duration, minView]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const paint = () => drawWaveform(canvas, audio, waveform, viewStart, viewLength, duration);
    let frame = requestAnimationFrame(paint);
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [audio, duration, viewLength, viewStart, waveform]);

  useLayoutEffect(() => {
    const element = waveformRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (drag.current || sliceDrag.current || panDrag.current || !audio) return;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 300 : 1;
      if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        const delta = (event.deltaX || event.deltaY) * scale;
        setView((previous) => {
          if (!previous || previous.length >= duration) return previous;
          return {
            length: previous.length,
            start: Math.max(0, Math.min(duration - previous.length, previous.start + delta * previous.length / 300)),
          };
        });
        return;
      }
      const bounds = element.getBoundingClientRect();
      if (!bounds.width || event.deltaY === 0) return;
      const anchor = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      const factor = Math.exp(Math.max(-1.5, Math.min(1.5, event.deltaY * scale / 240)));
      changeZoom(factor, anchor);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [audio, changeZoom, duration]);

  useLayoutEffect(() => {
    const marker = playheadRef.current;
    const waveform = waveformRef.current;
    if (!marker || !waveform || duration <= 0) return;
    let width = waveform.clientWidth;
    let previousX: number | undefined;

    const draw = () => {
      const position = readPlayhead();
      const outsideRegion = position !== null && (position < sampleStart || position >= sampleEnd);
      const visiblePosition = paused && outsideRegion ? sampleStart : position;
      const hidden = visiblePosition === null || visiblePosition < viewStart || visiblePosition > viewEnd;
      if (marker.hidden !== hidden) marker.hidden = hidden;
      if (hidden || visiblePosition === null) return;
      const x = (visiblePosition - viewStart) / viewLength * width;
      if (x !== previousX) marker.style.transform = `translateX(${x - 1}px)`;
      previousX = x;
    };

    draw();
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      draw();
    });
    resize.observe(waveform);
    const stop = playing ? animatePlayhead(waveform, draw) : undefined;
    return () => {
      resize.disconnect();
      stop?.();
    };
  }, [duration, playing, paused, readPlayhead, sampleStart, sampleEnd, viewEnd, viewLength, viewStart]);

  function positionAt(clientX: number): number {
    const bounds = waveformRef.current?.getBoundingClientRect();
    if (!bounds || duration <= 0) return 0;
    const ratio = Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width));
    const seconds = viewStart + ratio * viewLength;
    return audio ? Math.min(duration, Math.round(seconds * audio.sampleRate) / audio.sampleRate) : seconds;
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button === 1) {
      event.preventDefault();
      event.stopPropagation();
      if (!zoomed || drag.current || sliceDrag.current || panDrag.current) return;
      const { width } = event.currentTarget.getBoundingClientRect();
      if (!width) return;
      panDrag.current = { pointer: event.pointerId, x: event.clientX, start: viewStart, secondsPerPixel: viewLength / width };
      event.currentTarget.setPointerCapture(event.pointerId);
      setPanning(true);
      return;
    }
    if (panDrag.current) return;
    if (slices || event.button !== 0 || duration <= 0) return;
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-edge]");
    const kind = target?.dataset.edge === "start"
      ? "start"
      : target?.dataset.edge === "end"
        ? "end"
        : "select";
    const point = positionAt(event.clientX);
    drag.current = {
      kind,
      anchor: point,
      sampleStart: kind === "select" ? point : sampleStart,
      sampleEnd: kind === "select" ? Math.min(duration, point + minimum) : sampleEnd,
    };
    if (kind === "select") {
      const initial = { sampleStart: point, sampleEnd: Math.min(duration, point + minimum) };
      draftRef.current = initial;
      setDraft(initial);
    }
    waveformRef.current?.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const pan = panDrag.current;
    if (pan?.pointer === event.pointerId) {
      const start = pan.start - (event.clientX - pan.x) * pan.secondsPerPixel;
      setView({ length: viewLength, start: Math.max(0, Math.min(duration - viewLength, start)) });
      return;
    }
    const marker = sliceDrag.current;
    if (marker && marker.pointer === event.pointerId && slices) {
      marker.time = slices.clamp(marker.index, positionAt(event.clientX));
      marker.moved = true;
      setSliceDraft({ index: marker.index, time: marker.time });
      return;
    }
    const current = drag.current;
    if (!current) return;
    const point = positionAt(event.clientX);
    let next: Region;
    if (current.kind === "select") {
      next = {
        sampleStart: Math.min(current.anchor, point),
        sampleEnd: Math.max(current.anchor, point),
      };
      if (next.sampleEnd - next.sampleStart < minimum) {
        next.sampleEnd = Math.min(duration, next.sampleStart + minimum);
        if (next.sampleEnd - next.sampleStart < minimum) next.sampleStart = Math.max(0, next.sampleEnd - minimum);
      }
    } else if (current.kind === "start") {
      next = { sampleStart: Math.min(point, sampleEnd - minimum), sampleEnd };
    } else {
      next = { sampleStart, sampleEnd: Math.max(point, sampleStart + minimum) };
    }
    draftRef.current = next;
    setDraft(next);
  }

  function finishPointer(event: PointerEvent<HTMLDivElement>) {
    if (panDrag.current?.pointer === event.pointerId) {
      panDrag.current = null;
      setPanning(false);
      return;
    }
    if (sliceDrag.current?.pointer === event.pointerId) {
      const { index, time, moved } = sliceDrag.current;
      sliceDrag.current = null;
      setSliceDraft(null);
      if (moved) slices?.onMove(index, time);
      return;
    }
    if (!drag.current) return;
    const finalRegion = draftRef.current ?? draft ?? region;
    const safeStart = Math.max(0, Math.min(finalRegion.sampleStart, duration - minimum));
    const safeEnd = Math.max(safeStart + minimum, Math.min(finalRegion.sampleEnd, duration));
    onRegionChange({ sampleStart: safeStart, sampleEnd: safeEnd });
    drag.current = null;
    draftRef.current = null;
    setDraft(null);
    if (waveformRef.current?.hasPointerCapture(event.pointerId)) {
      waveformRef.current.releasePointerCapture(event.pointerId);
    }
  }

  function cancelPointer() {
    panDrag.current = null;
    setPanning(false);
    sliceDrag.current = null;
    setSliceDraft(null);
    drag.current = null;
    draftRef.current = null;
    setDraft(null);
  }

  const percent = (seconds: number) => ((seconds - viewStart) / viewLength) * 100;
  const startPercent = Math.max(0, Math.min(100, percent(sliceDraft && sliceDraft.index === slices?.active ? sliceDraft.time : region.sampleStart)));
  const endPercent = Math.max(0, Math.min(100, percent(sliceDraft && sliceDraft.index === (slices?.active ?? -2) + 1 ? sliceDraft.time : region.sampleEnd)));
  const timeLabel = (seconds: number) => `${seconds.toFixed(viewLength < 0.01 ? 5 : viewLength < 1 ? 3 : 2)}s`;

  return (
    <div className="waveform-panel nodrag nopan nowheel">
      <div
        ref={waveformRef}
        className={`waveform-editor${expanded ? " waveform-expanded" : ""}`}
        role="group"
        aria-label={slices ? "Drum slices" : "Sample playback region. Drag across the waveform to select a region, or drag either boundary."}
        onDoubleClick={slices?.onInsert ? (event) => slices.onInsert?.(positionAt(event.clientX)) : undefined}
        data-panning={panning || undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
      >
        <canvas ref={canvasRef} className="waveform-samples" aria-hidden="true" />
        <div className="waveform-outside left" style={{ width: `${startPercent}%` }} />
        <div
          className="waveform-selection"
          style={{ left: `${startPercent}%`, width: `${Math.max(0, endPercent - startPercent)}%` }}
        />
        <div className="waveform-outside right" style={{ left: `${endPercent}%` }} />
        {(playing || paused) && <div ref={playheadRef} className="waveform-playhead" aria-hidden="true" />}
        {slices?.starts.map((start, index) => {
          const time = sliceDraft?.index === index ? sliceDraft.time : start;
          if (time < viewStart || time > viewEnd) return null;
          return <button type="button" key={index} className={`slice-marker${index === slices.active ? " active" : ""}`}
            aria-label={`Slice ${index + 1} marker`} title={`${start.toFixed(3)}s${index ? " · Drag to move" : ""}`}
            style={{ left: `${percent(time)}%` }}
            onDoubleClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.stopPropagation();
              slices.onSelect(index);
              if (index === 0) return;
              sliceDrag.current = { index, pointer: event.pointerId, time: start, moved: false };
              waveformRef.current?.setPointerCapture(event.pointerId);
              event.preventDefault();
            }}
            onKeyDown={(event) => {
              if (index === 0 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
              event.preventDefault();
              event.stopPropagation();
              slices.onSelect(index);
              const step = event.shiftKey ? 0.01 : 0.001;
              slices.onMove(index, slices.clamp(index, start + (event.key === "ArrowLeft" ? -step : step)));
            }}>{index + 1}</button>;
        })}
        {!slices && region.sampleStart >= viewStart && region.sampleStart <= viewEnd && <button
          type="button"
          className="waveform-handle start"
          data-edge="start"
          style={{ left: `${startPercent}%` }}
          aria-label="Drag sample start"
          tabIndex={-1}
        />}
        {!slices && region.sampleEnd >= viewStart && region.sampleEnd <= viewEnd && <button
          type="button"
          className="waveform-handle end"
          data-edge="end"
          style={{ left: `${endPercent}%` }}
          aria-label="Drag sample end"
          tabIndex={-1}
        />}
      </div>
      <div className="waveform-ruler" aria-label="Visible waveform time range">
        <span>{timeLabel(viewStart)}</span>
        {zoomed && (
          <input
            type="range"
            aria-label="Pan waveform"
            aria-valuetext={`Starts at ${timeLabel(viewStart)}`}
            min={0}
            max={duration - viewLength}
            step="any"
            value={viewStart}
            onChange={(event) => setView({ start: event.target.valueAsNumber, length: viewLength })}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              const direction = event.key === "ArrowLeft" ? -1 : 1;
              setView({ start: Math.max(0, Math.min(duration - viewLength, viewStart + direction * viewLength / 4)), length: viewLength });
              event.preventDefault();
            }}
          />
        )}
        <span>{timeLabel(viewEnd)}</span>
      </div>
      <div className="waveform-tools" role="group" aria-label="Waveform view">
        <button type="button" aria-label="Zoom waveform out" title="Zoom out" onClick={() => changeZoom(2)} disabled={!zoomed}>−</button>
        <button type="button" aria-label="Zoom waveform in" title="Zoom in" onClick={() => changeZoom(0.5)} disabled={!audio || viewLength <= minView}>+</button>
        <button type="button" title="Zoom to the selected region" onClick={() => setView({ start: sampleStart, length: sampleEnd - sampleStart })} disabled={!audio || (sampleStart === 0 && sampleEnd === duration)}>Region</button>
        <button type="button" title="Show the full sample" onClick={() => setView(null)} disabled={!zoomed}>Full</button>
        <button type="button" aria-label="Expand waveform" aria-pressed={expanded} title={expanded ? "Shrink waveform" : "Expand waveform"} onClick={() => setExpanded((value) => !value)}>↕</button>
      </div>
    </div>
  );
}
