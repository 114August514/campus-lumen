import { type Workflow } from "../domain/workflows";
import type { Investigation } from "../domain/investigation";
import { type Projects } from "../features/projects/useProjects";
import { type Turn as Message } from "../domain/projects";
import { type ContextTab } from "./ContextPanel";
import { createCheckpoint } from "../domain/workspace-checkpoint";
import { useEffect, useRef } from "react";
import type { RequirementWorkspace } from "../features/conversation/useRequirementWorkspace";
import type { ComparisonWorkspace } from "../features/comparison/useComparison";
import type { BriefWorkspace } from "../features/briefs/useBrief";
import { type Discovery } from "../features/discovery/useDiscovery";

type Options = {
  projects: Projects;
  requirements: RequirementWorkspace;
  comparison: ComparisonWorkspace;
  brief: BriefWorkspace;
  web: Discovery;
  messages: Message[];
  workflow: Workflow | undefined;
  investigation: Investigation | undefined;
  setContextTab: (tab: ContextTab) => void;
};
export function useTaskHistory({
  projects,
  requirements,
  comparison,
  brief,
  web,
  messages,
  workflow,
  investigation,
  setContextTab,
}: Options) {
  const project = projects.current;
  const initial = projects.active.initial;
  const { checkpoint: discovery, state: searchState } = web;
  const historyReady = useRef(false);
  const restoring = useRef(Boolean(initial));
  const lastWrite = useRef("");
  const state = JSON.stringify({
    requirement: requirements.checkpoint(),
    comparison: comparison.checkpoint(),
    discovery: discovery.results.length || discovery.acquired.length ? discovery : undefined,
    messages,
    workflow,
    investigation,
    artifactId: brief.active?.id,
    draft: brief.dirty ? brief.active : undefined,
  });
  useEffect(() => {
    if (initial) {
      const c = initial.checkpoint;
      requirements.restore(c.requirement);
      comparison.restore(c.comparison);
      brief.restore(initial.artifactId, initial.draft);

      if (c.discovery) web.restore(c.discovery, "history");
      setContextTab(c.discovery ? "sources" : "requirements");
      lastWrite.current = state;
    }
    historyReady.current = true;
  }, []);
  useEffect(() => {
    if (!historyReady.current) return;
    if (restoring.current) {
      // First render after async restore populates state; sync baseline without overwriting task timestamp.
      lastWrite.current = state;
      restoring.current = false;
      return;
    }
    if (!project.keepHistory || state === lastWrite.current || searchState === "loading") return;
    if (
      !messages.length &&
      !requirements.text &&
      !brief.dirty &&
      !brief.active &&
      !discovery.results.length
    )
      return;
    lastWrite.current = state;
    try {
      const v = JSON.parse(state);
      const checkpoint = createCheckpoint(v.requirement, v.comparison, undefined, v.discovery);
      const title =
        initial?.title ||
        messages.find((m) => m.role === "user")?.content ||
        requirements.text ||
        brief.active?.goal ||
        "资料研究";
      projects.remember({
        id: projects.active.id,
        projectId: project.id,
        title: title.slice(0, 128),
        updated: checkpoint.savedAt,
        messages,
        checkpoint,
        ...(workflow ? { workflow } : {}),
        ...(investigation ? { investigation } : {}),
        ...(brief.active ? { artifactId: brief.active.id } : {}),
        ...(brief.dirty && brief.active ? { draft: brief.active } : {}),
      });
    } catch {
      projects.reportError("当前进度未能写入历史，请先保存成果。");
    }
  }, [state, project.keepHistory, requirements.loading, searchState, projects.active.id]);
}
