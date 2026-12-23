import { expect, test } from "bun:test";
import {
  MODEL_TASK_TIMEOUT_MS,
  RESEARCH_SYNTHESIS_TIMEOUT_MS,
  modelTaskSignal,
} from "../../src/ai/task-signal";

test("a long model call allows 60 seconds and respects earlier cancellation", () => {
  expect(MODEL_TASK_TIMEOUT_MS).toBe(60_000);
  const user = new AbortController();
  const task = modelTaskSignal(user.signal);
  expect(task.aborted).toBe(false);
  user.abort("user");
  expect(task.aborted).toBe(true);
  expect(task.reason).toBe("user");
  expect(modelTaskSignal(user.signal).aborted).toBe(true);
  expect(modelTaskSignal().aborted).toBe(false);
});

test("long multi-round synthesis remains cancellable", () => {
  expect(RESEARCH_SYNTHESIS_TIMEOUT_MS).toBeGreaterThan(MODEL_TASK_TIMEOUT_MS);
  const controller = new AbortController();
  const active = modelTaskSignal(controller.signal, "synthesis");
  controller.abort("stopped");
  expect(active.reason).toBe("stopped");
});
