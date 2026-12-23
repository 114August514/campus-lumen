import { apiFetch } from "../../session";
import { useOpportunityAssessment } from "./useOpportunityAssessment";
import type { AssessmentWorkspace } from "../../domain/opportunity-assessment";
import { useEffect, useRef, useState } from "react";
import {
  retryFailedSource,
  appendOpportunityPage,
  canGroupAliases,
  mentionKey,
  OpportunityResolution,
  resolutionMentions,
  type OpportunityCheckpoint,
  type OpportunityReview,
} from "../../domain/opportunities";

function toggle(keys: string[], key: string) {
  return keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key];
}

export function useOpportunityResolution() {
  const [value, setValue] = useState<OpportunityCheckpoint>();
  const assessment = useOpportunityAssessment(value);
  const [aliasKeys, setAliasKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function replace(next: OpportunityCheckpoint) {
    assessment.reconcile(next);
    setValue(next);
  }
  function restore(saved?: OpportunityCheckpoint, evaluation?: AssessmentWorkspace) {
    assessment.restore(evaluation);
    active.current?.abort();
    setLoading(false);
    setValue(saved);
    setAliasKeys([]);
    setError("");
    setOpen(false);
  }
  function cancel() {
    active.current?.abort();
    setLoading(false);
    setError("已取消本次识别；此前结果仍保留。");
  }
  async function run(versionIds: string[], cursor?: number, retry = false) {
    if (assessment.loading || !versionIds.length || versionIds.length > 4) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    setOpen(true);
    try {
      const response = await apiFetch("/api/opportunities/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ versionIds, cursor }),
      });
      if (controller.signal.aborted) return;
      if (response.status === 404) {
        setError("所选快照已移走或暂不可用，请重新加载候选资料。此前结果仍保留。");
        return;
      }
      if (response.status === 503) {
        setError("该正文需要配置模型才能识别。此前结果仍保留。");
        return;
      }
      if (!response.ok) throw new Error("HTTP " + response.status);
      const parsed = OpportunityResolution.parse(await response.json());
      if (JSON.stringify(parsed.versionIds) !== JSON.stringify(versionIds))
        throw new Error("Source mismatch");
      if (controller.signal.aborted) return;
      if (retry && value) replace(retryFailedSource(value, parsed));
      else if (cursor && value) replace(appendOpportunityPage(value, parsed));
      else {
        if (value && parsed.sources.every((s) => s.state === "failed"))
          throw new Error("Resolution failed");
        replace({ resolution: parsed, reviews: {} });
      }
      setAliasKeys([]);
    } catch {
      if (!controller.signal.aborted) setError("机会识别失败；此前结果仍保留，可重试。");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const proposals = value?.resolution.proposals ?? [];
  const linked = new Set(value?.aliases?.flat());
  const selected = (value ? resolutionMentions(value.resolution) : []).filter((m) =>
    aliasKeys.includes(mentionKey(m)),
  );
  const canLink = canGroupAliases(selected);
  function review(id: string, decision: OpportunityReview | null) {
    if (
      !value ||
      !proposals.some(
        (p) =>
          p.id === id &&
          p.status === "possible-match" &&
          !p.mentions.some((m) => linked.has(mentionKey(m))),
      )
    )
      return;
    const reviews = { ...value.reviews };
    if (decision === null) delete reviews[id];
    else reviews[id] = decision;
    replace({ ...value, reviews });
    setAliasKeys([]);
  }
  function link() {
    if (!value || !canLink) return;
    replace({ ...value, aliases: [...(value.aliases ?? []), selected.map(mentionKey)] });
    setAliasKeys([]);
  }
  function unlink(id: string) {
    if (value)
      replace({ ...value, aliases: (value.aliases ?? []).filter((keys) => !keys.includes(id)) });
  }
  function accept(id: string) {
    if (value) replace({ ...value, accepted: toggle(value.accepted ?? [], id) });
  }
  return {
    assessment,
    busy: loading || assessment.loading,
    result: value?.resolution,
    value,
    review,
    checkpoint: () => value,
    restore,
    loading,
    error,
    open,
    setOpen,
    run,
    cancel,
    reset: () => restore(),
    linked,
    aliasKeys,
    selectAlias: (id: string) => setAliasKeys(toggle(aliasKeys, id)),
    canLink,
    link,
    unlink,
    accept,
    retry: (id: string) => run([id], undefined, true),
  };
}
export type OpportunityWorkspace = ReturnType<typeof useOpportunityResolution>;
