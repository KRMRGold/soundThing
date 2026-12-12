import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

const keySteps = new Map([["ArrowLeft", -1], ["ArrowDown", -1], ["ArrowRight", 1], ["ArrowUp", 1], ["PageDown", -10], ["PageUp", 10]]);

export default function CardKnob({ id, label, min, max, step, value, display, valueText, renderValue, dragRange, exactValue, commitOnRelease,
  fineStep, resetValue, title = "Drag up or down. Use arrow keys for fine adjustments.", onChange }: {
  id?: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string | ((value: number) => string);
  valueText?: string;
  renderValue?: (value: number) => ReactNode;
  dragRange?: number;
  exactValue?: boolean;
  commitOnRelease?: boolean;
  fineStep?: number;
  resetValue?: number;
  title?: string;
  onChange: (value: number) => void;
}) {
  const drag = useRef<{ clientY: number; value: number; travel: number; draft?: number } | null>(null);
  const [draft, setDraft] = useState<number>();
  const displayedValue = draft ?? value;
  const readout = typeof display === "function" ? display(displayedValue) : display;
  const position = Math.max(0, Math.min(1, (displayedValue - min) / (max - min)));
  const Wrapper = renderValue ? "div" : "label";

  function start(event: PointerEvent<HTMLInputElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const control = event.currentTarget;
    control.focus({ preventScroll: true });
    control.setPointerCapture(event.pointerId);
    drag.current = { clientY: event.clientY, value, travel: control.getBoundingClientRect().height * 3 };
  }

  function move(event: PointerEvent<HTMLInputElement>) {
    const active = drag.current;
    if (!active || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (active.clientY === event.clientY) return;
    const increment = event.ctrlKey ? fineStep ?? step : step;
    const next = active.value + (active.clientY - event.clientY) * (dragRange ?? max - min) * (increment / step) / active.travel;
    active.clientY = event.clientY;
    active.value = fineStep === undefined ? next : Math.max(min, Math.min(max, next));
    const snapped = min + Math.round((next - min) / increment) * increment;
    const clamped = exactValue && next >= max ? max : Math.max(min, Math.min(max, Number(snapped.toFixed(6))));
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

  function handleExactValueKey(event: KeyboardEvent<HTMLInputElement>) {
    if (resetValue !== undefined && event.key === "0") {
      event.preventDefault();
      onChange(resetValue);
      return;
    }
    const steps = keySteps.get(event.key);
    if (steps === undefined && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    if (steps === undefined) {
      onChange(event.key === "Home" ? min : max);
      return;
    }
    const next = displayedValue + steps * (event.ctrlKey ? fineStep ?? step : step);
    onChange(next >= max ? max : Math.max(min, Number(next.toFixed(6))));
  }

  return <Wrapper className="card-knob nodrag nopan nowheel">
    <span className="card-knob-label">{label}</span>
    <span className="card-knob-body" style={{ "--knob-angle": `${-135 + position * 270}deg` } as CSSProperties}>
      <span className="card-knob-dial" aria-hidden="true" />
      <input id={id} type="range" min={min} max={max} step={exactValue ? "any" : step} value={displayedValue} aria-label={label}
        aria-valuetext={valueText ?? readout} title={title}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        onKeyDown={exactValue ? handleExactValueKey : undefined}
        onDoubleClick={resetValue === undefined ? undefined : (event) => { event.stopPropagation(); onChange(resetValue); }}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onLostPointerCapture={clearDrag} />
    </span>
    {renderValue ? renderValue(displayedValue) : <output aria-hidden="true">{readout}</output>}
  </Wrapper>;
}
