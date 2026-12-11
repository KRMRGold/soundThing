import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

export default function CardKnob({ id, label, min, max, step, value, display, valueText, commitOnRelease, onChange }: {
  id?: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string | ((value: number) => string);
  valueText?: string;
  commitOnRelease?: boolean;
  onChange: (value: number) => void;
}) {
  const drag = useRef<{ startY: number; value: number; travel: number; draft?: number } | null>(null);
  const [draft, setDraft] = useState<number>();
  const displayedValue = draft ?? value;
  const readout = typeof display === "function" ? display(displayedValue) : display;
  const position = Math.max(0, Math.min(1, (displayedValue - min) / (max - min)));

  function start(event: PointerEvent<HTMLInputElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const control = event.currentTarget;
    control.focus({ preventScroll: true });
    control.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, value, travel: control.getBoundingClientRect().height * 3 };
  }

  function move(event: PointerEvent<HTMLInputElement>) {
    const active = drag.current;
    if (!active || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const next = active.value + (active.startY - event.clientY) * (max - min) / active.travel;
    const snapped = min + Math.round((next - min) / step) * step;
    const clamped = Math.max(min, Math.min(max, Number(snapped.toFixed(6))));
    if (commitOnRelease) {
      active.draft = clamped;
      setDraft(clamped);
    } else onChange(clamped);
  }

  function finish() {
    const next = drag.current?.draft;
    if (next !== undefined) onChange(next);
    clearDrag();
  }

  function clearDrag() {
    drag.current = null;
    setDraft(undefined);
  }

  return <label className="card-knob nodrag nopan nowheel">
    <span className="card-knob-label">{label}</span>
    <span className="card-knob-body" style={{ "--knob-angle": `${-135 + position * 270}deg` } as CSSProperties}>
      <span className="card-knob-dial" aria-hidden="true" />
      <input id={id} type="range" min={min} max={max} step={step} value={displayedValue} aria-label={label}
        aria-valuetext={valueText ?? readout} title="Drag up or down. Use arrow keys for fine adjustments."
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onLostPointerCapture={clearDrag} />
    </span>
    <output aria-hidden="true">{readout}</output>
  </label>;
}
