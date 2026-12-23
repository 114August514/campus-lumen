import { WorkflowDialog, type MethodStart } from "../features/research/WorkflowDialog";
import { GuidedQuestions } from "../features/conversation/GuidedQuestions";
import { instructions, type Workflow } from "../domain/workflows";
import { SourceLookup } from "../features/sources/SourceLookup";
import { InterestFeed } from "../features/discovery/InterestFeed";
import { ProjectFiles } from "../features/projects/ProjectFiles";
import { DeepResearch } from "../features/research/DeepResearch";
import type { Investigation } from "../domain/investigation";
import { ProjectDialog } from "../features/projects/ProjectDialog";
import { useProjects, type Projects } from "../features/projects/useProjects";
import { localKey, profileText, type Task } from "../domain/projects";
import { CampusDialog } from "../features/sources/CampusDialog";
import { ContextPanel, type ContextTab } from "./ContextPanel";
import { DiscoveryResults } from "../features/discovery/DiscoveryResults";
import { Composer } from "../features/conversation/Composer";
import { type Navigation } from "./Sidebar";
import { ResearchHome } from "../features/conversation/ResearchHome";
import { type StudySelection } from "../features/sources/StudyDialog";
import { type Brief, briefSources, briefType } from "../domain/brief";
import { CHECKPOINT_KEY, restoreCheckpoint } from "../domain/workspace-checkpoint";
import { useBrief } from "../features/briefs/useBrief";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { hasWork, savedTitle, type SavedCheckpoint } from "./WorkspaceControls";
import { useComparison } from "../features/comparison/useComparison";
import {
  RequirementDetails,
  useRequirementWorkspace,
} from "../features/conversation/RequirementWorkspace";
import { SourceAnalysisDialog, type SelectedSource } from "../features/sources/SourceAnalysis";
import { useDiscovery } from "../features/discovery/useDiscovery";
import { useCapabilities } from "./useCapabilities";
import { useTaskHistory } from "./useTaskHistory";
import {
  ConversationMessages,
  ResearchSummary,
} from "../features/conversation/ConversationMessages";
import { WorkspaceNotice } from "./WorkspaceNotice";
import { SearchConfirmation } from "../features/discovery/SearchConfirmation";
import { ComparisonDialogs } from "../features/comparison/ComparisonDialogs";
import { useConversation } from "../features/conversation/useConversation";
import { LibraryReader, ActiveBrief } from "./ReadingDialogs";
import { WorkspaceLayout, useWorkspaceLayout } from "./WorkspaceLayout";

export default function App() {
  const projects = useProjects();
  return <Workspace key={projects.active.key} projects={projects} />;
}

