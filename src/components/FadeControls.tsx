import type { SampleFades } from "../audio/playback";
import CardKnob from "./CardKnob";

export default function FadeControls({ fades, length, onChange }: {
  fades: SampleFades;
  length: number;
  onChange: (changes: SampleFades) => void;
}) {
  const step = 0.005;
  const max = Math.ceil(Math.max(step, length, fades.fadeIn ?? 0, fades.fadeOut ?? 0) / step) * step;
  return <>
    {(["fadeIn", "fadeOut"] as const).map((key) => <CardKnob key={key} label={key === "fadeIn" ? "Fade In" : "Fade Out"}
      min={0} max={max} step={step} value={fades[key] ?? 0}
      display={(seconds) => seconds < 1 ? `${Math.round(seconds * 1000)} ms` : `${seconds.toFixed(2)}s`}
      commitOnRelease onChange={(value) => onChange({ [key]: value || undefined })} />)}
  </>;
}
