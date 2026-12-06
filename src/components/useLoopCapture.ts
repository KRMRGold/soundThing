import { useCallback, useEffect, useRef, useState } from "react";
import { startLoopCapture, type LoopCaptureSettings, type LoopTake } from "../audio/loopCapture";

type Phase = "preparing" | "waiting" | "recording" | "finishing" | "retry";
export type CaptureStatus = { cardId: string; phase: Phase; fixed: boolean; overdub: boolean };

type Capture = Omit<CaptureStatus, "phase"> & {
  controller: AbortController;
  sourceCardId?: string;
  recording?: boolean;
  stop?: () => void;
  take?: LoopTake;
};

function captureStatus({ cardId, fixed, overdub }: Capture, phase: Phase): CaptureStatus {
  return { cardId, fixed, overdub, phase };
}

export function useLoopCapture(
  saveTake: (id: string, take: LoopTake) => Promise<boolean>,
  onError: (message: string) => void,
) {
  const active = useRef<Capture | null>(null);
  const [status, setStatus] = useState<CaptureStatus | null>(null);

  const cancel = useCallback(() => {
    const capture = active.current;
    active.current = null;
    capture?.controller.abort();
    setStatus(null);
  }, []);

  useEffect(() => {
    window.addEventListener("pagehide", cancel);
    return () => {
      window.removeEventListener("pagehide", cancel);
      active.current?.controller.abort();
      active.current = null;
    };
  }, [cancel]);

  const put = useCallback(async (capture: Capture) => {
    if (active.current !== capture || !capture.take) return;
    setStatus(captureStatus(capture, "finishing"));
    const saved = await saveTake(capture.cardId, capture.take);
    if (active.current !== capture) return;
    if (saved) {
      active.current = null;
      setStatus(null);
    } else setStatus(captureStatus(capture, "retry"));
  }, [saveTake]);

  const start = useCallback(async (cardId: string, settings: LoopCaptureSettings) => {
    if (active.current) return;
    const overdub = "overdubId" in settings;
    const capture: Capture = {
      cardId, overdub, fixed: overdub || settings.bars > 0, controller: new AbortController(),
      sourceCardId: settings.source === "card" ? settings.sourceCardId : undefined,
    };
    active.current = capture;
    setStatus(captureStatus(capture, "preparing"));
    try {
      const recorder = await startLoopCapture(settings, capture.controller.signal, () => {
        if (active.current === capture) {
          capture.recording = true;
          setStatus(captureStatus(capture, "recording"));
        }
      });
      capture.stop = recorder.stop;
      if (capture.fixed && active.current === capture) {
        setStatus((current) => current?.phase === "preparing" ? { ...current, phase: "waiting" } : current);
      }
      capture.take = await recorder.take;
      capture.recording = false;
      await put(capture);
    } catch (error) {
      if (active.current !== capture) return;
      active.current = null;
      setStatus(null);
      onError(error instanceof Error ? error.message : "Could not record the loop.");
    }
  }, [onError, put]);

  const stop = useCallback(() => {
    const capture = active.current;
    if (!capture?.stop || !capture.recording || capture.fixed) return;
    capture.recording = false;
    setStatus(captureStatus(capture, "finishing"));
    capture.stop();
  }, []);

  const retry = useCallback(() => {
    if (active.current) void put(active.current);
  }, [put]);

  return { status, active, start, cancel, stop, retry };
}