function Workspace({ projects }: { projects: Projects }) {
  const project = projects.current;
  const initial = projects.active.initial;
  const [workflow, setWorkflow] = useState<Workflow | undefined>(
    initial?.workflow ?? projects.active.workflow,
  );
  const [methods, setMethods] = useState<MethodStart | null>(null);
  const [guide, setGuide] = useState<string | null>(null);
  const [investigation, setInvestigation] = useState<Investigation | undefined>(
    initial?.investigation,
  );
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [researching, setResearching] = useState(false);
  const taskActions = useRef<HTMLDivElement>(null);
  const [editingProject, setEditingProject] = useState<"edit" | "create" | null>(null);
  const savedProgress = localKey(CHECKPOINT_KEY, project.id);
  const layout = useWorkspaceLayout();
  const { isMobile, setMobileNavOpen, showPanel, sourcesVisible, setSourcesVisible, closePanel } =
    layout;
  const [contextTab, setContextTab] = useState<ContextTab>("sources");
  const [composer, setComposer] = useState("");
  const [campus, setCampus] = useState<string | Brief | null>(null);
  const [lookup, setLookup] = useState<boolean | string>(false);
  const [fileQuery, setFileQuery] = useState<string | null>(null);

  const { access, campusAvailable, modelAvailable, canImport } = useCapabilities();
  const requirements = useRequirementWorkspace();
  const comparison = useComparison();

  const { messages, setMessages, converse, directAnswer, shareProfile } = useConversation({
    initial: initial?.messages,
    project,
    workflow,
    requirements,
    setComposer,
    onStart: () => setContextTab("requirements"),
    hidePanel: () => setSourcesVisible(false),
  });
  const web = useDiscovery({
    composer,
    confirmed: requirements.confirmed,
    setMessages,
    onSearch: (query) => {
      if (composer.trim() === query) setComposer("");
      setContextTab("sources");
      setSourcesVisible(false);
    },
    onCapture: comparison.refresh,
  });
  const {
    state: searchState,
    checkpoint: discovery,
    extraEvidence,
    stopSearch,
    requestSearchConfirmation,
  } = web;
  const searchResults = discovery.results;
  const brief = useBrief(comparison, requirements, project.id, extraEvidence);
  const reveal = (tab: ContextTab) => {
    setContextTab(tab);
    if (
      (tab === "comparison" || tab === "sources") &&
      !comparison.sources.length &&
      !comparison.refreshing
    )
      void comparison.refresh();
    setSourcesVisible(true);
  };
  const [study, setStudy] = useState<StudySelection | null>(null);
  const [recent, setRecent] = useState<ReturnType<typeof restoreCheckpoint> | null>(null);
  const defaultQuestion =
    composer.trim() ||
    requirements.context.trim() ||
    messages.find((m) => m.role === "user")?.content ||
    "";
  function readSources(
    ids = comparison.selected,
    question = defaultQuestion,
    format = requirements.proposal?.plan?.format,
  ) {
    setStudy({ question, versionIds: ids, format: format ?? "answer" });
    void comparison.refresh();
  }
  const [sourceDialog, setSourceDialog] = useState("");
  const [selectedSource, setSelectedSource] = useState<SelectedSource | null>(null);
  const composerRef = useRef<HTMLInputElement | null>(null);
  const navigate = (value: Navigation) => {
    setMobileNavOpen(false);
    if (value === "saved") {
      reveal("artifacts");
      return;
    }
    if (value === "methods") {
      setMethods({});
      return;
    }
    if (value === "lookup") {
      setLookup(true);
      return;
    }
    if (value === "files") {
      setFileQuery(composer.trim());
      return;
    }
    if (value === "library") {
      readSources();
      return;
    }
    if (value === "recent") {
      try {
        const raw = localStorage.getItem(savedProgress);
        setRecent(raw ? restoreCheckpoint(JSON.parse(raw)) : null);
      } catch {
        setRecent(null);
      }
    }
    if (value !== "workspace") {
      setSourceDialog(
        value === "recent" ? "最近对话" : value === "settings" ? "工作区设置" : "使用帮助",
      );
    }
  };

  const newConversation = () => {
    if (
      !project.keepHistory &&
      brief.dirty &&
      !window.confirm("还有未保存的成果，放弃并新建对话吗？")
    )
      return;
    projects.reset();
  };
  function openTask(task: Task) {
    if (
      !project.keepHistory &&
      brief.dirty &&
      !window.confirm("切换后将放弃未保存的成果，继续吗？")
    )
      return;
    setSourceDialog("");
    setMobileNavOpen(false);
    projects.open(task);
  }

  const restoreCheckpointRecord = (saved: SavedCheckpoint) => {
    web.restore(saved.discovery, "checkpoint");
    setResearching(false);
    setSelectedSource(null);
    setSourceDialog("");
    setStudy(null);
    setCampus(null);
    setFileQuery(null);
    brief.reset();
    setInvestigation(undefined);
    setRestoreEpoch((n) => n + 1);
    setWorkflow(undefined);
    requirements.restore(saved.requirement);
    comparison.restore(saved.comparison);
    const restoredDiscovery = saved.discovery;
    const hasComparison = !!saved.comparison.results.length || !!saved.comparison.opportunity;
    const title = savedTitle(saved);
    // Detach task identity so restoring a checkpoint never keeps Task A's title or overwrites Task A's saved history.
    projects.detach();
    setMessages(
      title
        ? [
            { id: Date.now(), role: "user", content: title },
            {
              id: Date.now() + 1,
              role: "assistant",
              task: true,
              content: restoredDiscovery
                ? "已恢复上次选择，检索结果尚未刷新。"
                : "已恢复上次保存的进度。",
            },
          ]
        : [],
    );
    setComposer("");
    setContextTab(restoredDiscovery && !hasComparison ? "sources" : "comparison");
    setSourcesVisible(!isMobile || hasComparison || !restoredDiscovery);
  };

  useTaskHistory({
    projects,
    requirements,
    comparison,
    brief,
    web,
    messages,
    workflow,
    investigation,
    setContextTab,
  });
  useEffect(() => {
    if ((messages.length > 1 || researching) && !searchResults.length && !brief.open)
      taskActions.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, requirements.loading, researching]);
  const startInformationTask = (input?: string) => {
    const goal = (input ?? composer).trim();
    if (!goal || goal.length > 8000 || requirements.loading || comparison.loading) return;
    web.cancelPending();
    // Explicit task start; clear any prior task brief and deep research so old actions never bleed into the new conversation.
    brief.reset();
    setInvestigation(undefined);
    setRestoreEpoch((n) => n + 1);
    setSelectedSource(null);
    setSourcesVisible(false);
    void converse(goal, []);
    void comparison.refresh();
  };

  const openRequirements = () => {
    requirements.showDetails(composer.trim() || undefined);
  };

  const sendMessage = () => {
    const content = composer.trim();
    if (!content) return;
    if (messages.length === 0) {
      startInformationTask(content);
      return;
    }
    void converse(content, messages);
  };

  const fillPrompt = (prompt: string) => {
    setComposer(prompt);
    composerRef.current?.focus();
  };

  const home = messages.length === 0;
  const plan = requirements.proposal?.plan;
  const showPlan =
    messages.some((m) => m.task) &&
    !researching &&
    !searchResults.length &&
    searchState !== "loading";
  const nextStep =
    showPlan && !requirements.loading && !requirements.pending.length && !investigation
      ? plan?.next
      : undefined;
  const suggestCampus =
    nextStep === "campus" && campusAvailable && requirements.text.trim().length <= 300;
  const workspace = (
    <ContextPanel
      onDirect={directAnswer}
      onInfo={() => setSourceDialog("工作区设置")}
      onClose={closePanel}
      onSelect={setSelectedSource}
      onRead={readSources}
      onCompareReading={() => readSources(comparison.selected, defaultQuestion, "comparison")}
      tab={contextTab}
      onTabChange={reveal}
      searching={searchState === "loading"}
      requirements={requirements}
      comparison={comparison}
      brief={brief}
      onSearchTask={() =>
        requestSearchConfirmation(composer.trim() || plan?.publicQuery || requirements.text)
      }
      discovery={discovery}
      onRestoreWorkspace={restoreCheckpointRecord}
    />
  );
  const questionBox = (
    <>
      {workflow && (
        <Stack direction="row" sx={{ gap: 1, alignItems: "center", mb: 1, flexWrap: "wrap" }}>
          <Button size="small" onClick={() => setMethods({ active: workflow })}>
            工作流 · {workflow.name}
          </Button>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            附研究方法，不含项目背景
          </Typography>
          {!messages.length && (
            <Button size="small" color="inherit" onClick={() => setWorkflow(undefined)}>
              移除
            </Button>
          )}
        </Stack>
      )}
      <Composer
        history={project.keepHistory}
        sharing={shareProfile}
        home={home}
        value={composer}
        inputRef={composerRef}
        onChange={setComposer}
        onCampus={campusAvailable ? () => setCampus(composer.trim()) : undefined}
        onSubmit={sendMessage}
        onRead={() => readSources()}
        onSearch={() => requestSearchConfirmation()}
        onClarify={openRequirements}
        busy={requirements.loading || comparison.loading || researching}
        searching={searchState === "loading" || researching}
      />
    </>
  );
  // A newly mounted phone drawer must never cover an open reading or assessment dialog.
  const showDrawer =
    !methods &&
    guide === null &&
    !lookup &&
    sourcesVisible &&
    !brief.open &&
    !comparison.open &&
    !comparison.opportunities.open &&
    !selectedSource &&
    !study &&
    fileQuery === null &&
    campus === null &&
    !web.confirmation.open &&
    !requirements.details &&
    !sourceDialog;

  return (
    <Box className="app-shell">
      <WorkspaceLayout
        layout={layout}
        workspace={workspace}
        showDrawer={showDrawer}
        openWorkspace={() => reveal(contextTab)}
        composer={composer}
        sidebar={{
          lookup: access.sources,
          files: canImport,
          projects,
          brief,
          onTask: openTask,
          onNew: newConversation,
          onNavigate: navigate,
          onProject: (action) => {
            if (
              action !== "edit" &&
              !project.keepHistory &&
              brief.dirty &&
              !window.confirm("切换后将放弃未保存的成果，继续吗？")
            )
              return;
            setMobileNavOpen(false);
            if (typeof action === "string") setEditingProject(action);
            else projects.update(action);
          },
        }}
      >
        {" "}
        {projects.warning && <Alert severity="warning">{projects.warning}</Alert>}
        {home ? (
          <ResearchHome
            brief={brief}
            onExample={fillPrompt}
            feed={
              campusAvailable && project.interests.length ? (
                <InterestFeed
                  topics={project.interests}
                  open={setCampus}
                  edit={() => setEditingProject("edit")}
                />
              ) : null
            }
          >
            {questionBox}
          </ResearchHome>
        ) : (
          <Box className="conversation-area">
            <ConversationMessages messages={messages} pending={requirements.pending[0]} />
            <Box ref={taskActions} className="task-anchor" />
            {searchState === "loading" && (
              <Button sx={{ alignSelf: "flex-start" }} onClick={stopSearch}>
                停止搜索
              </Button>
            )}

            {showPlan && <ResearchSummary requirements={requirements} latest={messages.at(-1)} />}
            {!!requirements.pending.length &&
              !requirements.loading &&
              (!sourcesVisible || contextTab !== "requirements") && (
                <Stack
                  direction="row"
                  useFlexGap
                  sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
                >
                  <Typography variant="body2">{requirements.pending[0]}</Typography>
                  <Button size="small" onClick={directAnswer}>
                    直接回答
                  </Button>
                </Stack>
              )}
            <Stack
              className="task-options"
              direction="row"
              useFlexGap
              sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}
            >
              {suggestCampus && (
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => setCampus(requirements.text.trim())}
                >
                  查校内资料
                </Button>
              )}
              {(messages.some((m) => m.task) || investigation) && !requirements.loading && (
                <DeepResearch
                  suggestedAction={suggestCampus ? "campus" : nextStep}
                  key={restoreEpoch}
                  links={access.links}
                  onAccess={setLookup}
                  requirements={requirements}
                  initial={investigation}
                  save={setInvestigation}
                  onBusy={setResearching}
                  workflow={workflow}
                  profile={shareProfile ? profileText(project) : ""}
                  onReady={(b) => {
                    const ids = briefSources(b).map((m) => m.member.source.versionId);
                    void comparison.refresh(ids);
                    brief.show(b, true);
                  }}
                  onPreview={(s) =>
                    setSelectedSource({
                      kind: "local",
                      preview: true,
                      source: { ...s, kind: "research-web", characters: 0 },
                    })
                  }
                />
              )}
              {showPlan && (
                <>
                  <Button
                    color="inherit"
                    size="small"
                    disabled={requirements.loading || requirements.text.trim().length < 2}
                    onClick={() =>
                      requestSearchConfirmation(plan?.publicQuery ?? requirements.text)
                    }
                  >
                    核对检索词
                  </Button>
                  {(!showPanel || contextTab !== "requirements") && (
                    <Button size="small" color="inherit" onClick={() => reveal("requirements")}>
                      {web.confirmation.activeCriteria.length ? "查看筛选条件" : "确认需求"}
                    </Button>
                  )}
                  {comparison.sources.length > 0 && (
                    <Button
                      size="small"
                      color="secondary"
                      onClick={() => readSources()}
                      disabled={comparison.refreshing}
                    >
                      {comparison.refreshing
                        ? "读取资料库…"
                        : "公开资料：" + comparison.sources.length + " 份"}
                    </Button>
                  )}
                  {(requirements.confirmed.some((r) => r.importance !== "unresolved") ||
                    plan?.format === "comparison") && (
                    <Button
                      size="small"
                      color="secondary"
                      aria-label="选择候选并比较"
                      onClick={() => reveal("comparison")}
                    >
                      比较
                    </Button>
                  )}
                </>
              )}
            </Stack>

            {searchResults.length > 0 && (
              <DiscoveryResults
                {...web.results}
                onSelect={setSelectedSource}
                onRead={() => readSources(web.capturedIds)}
                onCompare={() => reveal("comparison")}
              />
            )}
            {(brief.canOpportunity || brief.canSource || brief.active) && (
              <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1, mt: 1 }}>
                {brief.canOpportunity && (
                  <Button variant="contained" onClick={() => brief.create("opportunity")}>
                    生成机会简报
                  </Button>
                )}
                {brief.canSource && (
                  <Button variant="outlined" onClick={() => brief.create("source")}>
                    生成资料简报
                  </Button>
                )}
                {brief.active && (
                  <Button onClick={() => brief.show(brief.active!)}>
                    打开{briefType(brief.active)}并追问
                  </Button>
                )}
              </Stack>
            )}
            {questionBox}
          </Box>
        )}
      </WorkspaceLayout>{" "}
      {guide !== null && (
        <GuidedQuestions
          context={guide}
          direct={(text) => {
            setGuide(null);
            setSourcesVisible(false);
            void converse(text, messages, true);
          }}
          close={() => setGuide(null)}
          save={(method) => setMethods({ method })}
          apply={(text) => {
            setGuide(null);
            requirements.setDetails(null);
            setComposer(text);
            composerRef.current?.focus();
          }}
        />
      )}
      {methods && (
        <WorkflowDialog
          start={methods}
          project={project.id}
          close={() => setMethods(null)}
          use={(method) => {
            if (
              !project.keepHistory &&
              brief.dirty &&
              !window.confirm("新对话将放弃未保存的成果，继续吗？")
            )
              return;
            projects.reuse(method);
          }}
        />
      )}
      <RequirementDetails
        workspace={requirements}
        onGuide={(context) => {
          setGuide(
            [
              context,
              ...requirements.confirmed.map((r) => r.description),
              shareProfile ? profileText(project) : "",
              workflow ? instructions(workflow) : "",
            ]
              .filter(Boolean)
              .join("\n"),
          );
          requirements.setDetails(null);
        }}
        onSaved={() => {
          setContextTab("requirements");
          setSourcesVisible(true);
        }}
      />
      {editingProject && (
        <ProjectDialog
          fresh={editingProject === "create"}
          projects={projects}
          requirements={requirements}
          onClose={() => setEditingProject(null)}
        />
      )}
      {lookup && (
        <SourceLookup
          browser={access.browser}
          links={access.links}
          waiting={typeof lookup === "string" ? lookup : null}
          render={access.render}
          personal={access.personal}
          onClose={() => setLookup(false)}
          onOpen={(source) => {
            setLookup(false);
            setSelectedSource(source);
            void comparison.refresh();
          }}
        />
      )}
      {fileQuery !== null && (
        <ProjectFiles
          project={project.id}
          initial={fileQuery}
          modelAvailable={modelAvailable}
          onClose={() => setFileQuery(null)}
          onPreview={setSelectedSource}
          onReady={(result) => {
            if (brief.show(result, true)) {
              setFileQuery(null);
              setComposer("");
            }
          }}
        />
      )}
      {campus !== null && (
        <CampusDialog
          initial={campus}
          saveDraft={brief.dirty ? brief.save : undefined}
          saveError={brief.error}
          modelAvailable={modelAvailable}
          onPreview={setSelectedSource}
          onClose={() => setCampus(null)}
          onOpen={(result) => {
            if (brief.show(result, true)) {
              setCampus(null);
              setComposer("");
            }
          }}
        />
      )}
      {study && (
        <LibraryReader
          selection={study}
          brief={brief}
          comparison={comparison}
          onSelect={setSelectedSource}
          onSearch={(query) => requestSearchConfirmation(query, false)}
          onClose={() => setStudy(null)}
          onRead={(result) => {
            if (isMobile) setSourcesVisible(false);
            if (composer.trim() === result.goal) setComposer("");
          }}
        />
      )}
      <ComparisonDialogs
        brief={brief}
        comparison={comparison}
        requirements={requirements}
        onSelect={setSelectedSource}
      />
      <SearchConfirmation {...web.confirmation} />
      <ActiveBrief
        brief={brief}
        comparison={comparison}
        projectId={project.id}
        onSelect={setSelectedSource}
        onMethod={(active) => setMethods({ brief: active })}
        onSearch={(query) => requestSearchConfirmation(query, false)}
        onAdjust={(active) => {
          if (active.reading?.files) setFileQuery(active.goal);
          else if (active.reading?.campus) setCampus(active);
          else if (active.reading)
            readSources(
              briefSources(active).map((s) => s.member.source.versionId),
              active.goal,
              active.reading.format,
            );
          else reveal("requirements");
        }}
      />
      <SourceAnalysisDialog
        selected={selectedSource}
        confirmedRequirements={requirements.confirmed}
        onClose={() => setSelectedSource(null)}
      />
      <WorkspaceNotice
        title={sourceDialog}
        onClose={() => setSourceDialog("")}
        projects={projects}
        onOpen={openTask}
        messages={messages}
        recent={recent}
        hasProgress={hasWork(requirements, comparison) || searchResults.length > 0}
        onRestore={restoreCheckpointRecord}
        showArtifacts={() => reveal("artifacts")}
      />
    </Box>
  );
}
