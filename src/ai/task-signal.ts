// The final synthesis reads every completed round in one call. Keep the
// ordinary deadline for single-step tasks and respect cancellation in both.
export const MODEL_TASK_TIMEOUT_MS = 60_000;
export const RESEARCH_SYNTHESIS_TIMEOUT_MS = 120_000;
export function modelTaskSignal(signal?: AbortSignal, phase?: "review" | "synthesis") {
  const deadline = AbortSignal.timeout(
    phase === "synthesis" ? RESEARCH_SYNTHESIS_TIMEOUT_MS : MODEL_TASK_TIMEOUT_MS,
  );
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}
