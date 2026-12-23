import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import type { Requirement } from "../../domain/evidence";
import { mentionKey, type OpportunityCheckpoint } from "../../domain/opportunities";
import {
  candidatesFor,
  confirmedConditions,
  interruptRun,
  matchesRequest,
  mergeRetry,
  needsRetry,
  OpportunityAssessment,
  reconcileWorkspace,
  retryConditions,
  OpportunityAssessmentRequest,
  targetFor,
  validWorkspace,
  type AssessmentRun,
  type AssessmentWorkspace,
  type MemberResult,
} from "../../domain/opportunity-assessment";

export function useOpportunityAssessment(value?: OpportunityCheckpoint) {
  const [state, setState] = useState<AssessmentWorkspace>({ selected: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function restore(saved?: AssessmentWorkspace) {
    active.current?.abort();
    setLoading(false);
    setError("");
    setState(saved ?? { selected: [] });
  }

  function reconcile(next: OpportunityCheckpoint) {
    const reconciled = reconcileWorkspace(next, state);
    if (reconciled !== state) {
      restore(reconciled);
      setError("部分机会的归组或引文已变化，请重新选择并评估。");
    }
  }

  function cancel() {
    active.current?.abort();
    setLoading(false);
    setState((old) => (old.run ? { ...old, run: interruptRun(old.run) } : old));
  }

  function toggle(id: string) {
    if (loading || !value || !candidatesFor(value, [id]).length) return;
    const selected = state.selected.includes(id)
      ? state.selected.filter((i) => i !== id)
      : [...state.selected, id];
    if (selected.length <= 4) setState({ ...state, selected });
  }

  async function start(conditions: Requirement[], resume = false) {
    if (!value || loading) return;
    const requirements = confirmedConditions(conditions);
    const chosen = candidatesFor(value, state.selected);
    const members = chosen.flatMap((c) => c.mentions);
    const previous = state.run;
    if (
      !members.length ||
      chosen.length !== state.selected.length ||
      !OpportunityAssessmentRequest.safeParse({
        target: targetFor(members[0]!, value),
        requirements,
      }).success
    ) {
      setError("请先核对证据、选择机会并确认 1–12 项硬性条件或偏好。");
      return;
    }
    if (
      resume &&
      (!previous ||
        !sameInputs(previous, state.selected, requirements) ||
        !validWorkspace(value, state))
    ) {
      setError("评估输入已变化，请重新评估。");
      return;
    }
    const results: MemberResult[] = members.map((m) => {
      const key = mentionKey(m);
      const saved = resume && previous?.results.find((r) => r.key === key);
      // Retain deterministic warnings during a retry, even if it is interrupted.
      return saved && saved.assessment ? saved : { key, state: "pending" };
    });
    const queue = members.filter((_, i) => needsRetry(results[i]!));
    const controller = new AbortController();
    active.current?.abort();
    active.current = controller;
    setError("");
    setLoading(true);
    setState({ ...state, run: { requirements, selected: state.selected, results } });

    function record(result: MemberResult) {
      if (controller.signal.aborted) return;
      setState((old) =>
        old.run
          ? {
              ...old,
              run: {
                ...old.run,
                results: old.run.results.map((r) => (r.key === result.key ? result : r)),
              },
            }
          : old,
      );
    }
    const checkpoint = value;
    async function worker() {
      while (!controller.signal.aborted && queue.length) {
        const member = queue.shift()!;
        const key = mentionKey(member);
        const prior = results.find((r) => r.key === key)?.assessment;
        try {
          const request = OpportunityAssessmentRequest.parse({
            target: targetFor(member, checkpoint),
            requirements: prior ? retryConditions(prior) : requirements,
          });
          const response = await apiFetch("/api/opportunities/assess", {
            method: "POST",
            headers: { "content-type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify(request),
          });
          if (!response.ok) {
            if (!controller.signal.aborted && response.status === 422)
              setError("原文范围无法验证，请重新识别机会并核对证据。");
            if (!controller.signal.aborted && response.status === 503)
              setError("模型尚未配置，完成配置后可继续。");
            throw new Error("HTTP " + response.status);
          }
          const assessment = OpportunityAssessment.parse(await response.json());
          if (!matchesRequest(assessment, request)) throw new Error("Stale or mismatched response");
          record({
            key,
            state: "completed",
            assessment: prior ? mergeRetry(prior, assessment) : assessment,
          });
        } catch {
          if (!prior) record({ key, state: "failed" });
          else if (!controller.signal.aborted) setError("部分重试未完成，已保留此前的判断。");
        }
      }
    }
    await Promise.all([worker(), worker()]);
    if (!controller.signal.aborted) setLoading(false);
  }

  return { state, loading, error, start, cancel, restore, toggle, reconcile };
}

export function sameInputs(run: AssessmentRun, selected: string[], requirements: Requirement[]) {
  return (
    JSON.stringify(run.requirements) === JSON.stringify(requirements) &&
    run.selected.length === selected.length &&
    selected.every((id) => run.selected.includes(id))
  );
}
