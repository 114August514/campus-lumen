import { WorkflowDialog, type MethodStart } from "../features/research/WorkflowDialog";
import { GuidedQuestions } from "../features/conversation/GuidedQuestions";
import { instructions, type Workflow } from "../domain/workflows";
import { TrialControls } from "../features/account/TrialControls";
import { inTrial, apiFetch, metered } from "../session";
import { SourceLookup } from "../features/sources/SourceLookup";
import { InterestFeed } from "../features/discovery/InterestFeed";
import { ProjectFiles } from "../features/projects/ProjectFiles";
import { localFiles } from "../domain/project-files";
import { DeepResearch } from "../features/research/DeepResearch";
import type { Investigation } from "../domain/investigation";
import { ProjectDialog, TaskRows } from "../features/projects/ProjectDialog";
import { useProjects, type Projects } from "../features/projects/useProjects";
import {
  chatContext,
  localKey,
  profileText,
  type Turn as Message,
  type Task,
} from "../domain/projects";
import { CampusDialog } from "../features/sources/CampusDialog";
import { ContextPanel, type ContextTab } from "./ContextPanel";
import { DiscoveryResults, type SearchMeta } from "../features/discovery/DiscoveryResults";
import {
  BrandMark,
  Composer,
  ResearchHome,
  Sidebar,
  type Navigation,
} from "../features/conversation/ResearchHome";
import ViewSidebarOutlined from "@mui/icons-material/ViewSidebarOutlined";
import { StudyDialog, type StudySelection } from "../features/sources/StudyDialog";
import { type Brief, briefSources, briefType } from "../domain/brief";
import {
  CHECKPOINT_KEY,
  restoreCheckpoint,
  createCheckpoint,
} from "../domain/workspace-checkpoint";
import { BriefReader } from "../features/briefs/BriefReader";
import { useBrief } from "../features/briefs/useBrief";
import { OpportunityDialog } from "../features/opportunities/OpportunityWorkspace";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Checkbox,
  FormControlLabel,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import CloseRounded from "@mui/icons-material/CloseRounded";
import MenuRounded from "@mui/icons-material/MenuRounded";
import type { DiscoveryCheckpoint } from "../domain/workspace-checkpoint";
import { hasWork, savedTitle, type SavedCheckpoint } from "./WorkspaceControls";
import { ComparisonDialog, useComparison } from "../features/comparison/ComparisonWorkspace";
import {
  RequirementDetails,
  useRequirementWorkspace,
} from "../features/conversation/RequirementWorkspace";
import { SourceAnalysisDialog, type SelectedSource } from "../features/sources/SourceAnalysis";
import type {
  SearchDiscoveryResponse,
  DiscoverySearchResult,
} from "../server/services/search-discovery";
import type { SourceAnalysisBatchResponse } from "../server/services/source-analysis-batch";
import { WEB_FIRST_LIMIT, WEB_EXPANSIONS } from "../search/types";
import { canonicalSearchResultKey, mergeDiscoveryResults } from "../search/merge-results";

type SearchState = "idle" | "loading" | "success" | "error";

