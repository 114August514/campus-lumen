import { addToSelection } from "../../domain/source-batch";
import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  recoverComparison,
  CandidateComparison,
  ComparisonRequest,
  ComparisonSources,
  type CandidateSource,
} from "../../domain/comparison";
import type { ComparisonCheckpoint, ComparisonResult } from "../../domain/workspace-checkpoint";
import type { Requirement } from "../../domain/evidence";
import { useOpportunityResolution } from "../opportunities/useOpportunityResolution";
type Result = ComparisonResult;
export const shouldRetry = (r: Result) =>
  r.state !== "done" || r.comparison?.modelStatus === "unavailable";

export function useComparison() {
  const opportunities = useOpportunityResolution();
  const [sources, setSources] = useState<CandidateSource[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [evaluatedRequirements, setEvaluatedRequirements] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const active = useRef<AbortController | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      listRequest.current?.abort();
    },
    [],
  );
  function cancel() {
    active.current?.abort();
    setLoading(false);
    setResults((old) => old.map((r) => (r.state === "pending" ? { ...r, state: "cancelled" } : r)));
  }
  function reset() {
    opportunities.reset();
    cancel();
    listRequest.current?.abort();
    setRefreshing(false);
    setSources([]);
    setSelected([]);
    setResults([]);
    setEvaluatedRequirements([]);
    setError("");
    setOpen(false);
  }
  async function refresh(additions: string[] = []) {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setRefreshing(true);
    setError("");
    try {
      const response = await apiFetch("/api/comparison/sources", { signal: controller.signal });
      if (!response.ok) throw new Error();
      const data = ComparisonSources.parse(await response.json());
      if (!controller.signal.aborted) {
        setSources(data.sources);
        const available = new Set(data.sources.map((s) => s.versionId));
        setSelected((old) =>
          addToSelection(
            old.filter((id) => available.has(id)),
            additions.filter((id) => available.has(id)),
          ),
        );
      }
    } catch {
      if (!controller.signal.aborted) setError("无法读取候选资料。");
    } finally {
      if (!controller.signal.aborted) setRefreshing(false);
    }
  }
  function toggle(id: string) {
    setSelected((old) =>
      old.includes(id) ? old.filter((x) => x !== id) : addToSelection(old, [id]),
    );
  }
  async function run(requirements: Requirement[]) {
    const chosen = sources.filter((s) => selected.includes(s.versionId));
    if (
      !chosen.length ||
      !ComparisonRequest.safeParse({ versionId: chosen[0]!.versionId, requirements }).success
    ) {
      setError("请选择资料，并确认 1–12 项条件。");
      return;
    }
    await execute(
      chosen.map((source) => ({ source, state: "pending" })),
      requirements,
    );
  }
  async function resume(requirements: Requirement[]) {
    if (loading || JSON.stringify(requirements) !== JSON.stringify(evaluatedRequirements)) {
      setError("条件已变化，请重新比较。");
      return;
    }
    if (!results.some(shouldRetry)) return;
    await execute(
      results.map((r) => (!shouldRetry(r) ? r : { source: r.source, state: "pending" })),
      evaluatedRequirements,
    );
  }
  async function execute(initial: Result[], requirements: Requirement[]) {
    cancel();
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setLoading(true);
    setEvaluatedRequirements(requirements.map((r) => ({ ...r })));
    setResults(initial);
    setOpen(true);
    const queue = initial.filter((r) => r.state === "pending").map((r) => r.source);
    async function worker() {
      while (!controller.signal.aborted && queue.length) {
        const source = queue.shift()!;
        try {
          const response = await apiFetch("/api/comparison/assess", {
            method: "POST",
            headers: { "content-type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({ versionId: source.versionId, requirements }),
          });
          if (!response.ok) throw new Error();
          const comparison = CandidateComparison.parse(await response.json());
          if (
            comparison.source.versionId !== source.versionId ||
            JSON.stringify(comparison.assessments.map((r) => r.requirement)) !==
              JSON.stringify(requirements)
          )
            throw new Error("Mismatched evaluation");
          if (!controller.signal.aborted)
            setResults((old) =>
              old.map((r) =>
                r.source.versionId === source.versionId ? { ...r, state: "done", comparison } : r,
              ),
            );
        } catch {
          if (controller.signal.aborted) return;
          const prior = results.find((r) => r.source.versionId === source.versionId)?.comparison;
          const saved = recoverComparison(prior, source, requirements);
          setResults((old) =>
            old.map((r) =>
              r.source.versionId !== source.versionId
                ? r
                : saved
                  ? { source, state: "done", comparison: saved }
                  : { source, state: "failed" },
            ),
          );
        }
      }
    }
    await Promise.all([worker(), worker()]);
    if (!controller.signal.aborted) setLoading(false);
  }
  function exportResult() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: "campus-lumen-comparison-v1",
            generatedAt: new Date().toISOString(),
            note: "Provisional source-based assessments, not verified eligibility decisions. No candidates excluded.",
            requirements: evaluatedRequirements,
            results,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "campus-lumen-comparison.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function checkpoint(): ComparisonCheckpoint {
    const opportunity = opportunities.checkpoint();
    const opportunityAssessment = opportunities.assessment.state;
    return {
      sources,
      selected,
      results,
      evaluatedRequirements,
      ...(opportunity ? { opportunity, opportunityAssessment } : {}),
    };
  }
  function restore(value: ComparisonCheckpoint) {
    opportunities.reset();
    cancel();
    listRequest.current?.abort();
    setRefreshing(false);
    setError("");
    setOpen(false);
    opportunities.restore(value.opportunity, value.opportunityAssessment);
    setSources(value.sources);
    setSelected(value.selected);
    setEvaluatedRequirements(value.evaluatedRequirements);
    setResults(
      value.results.map((r) => (r.state === "pending" ? { ...r, state: "cancelled" } : r)),
    );
  }
  return {
    opportunities,
    checkpoint,
    restore,
    resume,
    sources,
    selected,
    setSelected,
    results,
    evaluatedRequirements,
    loading,
    refreshing,
    error,
    open,
    setOpen,
    refresh,
    toggle,
    run,
    cancel,
    reset,
    exportResult,
  };
}
export type ComparisonWorkspace = ReturnType<typeof useComparison>;
