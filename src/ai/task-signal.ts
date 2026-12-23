// Long-context operations share one per-call deadline. User cancellation
// always wins and the SDK must not repeat a whole batch on timeout.
export const MODEL_TASK_TIMEOUT_MS = 60_000;
export function modelTaskSignal(signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(MODEL_TASK_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}
