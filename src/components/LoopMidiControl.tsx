import { createContext, useContext } from "react";
import { loopMidiActions, loopMidiLabels, recordMidiActions, type LoopMidiAction, type LoopMidiBindings } from "../audio/loopMidi";

export const loopMidiContext = createContext({
  enabled: false,
  connected: false,
  pending: false,
  blocked: false,
  error: "",
  learning: null as { id: string; action: LoopMidiAction } | null,
  enable: () => {},
  learn: (_id: string, _action: LoopMidiAction) => {},
  clear: (_id: string, _action: LoopMidiAction) => {},
  cancel: (_id: string) => {},
});

export default function LoopMidiControl({ id, bindings, blank = false }: { id: string; bindings?: LoopMidiBindings; blank?: boolean }) {
  const { enabled, connected, pending, blocked, error, learning, enable, learn, clear, cancel } = useContext(loopMidiContext);
  return <details className="sample-tempo nodrag nopan nowheel" onToggle={(event) => {
    if (!event.currentTarget.open) cancel(id);
  }}>
    <summary>MIDI Learn</summary>
    <div className="loop-midi-controls">
      {!enabled
        ? <button type="button" className="card-action" disabled={pending} onClick={enable}>
          {pending ? "Enabling MIDI…" : "Enable MIDI"}
        </button>
        : !connected && <span role="status">No MIDI input</span>}
      {error && <span role="status">{error}</span>}
      {(blank ? recordMidiActions : loopMidiActions).map((action) => {
        const binding = bindings?.[action];
        const label = loopMidiLabels[action];
        const waiting = learning?.id === id && learning.action === action;
        return <div className="loop-midi-row" key={action}>
          <span>{label}</span>
          <button type="button" className="card-action" disabled={!connected || blocked}
            aria-label={waiting ? `Cancel learning ${label}` : `Learn ${label}`}
            onClick={() => waiting ? cancel(id) : learn(id, action)}>
            {waiting ? "Cancel" : binding ? `Ch ${binding.channel} · ${binding.type === "note" ? "Note" : "CC"} ${binding.number}` : "Learn"}
          </button>
          {binding && <button type="button" className="card-action" disabled={blocked} aria-label={`Clear ${label} binding`}
            onClick={() => clear(id, action)}>Clear</button>}
        </div>;
      })}
      {learning?.id === id && <span role="status">Press a MIDI key, pad, or momentary button.</span>}
    </div>
  </details>;
}
