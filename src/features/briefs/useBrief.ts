import { localKey, DEFAULT_PROJECT } from "../../domain/projects";
import { useRef, useState } from "react";
import { Brief, opportunityBrief, sourceBrief } from "../../domain/brief";
import { loadBriefs, removeBrief, saveBrief } from "../../domain/brief-file";
import type { ComparisonWorkspace } from "../comparison/ComparisonWorkspace";
import type { RequirementWorkspace } from "../conversation/RequirementWorkspace";
import type { Evidence } from "../../domain/evidence";
import { confirmedConditions } from "../../domain/opportunity-assessment";
import { sameInputs } from "../opportunities/useOpportunityAssessment";

export function useBrief(
  w: ComparisonWorkspace,
  requirements: RequirementWorkspace,
  projectId = DEFAULT_PROJECT,
  extraEvidence?: Map<string, Evidence[]>,
) {
  const store = {
    getItem: (k: string) => localStorage.getItem(localKey(k, projectId)),
    setItem: (k: string, data: string) => localStorage.setItem(localKey(k, projectId), data),
  };
  const [active, setActive] = useState<Brief>();
  const activeRef = useRef<Brief | undefined>(undefined);
  activeRef.current = active;
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState(() => {
    try {
      return loadBriefs(store);
    } catch {
      return null;
    }
  });
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const o = w.opportunities;
  const { run, selected } = o.assessment.state;
  const canSource =
    !w.loading &&
    w.results.some((r) => r.comparison) &&
    w.results.length === w.selected.length &&
    w.results.every((r) => w.selected.includes(r.source.versionId)) &&
    JSON.stringify(w.evaluatedRequirements) === JSON.stringify(requirements.confirmed);
  const canOpportunity =
    !o.busy &&
    !!run &&
    run.results.some((r) => r.assessment) &&
    sameInputs(run, selected, confirmedConditions(requirements.confirmed)) &&
    JSON.stringify(o.result?.versionIds) === JSON.stringify(w.selected);

  function show(brief: Brief, fresh = false) {
    if (
      dirty &&
      active &&
      brief !== active &&
      !window.confirm("当前成果尚未保存。放弃这份草稿并打开另一份吗？")
    )
      return false;
    activeRef.current = brief;
    setActive(brief);
    if (brief !== active) setDirty(fresh);
    setOpen(true);
    setError("");
    return true;
  }
  function create(mode: "source" | "opportunity") {
    const goal = requirements.context;
    try {
      if (mode === "source" && canSource)
        show(sourceBrief(goal, w.evaluatedRequirements, w.results, extraEvidence), true);
      if (mode === "opportunity" && canOpportunity && o.value && run) {
        const brief = opportunityBrief(goal, o.value, run);
        brief.openQuestions = requirements.confirmed
          .filter((r) => r.importance === "unresolved")
          .map((r) => r.description);
        show(brief, true);
      }
    } catch {
      setError("资料或评估结果不完整，请重新评估后再生成简报。");
    }
  }
  function update(
    change: Partial<Pick<Brief, "note" | "completed" | "turns" | "synthesis" | "goal">>,
  ) {
    setActive((old) => {
      const next = old ? { ...old, ...change } : old;
      activeRef.current = next;
      return next;
    });
    setDirty(true);
    setError("");
  }
  function selectScope(followUpScope: string[]) {
    const current = activeRef.current;
    if (!current) return;
    const next = { ...current, followUpScope };
    activeRef.current = next;
    setActive(next);
    // Persist just the selection on a saved brief. An unsaved note stays a draft.
    const saved = library?.find((b) => b.id === current.id);
    if (!saved) return;
    try {
      setLibrary(saveBrief({ ...saved, followUpScope }, store));
      setError("");
    } catch {
      setDirty(true);
      setError("未能保存勾选范围。请检查浏览器存储空间。");
    }
  }
  function appendTurn(turn: Brief["turns"][number]) {
    setActive((old) => {
      const next = old ? { ...old, turns: [...old.turns, turn] } : old;
      activeRef.current = next;
      return next;
    });
    setDirty(true);
    setError("");
  }
  function save() {
    const current = activeRef.current;
    if (!current) return;
    try {
      setLibrary(saveBrief(current, store));
      setDirty(false);
      setError("");
    } catch {
      setError("无法写入浏览器。请下载文件保留这份简报，或检查存储空间。");
    }
  }
  function remove(brief: Brief) {
    if (!window.confirm("从此浏览器删除这份已保存的成果？资料快照和已下载的文件会保留。")) return;
    try {
      setLibrary(removeBrief(brief.id, store));
      if (active?.id === brief.id) setDirty(true);
    } catch {
      setError("浏览器存储不可用，未能删除。");
    }
  }
  function reset() {
    activeRef.current = undefined;
    setOpen(false);
    setActive(undefined);
    setDirty(false);
    setError("");
  }
  function restore(id?: string, draft?: Brief) {
    const next = draft ?? library?.find((b) => b.id === id);
    activeRef.current = next;
    setActive(next);
    setDirty(!!draft);
    setOpen(false);
    setError("");
  }
  return {
    active,
    open,
    projectId,
    restore,
    reset,
    setOpen,
    library,
    dirty,
    error,
    canSource,
    canOpportunity,
    create,
    show,
    save,
    remove,
    update,
    selectScope,
    appendTurn,
  };
}
export type BriefWorkspace = ReturnType<typeof useBrief>;