function isSearchDiscoveryResponse(value: unknown): value is SearchDiscoveryResponse {
  if (!value || typeof value !== "object") return false;
  const response = value as Record<string, unknown>;
  if (
    typeof response.provider !== "string" ||
    !Array.isArray(response.requestIds) ||
    !response.requestIds.every((item) => typeof item === "string") ||
    !["model-expanded", "direct", "direct-fallback"].includes(String(response.strategy)) ||
    !(typeof response.searchTimeMs === "number") ||
    !(typeof response.costUsd === "number" || response.costUsd === null) ||
    !Array.isArray(response.queries) ||
    !response.queries.every((item) =>
      Boolean(
        item &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).query === "string" &&
        typeof (item as Record<string, unknown>).purpose === "string",
      ),
    ) ||
    !Array.isArray(response.resolvedSearchTypes) ||
    !response.resolvedSearchTypes.every((item) => typeof item === "string") ||
    !Array.isArray(response.warnings) ||
    !response.warnings.every((item) => typeof item === "string") ||
    !Array.isArray(response.notices) ||
    !response.notices.every((item) => typeof item === "string") ||
    !Array.isArray(response.results)
  )
    return false;
  return response.results.every((item) => {
    if (!item || typeof item !== "object") return false;
    const result = item as Record<string, unknown>;
    return (
      typeof result.rank === "number" &&
      typeof result.providerResultId === "string" &&
      typeof result.url === "string" &&
      (typeof result.title === "string" || result.title === null) &&
      (typeof result.publishedAt === "string" || result.publishedAt === null) &&
      (typeof result.author === "string" || result.author === null) &&
      (typeof result.providerScore === "number" || result.providerScore === null) &&
      Array.isArray(result.highlights) &&
      result.highlights.every((highlight) => typeof highlight === "string") &&
      Array.isArray(result.matchedQueries) &&
      result.matchedQueries.every((query) => typeof query === "string") &&
      Array.isArray(result.providerRanks) &&
      result.providerRanks.every((rank) => typeof rank === "number")
    );
  });
}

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
  const shareProfile = project.useForChat && !workflow;
  const [investigation, setInvestigation] = useState<Investigation | undefined>(
    initial?.investigation,
  );
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [researching, setResearching] = useState(false);
  const taskActions = useRef<HTMLDivElement>(null);
  const [editingProject, setEditingProject] = useState<"edit" | "create" | null>(null);
  const historyReady = useRef(false);
  const restoring = useRef(Boolean(initial));
  const lastWrite = useRef("");
  const savedProgress = localKey(CHECKPOINT_KEY, project.id);
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down("lg"));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => {
    if (isMobile) setMobileNavOpen(false);
  }, [isMobile]);
  const trigger = useRef<HTMLButtonElement>(null);
  const [sourcesVisible, setSourcesVisible] = useState(false);
  const [navVisible, setNavVisible] = useState(true);
  const [contextTab, setContextTab] = useState<ContextTab>("sources");
  const [searchState, setSearchState] = useState<SearchState>("idle");
  const [searchResults, setSearchResults] = useState<DiscoverySearchResult[]>([]);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | null>(null);
  const [selectedSearchIds, setSelectedSearchIds] = useState<string[]>([]);
  const [batchResults, setBatchResults] = useState<SourceAnalysisBatchResponse["results"]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState("");
  const activeBatch = useRef<AbortController | null>(null);
  const [composer, setComposer] = useState("");
  const [campusAvailable, setCampusAvailable] = useState(false);
  const [modelAvailable, setModelAvailable] = useState(false);
  const [campus, setCampus] = useState<string | Brief | null>(null);
  const [lookup, setLookup] = useState<boolean | string>(false);
  const [access, setAccess] = useState({
    sources: false,
    personal: false,
    browser: false,
    render: false,
    links: false,
  });
  const [canImport, setCanImport] = useState(false);
  const [fileQuery, setFileQuery] = useState<string | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    void apiFetch("/api/health", { signal: ctl.signal })
      .then((r) => r.json())
      .then((data) => {
        if (ctl.signal.aborted) return;
        setAccess({
          browser: data.browserAccess === true,
          links: data.linkAvailable === true,
          sources: data.sourceAccess === true,
          personal: data.personalAccess === true,
          render: data.renderAvailable === true,
        });
        setCampusAvailable(data.campusAvailable === true);
        setCanImport(data.fileImport === true);
        setModelAvailable(data.modelConfigured === true);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, []);
  const requirements = useRequirementWorkspace();
  const comparison = useComparison();
  const extraEvidence = useMemo(() => {
    const map = new Map<string, import("../domain/evidence").Evidence[]>();
    for (const item of batchResults) {
      const id = item.source?.sourceVersionId;
      if (!id || !item.extraction?.proposals.length) continue;
      const ev = item.extraction.proposals.flatMap((p) => p.evidence);
      if (ev.length) map.set(id, [...(map.get(id) ?? []), ...ev]);
    }
    return map;
  }, [batchResults]);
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
  const [messages, setMessages] = useState<Message[]>(initial?.messages ?? []);
  const [study, setStudy] = useState<StudySelection | null>(null);
  const [recent, setRecent] = useState<ReturnType<typeof restoreCheckpoint> | null>(null);
  const [includeCriteria, setIncludeCriteria] = useState(true);
  const activeCriteria = includeCriteria
    ? requirements.confirmed.filter((r) => r.importance !== "unresolved")
    : [];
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
  const [searchConfirmOpen, setSearchConfirmOpen] = useState(false);
  const [pendingSearchQuery, setPendingSearchQuery] = useState("");
  const [pendingLimit, setPendingLimit] = useState(WEB_FIRST_LIMIT);
  const [editingSearch, setEditingSearch] = useState(false);
  const composerRef = useRef<HTMLInputElement | null>(null);
  const activeSearch = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      activeSearch.current?.abort();
      activeBatch.current?.abort();
    },
    [],
  );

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
    activeSearch.current?.abort();
    activeBatch.current?.abort();
    setBatchLoading(false);
    setResearching(false);
    setSelectedSource(null);
    setSourceDialog("");
    setSearchConfirmOpen(false);
    setPendingSearchQuery("");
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
    setSearchState(restoredDiscovery?.results.length ? "success" : "idle");
    setSearchResults(restoredDiscovery?.results ?? []);
    setSearchMeta(restoredDiscovery?.meta ?? null);
    setSelectedSearchIds(restoredDiscovery?.selected ?? []);
    setBatchResults(restoredDiscovery?.acquired ?? []);
    setBatchError("");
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

  const discovery: DiscoveryCheckpoint = {
    results: searchResults,
    selected: selectedSearchIds,
    meta: searchMeta,
    acquired: batchResults.flatMap((item) =>
      item.source && (item.status === "done" || item.status === "extraction-failed")
        ? [{ title: item.title, url: item.url, status: item.status, source: item.source }]
        : [],
    ),
  };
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
      if (c.discovery) {
        setSearchResults(c.discovery.results);
        setSearchMeta(c.discovery.meta);
        setSelectedSearchIds(c.discovery.selected);
        setBatchResults(c.discovery.acquired);
        setSearchState("success");
      }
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
      !searchResults.length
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

  useEffect(() => {
    if ((messages.length > 1 || researching) && !searchResults.length && !brief.open)
      taskActions.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, requirements.loading, researching]);
  async function converse(goal: string, previous: Message[], skip = false, resume = false) {
    const now = Date.now();
    const turn: Message = {
      id: now,
      role: "user",
      task: true,
      content: goal,
      conversational: true,
    };
    if (!resume) {
      setComposer("");
      setMessages([...previous, turn]);
    }
    setContextTab("requirements");
    const history = chatContext(
      previous,
      goal,
      { ...project, useForChat: shareProfile },
      requirements.confirmed.filter((r) => r.importance !== "unresolved").map((r) => r.description),
      previous.length ? requirements.text : "",
    );
    const reviewed = workflow
      ? JSON.stringify({
          latest: goal,
          workflow: instructions(workflow),
          rounds: workflow.rounds,
          format: workflow.format,
          context: history,
        })
      : history;
    const next = resume
      ? requirements.text
      : previous.length
        ? [requirements.text, goal].filter(Boolean).join("\n").slice(-8000)
        : goal;
    const direct = skip || requirements.direct;
    const response = await requirements.generate(next, reviewed, direct);
    if (response && (response.reply || (!direct && response.questions[0])))
      setMessages((old) => [
        ...old,
        {
          id: now + 1,
          role: "assistant",
          content: response.reply ?? "",
          conversational: true,
          ...(!direct && response.questions[0] ? { clarification: response.questions[0] } : {}),
        },
      ]);
  }
  function directAnswer() {
    setSourcesVisible(false);
    const last = [...messages].reverse().find((m) => m.role === "user" && m.conversational);
    void converse(last?.content || requirements.context, messages, true, !!last);
  }
  const startInformationTask = (input?: string) => {
    const goal = (input ?? composer).trim();
    if (!goal || goal.length > 8000 || requirements.loading || comparison.loading) return;
    activeSearch.current?.abort();
    activeBatch.current?.abort();
    setBatchLoading(false);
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

  const requestSearchConfirmation = (
    input?: string,
    withCriteria = true,
    limit = WEB_FIRST_LIMIT,
  ) => {
    const query = (input ?? composer).trim();
    if (searchState === "loading") return;
    setPendingLimit(limit);
    setIncludeCriteria(withCriteria);
    setEditingSearch(query.length < 2 || query.length > 4000);
    setPendingSearchQuery(query);
    setSearchConfirmOpen(true);
  };

  function continueSearch() {
    const last = searchMeta?.lastSearch;
    const limit = WEB_EXPANSIONS.find((n) => n > (last?.limit ?? WEB_FIRST_LIMIT));
    requestSearchConfirmation(
      limit ? (last?.query ?? searchMeta?.queries[0]?.query ?? "") : "",
      false,
      limit,
    );
  }

  const sendMessage = () => {
    const content = composer.trim();
    if (!content) return;
    if (messages.length === 0) {
      startInformationTask(content);
      return;
    }
    void converse(content, messages);
  };

  const searchPublicSources = async (taskQuery?: string) => {
    const query = (taskQuery ?? composer).trim();
    if (query.length < 2 || query.length > 4000 || searchState === "loading") return;
    activeSearch.current?.abort();
    activeBatch.current?.abort();
    setBatchLoading(false);
    const controller = new AbortController();
    activeSearch.current = controller;
    const now = Date.now();
    const assistantId = now + 1;
    setMessages((current) => [
      ...current,
      ...(current.some((m) => m.role === "user" && m.content === query)
        ? []
        : [{ id: now, role: "user" as const, content: query }]),
      { id: assistantId, role: "assistant", content: "正在搜索网页…", search: true },
    ]);
    if (composer.trim() === query) setComposer("");
    setSearchState("loading");

    setContextTab("sources");
    setSourcesVisible(false);

    try {
      const response = await apiFetch("/api/search/discover", {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          query,
          confirmedRequirements: activeCriteria,
          limit: pendingLimit,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          response.status === 429
            ? "联网额度不足或有请求正在处理，已保留原结果。"
            : response.status === 503
              ? "搜索服务尚未配置。可以先问资料库里已有的内容。"
              : response.status === 502
                ? "搜索服务暂时不可用，请稍后重试。"
                : "搜索请求未完成。";
        throw new Error(message);
      }
      if (!isSearchDiscoveryResponse(payload)) {
        throw new Error("搜索服务返回了无法识别的结果格式。");
      }
      if (controller.signal.aborted) return;
      const result = payload;
      const mergedResults = mergeDiscoveryResults(searchResults, result.results);
      const addedCount = mergedResults.length - searchResults.length;
      setSearchResults(mergedResults);
      const lastSearch = { query, limit: pendingLimit };
      setSearchMeta((previous) =>
        previous
          ? {
              lastSearch,
              provider: result.provider,
              searchTimeMs: previous.searchTimeMs + result.searchTimeMs,
              warnings: [...new Set([...previous.warnings, ...result.warnings])],
              notices: [...new Set([...previous.notices, ...result.notices])],
              strategy:
                previous.strategy === "model-expanded" || result.strategy === "model-expanded"
                  ? "model-expanded"
                  : result.strategy,
              queries: [
                ...new Map(
                  [...previous.queries, ...result.queries].map((item) => [item.query, item]),
                ).values(),
              ],
              costUsd:
                previous.costUsd === null || result.costUsd === null
                  ? null
                  : previous.costUsd + result.costUsd,
            }
          : {
              lastSearch,
              provider: result.provider,
              searchTimeMs: result.searchTimeMs,
              warnings: result.warnings,
              notices: result.notices,
              strategy: result.strategy,
              queries: result.queries,
              costUsd: result.costUsd,
            },
      );
      setSearchState("success");
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                search: true,
                content: result.results.length
                  ? searchResults.length
                    ? `新增 ${addedCount} 个网页，共 ${mergedResults.length} 个。`
                    : `找到 ${mergedResults.length} 个网页。`
                  : "没有新结果，换个关键词试试。",
              }
            : message,
        ),
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      const message =
        error instanceof TypeError
          ? "暂时连接不到搜索服务。请稍后再试。"
          : error instanceof Error
            ? error.message
            : "搜索请求未完成。";
      setSearchState("error");

      setMessages((current) =>
        current.map((item) => (item.id === assistantId ? { ...item, content: message } : item)),
      );
    }
  };

  const stopSearch = () => {
    activeSearch.current?.abort();
    setSearchState(searchResults.length ? "success" : "idle");
    setMessages((old) =>
      old.map((m, i) =>
        i === old.length - 1 && m.role === "assistant"
          ? { ...m, content: "这次检索已停止，已显示的候选仍保留。" }
          : m,
      ),
    );
  };

  const toggleSearchResult = (id: string) => {
    setSelectedSearchIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < 5
          ? [...current, id]
          : current,
    );
  };

  const analyzeSelectedSources = async () => {
    const selected = searchResults.filter((result) => selectedSearchIds.includes(result.url));
    if (!selected.length || selected.length > 5 || batchLoading) return;
    activeBatch.current?.abort();
    const controller = new AbortController();
    activeBatch.current = controller;
    setBatchLoading(true);
    setBatchError("");
    try {
      const response = await apiFetch("/api/sources/analyze-batch", {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sources: selected.map((source) => ({
            url: source.url,
            title: (source.title || source.url).slice(0, 200),
            kind: "public-discovery",
          })),
          confirmedRequirements: requirements.confirmed.filter(
            (r) => r.importance !== "unresolved",
          ),
        }),
      });
      if (!response.ok)
        throw new Error(
          response.status === 503
            ? "暂时无法获取或分析网页。"
            : "批量获取未完成，请检查来源或稍后重试。",
        );
      const payload = (await response.json()) as SourceAnalysisBatchResponse;
      const statuses = new Set([
        "done",
        "not-returned",
        "retrieval-failed",
        "persistence-failed",
        "extraction-failed",
        "cancelled",
      ]);
      if (
        typeof payload.provider !== "string" ||
        !Array.isArray(payload.results) ||
        payload.results.length !== selected.length ||
        payload.results.some(
          (item) =>
            !selected.some((source) => source.url === item.url) ||
            typeof item.title !== "string" ||
            !statuses.has(item.status) ||
            (item.source !== undefined && typeof item.source.sourceVersionId !== "string") ||
            (item.extraction !== undefined && !Array.isArray(item.extraction.proposals)),
        )
      ) {
        throw new Error("批量分析结果格式异常。");
      }
      if (controller.signal.aborted) return;
      setBatchResults((previous) => [
        ...new Map(
          [...previous, ...payload.results].map((item) => [
            canonicalSearchResultKey(item.url),
            item,
          ]),
        ).values(),
      ]);
      setSelectedSearchIds([]);
      const acquired = payload.results.flatMap((item) =>
        item.source ? [item.source.sourceVersionId] : [],
      );
      if (acquired.length) await comparison.refresh(acquired);
    } catch (error) {
      if (!controller.signal.aborted)
        setBatchError(error instanceof Error ? error.message : "批量获取未完成。");
    } finally {
      if (!controller.signal.aborted) setBatchLoading(false);
    }
  };

  const fillPrompt = (prompt: string) => {
    setComposer(prompt);
    composerRef.current?.focus();
  };

  const closePanel = () => {
    setSourcesVisible(false);
    requestAnimationFrame(() => trigger.current?.focus());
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
  const showNav = !isMobile && navVisible;
  const showPanel = !isMobile && sourcesVisible;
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
    !searchConfirmOpen &&
    !requirements.details &&
    !sourceDialog;

  return (
    <Box className="app-shell">
      <Drawer
        variant={isMobile ? "temporary" : "persistent"}
        open={isMobile ? mobileNavOpen : navVisible}
        onClose={() => setMobileNavOpen(false)}
        className="left-drawer"
        sx={{
          width: showNav ? 256 : 0,
          flexShrink: 0,
          "& .MuiDrawer-paper": { width: isMobile ? 288 : 256 },
        }}
      >
        <Sidebar
          lookup={access.sources}
          files={canImport}
          projects={projects}
          onProject={(action) => {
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
          }}
          onTask={openTask}
          brief={brief}
          onNew={newConversation}
          onNavigate={navigate}
          onCollapse={() => (isMobile ? setMobileNavOpen(false) : setNavVisible(false))}
        />
      </Drawer>
      <Box component="main" className={showPanel ? "main-shell with-context" : "main-shell"}>
        <Box component="header" className="topbar">
          {!showNav && (
            <>
              <IconButton
                aria-label="打开导航"
                onClick={() => (isMobile ? setMobileNavOpen(true) : setNavVisible(true))}
              >
                <MenuRounded fontSize="small" />
              </IconButton>
              <BrandMark size={20} />
              <Typography
                component="span"
                sx={{
                  fontWeight: 600,
                  fontSize: 15,
                  display: inTrial ? { xs: "none", sm: "inline" } : "inline",
                }}
              >
                Campus Lumen
              </Typography>
            </>
          )}
          <Box sx={{ flex: 1 }} />
          {inTrial && <TrialControls query={composer} />}
          {!showPanel && (
            <Button
              color="inherit"
              ref={trigger}
              aria-label="打开工作区"
              aria-expanded={sourcesVisible}
              size="small"
              onClick={() => reveal(contextTab)}
              startIcon={<ViewSidebarOutlined />}
            >
              工作区
            </Button>
          )}
        </Box>
        <Box className={showPanel ? "workspace-content" : "workspace-content no-sources"}>
          <Box className="center-column">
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
                <Stack spacing={2.2}>
                  {messages
                    .filter((m) => m.content || m !== messages.at(-1))
                    .map((message) => (
                      <Stack
                        key={message.id}
                        direction="row"
                        spacing={1.2}
                        sx={{
                          justifyContent: message.role === "user" ? "flex-end" : "flex-start",
                          alignItems: "flex-start",
                        }}
                      >
                        {message.role === "assistant" && <BrandMark />}
                        <Paper
                          variant="outlined"
                          className={
                            message.role === "user"
                              ? "message-bubble user-message"
                              : "message-bubble assistant-message"
                          }
                        >
                          {message.role === "user" &&
                          (message.content.length > 90 || message.content.includes("\n")) ? (
                            <Box component="details">
                              <Typography component="summary" variant="body2">
                                查看原始问题
                              </Typography>
                              <Typography sx={{ mt: 1 }}>{message.content}</Typography>
                            </Box>
                          ) : (
                            <Typography>{message.content}</Typography>
                          )}
                          {message.clarification &&
                            messages.at(-1) !== message &&
                            message.clarification !== requirements.pending[0] && (
                              <Typography>{message.clarification}</Typography>
                            )}
                        </Paper>
                      </Stack>
                    ))}
                </Stack>
                <Box ref={taskActions} className="task-anchor" />
                {searchState === "loading" && (
                  <Button sx={{ alignSelf: "flex-start" }} onClick={stopSearch}>
                    停止搜索
                  </Button>
                )}
                {showPlan && (
                  <Stack spacing={1.5} className="focus-preview">
                    {requirements.loading && (
                      <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
                        <CircularProgress size={16} aria-label="整理需求" />
                        <Button size="small" onClick={requirements.cancel}>
                          停止分析
                        </Button>
                      </Stack>
                    )}
                    {requirements.proposal &&
                      (plan &&
                      messages.at(-1)?.role === "assistant" &&
                      messages.at(-1)?.content === requirements.proposal.reply ? (
                        <Box component="details" className="approach">
                          <summary>研究思路</summary>
                          <Typography variant="subtitle1" component="h1">
                            {requirements.proposal.goal}
                          </Typography>
                          <Typography variant="body2" sx={{ color: "text.secondary" }}>
                            {plan.approach}
                          </Typography>
                        </Box>
                      ) : (
                        <Box>
                          <Typography variant="subtitle1" component="h1">
                            {requirements.proposal.goal}
                          </Typography>
                          {plan && (
                            <Typography variant="body2" sx={{ mt: 0.5, color: "text.secondary" }}>
                              {plan.approach}
                            </Typography>
                          )}
                        </Box>
                      ))}
                    {requirements.error && <Alert severity="info">{requirements.error}</Alert>}
                  </Stack>
                )}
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
                          {activeCriteria.length ? "查看筛选条件" : "确认需求"}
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
                    results={searchResults}
                    meta={searchMeta}
                    checked={selectedSearchIds}
                    batch={batchResults}
                    busy={batchLoading}
                    error={batchError}
                    onMore={continueSearch}
                    searching={searchState === "loading"}
                    onToggle={toggleSearchResult}
                    onCapture={analyzeSelectedSources}
                    onCancel={() => {
                      activeBatch.current?.abort();
                      setBatchLoading(false);
                      setBatchError("已取消，已保存的网页仍在资料库。");
                    }}
                    onSelect={setSelectedSource}
                    onRead={() =>
                      readSources([
                        ...new Set(
                          batchResults.flatMap((r) => (r.source ? [r.source.sourceVersionId] : [])),
                        ),
                      ])
                    }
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
          </Box>

          {showPanel && (
            <Box component="aside" aria-label="工作区" className="right-column">
              {workspace}
            </Box>
          )}
        </Box>
      </Box>

      {isMobile && (
        <Drawer
          anchor="right"
          open={showDrawer}
          onClose={closePanel}
          slotProps={{
            paper: {
              "aria-label": "工作区",
              sx: {
                width: { xs: "100%", sm: "min(392px,100%)" },
                maxWidth: "100%",
                overflowX: "hidden",
              },
            },
          }}
        >
          {workspace}
        </Drawer>
      )}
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
        <StudyDialog
          initial={study}
          savedCampus={brief.library?.filter((b) => b.reading?.campus) ?? []}
          onSaved={(b) => {
            if (brief.show(b)) setStudy(null);
          }}
          sources={comparison.sources}
          refreshing={comparison.refreshing}
          failed={!!comparison.error && !comparison.sources.length}
          onRefresh={() => void comparison.refresh()}
          onClose={() => setStudy(null)}
          onSearch={(query) => {
            setStudy(null);
            requestSearchConfirmation(query, false);
          }}
          onPreview={(source) =>
            setSelectedSource({
              kind: "local",
              preview: true,
              source: { ...source, kind: "public-discovery", characters: 0 },
            })
          }
          onReady={(result) => {
            if (!brief.show(result, true)) return;
            setStudy(null);
            comparison.setSelected(briefSources(result).map((s) => s.member.source.versionId));
            if (isMobile) setSourcesVisible(false);
            if (composer.trim() === result.goal) setComposer("");
          }}
        />
      )}
      <OpportunityDialog
        onBrief={brief.canOpportunity ? () => brief.create("opportunity") : undefined}
        briefError={brief.error}
        sources={comparison.sources}
        requirements={requirements.confirmed}
        workspace={comparison.opportunities}
        selected={comparison.selected}
        onOpenSnapshot={(source, evidence) =>
          setSelectedSource({
            kind: "local",
            source: {
              versionId: source.versionId,
              title: source.title,
              url: source.url,
              kind: "public-discovery",
              acquiredAt: source.acquiredAt,
              characters: 0,
            },
            focusEvidence: evidence,
          })
        }
      />
      <ComparisonDialog
        onBrief={brief.canSource ? () => brief.create("source") : undefined}
        briefError={brief.error}
        workspace={comparison}
        requirements={requirements.confirmed}
        onOpenSnapshot={(source, evidence) =>
          setSelectedSource({
            kind: "local",
            source: {
              versionId: source.versionId,
              title: source.title,
              url: source.url,
              kind: "public-discovery",
              acquiredAt: source.acquiredAt,
              characters: 0,
            },
            focusEvidence: evidence,
          })
        }
      />
      <Dialog
        open={searchConfirmOpen}
        onClose={() => setSearchConfirmOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>确认发送检索请求</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Typography variant="body2">
              将发送至 Exa{metered ? " · 消耗 1 次联网额度" : ""}
            </Typography>
            {pendingLimit > WEB_FIRST_LIMIT && (
              <Typography variant="body2">
                重新检索最多 {pendingLimit} 个网页，重复网址会合并。
                {!inTrial && "本次请求可能产生额外费用。"}
              </Typography>
            )}
            {editingSearch ? (
              <TextField
                autoFocus
                multiline
                label="本次检索描述"
                value={pendingSearchQuery}
                onChange={(e) => setPendingSearchQuery(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 4000 } }}
                helperText="不修改原始需求。"
              />
            ) : (
              <Box>
                <Typography
                  sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontWeight: 500 }}
                >
                  {pendingSearchQuery}
                </Typography>
                <Button size="small" onClick={() => setEditingSearch(true)}>
                  编辑检索描述
                </Button>
              </Box>
            )}
            {pendingSearchQuery.trim().length > 4000 && (
              <Alert severity="info">请编辑检索描述，将其精简到 4000 字以内。</Alert>
            )}
            {activeCriteria.length > 12 && (
              <Alert severity="info">请先把参与检索的条件精简到 12 项以内。</Alert>
            )}
            {requirements.confirmed.some((r) => r.importance !== "unresolved") && (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={includeCriteria}
                    onChange={(e) => setIncludeCriteria(e.target.checked)}
                  />
                }
                label="附上当前任务已确认的条件"
              />
            )}
            {activeCriteria.map((item) => (
              <Typography key={item.id} variant="body2">
                {item.importance === "hard" ? "硬性条件" : "偏好"}：{item.description}
              </Typography>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSearchConfirmOpen(false)}>返回编辑</Button>
          <Button
            variant="contained"
            disabled={
              pendingSearchQuery.trim().length < 2 ||
              pendingSearchQuery.trim().length > 4000 ||
              activeCriteria.length > 12
            }
            onClick={() => {
              const query = pendingSearchQuery;
              setSearchConfirmOpen(false);
              setPendingSearchQuery("");
              void searchPublicSources(query);
            }}
          >
            确认并搜索
          </Button>
        </DialogActions>
      </Dialog>
      {brief.open && brief.active && (
        <BriefReader
          key={brief.active.id}
          w={brief}
          brief={brief.active}
          onMethod={() => setMethods({ brief: brief.active! })}
          onSearch={(query) => {
            comparison.setOpen(false);
            comparison.opportunities.setOpen(false);
            requestSearchConfirmation(query, false);
          }}
          onAdjust={() => {
            comparison.setOpen(false);
            comparison.opportunities.setOpen(false);
            if (brief.active?.reading?.files) setFileQuery(brief.active.goal);
            else if (brief.active?.reading?.campus) setCampus(brief.active);
            else if (brief.active?.reading)
              readSources(
                briefSources(brief.active).map((s) => s.member.source.versionId),
                brief.active.goal,
                brief.active.reading.format,
              );
            else reveal("requirements");
          }}
          onOpen={(source, evidence) => {
            const files = brief.active?.reading?.files;
            let fileText: string | undefined;
            if (files)
              try {
                fileText = localFiles(project.id).find(
                  (f) => f.versionId === source.versionId,
                )?.text;
              } catch {}
            setSelectedSource({
              kind: "local",
              preview: true,
              ...(fileText ? { fileText } : {}),
              source: {
                ...source,
                kind: files
                  ? "project-file"
                  : brief.active?.reading?.campus
                    ? "campus-local"
                    : "public-discovery",
                characters: 0,
              },
              ...(evidence ? { focusEvidence: evidence } : {}),
            });
          }}
        />
      )}
      <SourceAnalysisDialog
        selected={selectedSource}
        confirmedRequirements={requirements.confirmed}
        onClose={() => setSelectedSource(null)}
      />
      <Dialog
        open={Boolean(sourceDialog)}
        onClose={() => setSourceDialog("")}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle
          sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
        >
          {sourceDialog}
          <IconButton size="small" onClick={() => setSourceDialog("")} aria-label="关闭">
            <CloseRounded fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {sourceDialog === "最近对话" ? (
            <Stack spacing={1.5}>
              <TaskRows projects={projects} onOpen={openTask} full />
              {!projects.tasks.length && messages.length > 0 && (
                <Button
                  variant="outlined"
                  onClick={() => setSourceDialog("")}
                  sx={{ textAlign: "left", justifyContent: "flex-start" }}
                >
                  返回当前对话 · {messages[0]?.content.slice(0, 70)}
                </Button>
              )}
              {recent ? (
                <>
                  <Typography variant="subtitle2">
                    本机保存于 {new Date(recent.savedAt).toLocaleString("zh-CN")}
                  </Typography>
                  <Typography>{savedTitle(recent)}</Typography>
                  {(hasWork(requirements, comparison) || searchResults.length > 0) && (
                    <Alert severity="warning">继续后将替换当前任务和未保存的修改。</Alert>
                  )}
                  <Button variant="contained" onClick={() => restoreCheckpointRecord(recent)}>
                    继续上次保存的任务
                  </Button>
                </>
              ) : (
                !projects.tasks.length && <Typography>这个项目还没有保存的对话。</Typography>
              )}
              <Button
                onClick={() => {
                  setSourceDialog("");
                  reveal("artifacts");
                }}
              >
                查看已保存的成果
              </Button>
            </Stack>
          ) : sourceDialog === "工作区设置" ? (
            <Stack spacing={1.5}>
              <Typography variant="body2">
                搜索前可编辑检索词，选择是否附上已确认的条件。
              </Typography>
              <Typography variant="body2">勾选后，Exa 会收到已确认的硬性条件和偏好。</Typography>
              <Typography variant="body2">
                保存的网页可在资料库查看。笔记和成果仅存此浏览器。
              </Typography>
              <Typography variant="body2">未确认的条件和笔记不会随检索词发送。</Typography>
            </Stack>
          ) : (
            <Stack spacing={1.5}>
              <>
                <Typography>
                  Campus Lumen 是独立开发的大学生信息工作台，并非学校官方服务。
                </Typography>
                <Typography variant="body2">
                  「问资料」可生成答复、要点或清单。点引文编号核对原文。
                </Typography>
                <Typography variant="body2">
                  「搜索网页」会先请你确认检索词。勾选网页获取全文，再研读或比较。
                </Typography>
                <Typography variant="body2">按回车发送问题，在工作区确认比较条件。</Typography>
                <Typography variant="body2">
                  需要登录时，请在原站完成。不会在此处请求或保存你的账号凭据。
                </Typography>
              </>
            </Stack>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
