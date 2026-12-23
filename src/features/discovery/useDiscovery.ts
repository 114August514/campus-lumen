import { WEB_CAPTURE_LIMIT } from "../../domain/source-batch";
import { type Turn as Message } from "../../domain/projects";
import { type SearchMeta } from "./DiscoveryResults";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DiscoveryCheckpoint } from "../../domain/workspace-checkpoint";
import type { DiscoverySearchResult } from "../../server/services/search-discovery";
import type { SourceAnalysisBatchResponse } from "../../server/services/source-analysis-batch";
import { WEB_FIRST_LIMIT, WEB_EXPANSIONS } from "../../search/types";
import { canonicalSearchResultKey, mergeDiscoveryResults } from "../../search/merge-results";
import type { Dispatch, SetStateAction } from "react";
import type { Requirement, Evidence } from "../../domain/evidence";
import { fetchDiscovery, fetchBatch } from "./discoveryRequests";

type SearchState = "idle" | "loading" | "success" | "error";

type Options = {
  composer: string;
  confirmed: Requirement[];
  setMessages: Dispatch<SetStateAction<Message[]>>;
  onSearch: (query: string) => void;
  onCapture: (ids: string[]) => Promise<unknown>;
};

/** One selection survives incremental searches. Only an explicit capture adds snapshots. */
export function useDiscovery({ composer, confirmed, setMessages, onSearch, onCapture }: Options) {
  const [searchState, setSearchState] = useState<SearchState>("idle");
  const [searchResults, setSearchResults] = useState<DiscoverySearchResult[]>([]);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | null>(null);
  const [selectedSearchIds, setSelectedSearchIds] = useState<string[]>([]);
  const [batchResults, setBatchResults] = useState<SourceAnalysisBatchResponse["results"]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState("");
  const activeBatch = useRef<AbortController | null>(null);
  const [includeCriteria, setIncludeCriteria] = useState(true);
  const activeCriteria = includeCriteria
    ? confirmed.filter((r) => r.importance !== "unresolved")
    : [];
  const [searchConfirmOpen, setSearchConfirmOpen] = useState(false);
  const [pendingSearchQuery, setPendingSearchQuery] = useState("");
  const [pendingLimit, setPendingLimit] = useState(WEB_FIRST_LIMIT);
  const [editingSearch, setEditingSearch] = useState(false);
  const activeSearch = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      activeSearch.current?.abort();
      activeBatch.current?.abort();
    },
    [],
  );
  const extraEvidence = useMemo(() => {
    const map = new Map<string, Evidence[]>();
    for (const item of batchResults) {
      const id = item.source?.sourceVersionId;
      if (!id || !item.extraction?.proposals.length) continue;
      const ev = item.extraction.proposals.flatMap((p) => p.evidence);
      if (ev.length) map.set(id, [...(map.get(id) ?? []), ...ev]);
    }
    return map;
  }, [batchResults]);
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

  function cancelPending() {
    activeSearch.current?.abort();
    activeBatch.current?.abort();
    setBatchLoading(false);
  }
  function restore(saved: DiscoveryCheckpoint | undefined, mode: "history" | "checkpoint") {
    cancelPending();
    setSearchConfirmOpen(false);
    setPendingSearchQuery("");
    setSearchState(mode === "history" || saved?.results.length ? "success" : "idle");
    setSearchResults(saved?.results ?? []);
    setSearchMeta(saved?.meta ?? null);
    setSelectedSearchIds(saved?.selected ?? []);
    setBatchResults(saved?.acquired ?? []);
    setBatchError("");
  }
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
  const searchPublicSources = async (taskQuery?: string) => {
    const query = (taskQuery ?? composer).trim();
    if (query.length < 2 || query.length > 4000 || searchState === "loading") return;
    cancelPending();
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
    onSearch(query);
    setSearchState("loading");
    try {
      const result = await fetchDiscovery(query, activeCriteria, pendingLimit, controller.signal);
      if (controller.signal.aborted) return;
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
        : current.length < WEB_CAPTURE_LIMIT
          ? [...current, id]
          : current,
    );
  };

  const analyzeSelectedSources = async () => {
    const selected = searchResults.filter((result) => selectedSearchIds.includes(result.url));
    if (!selected.length || selected.length > WEB_CAPTURE_LIMIT || batchLoading) return;
    activeBatch.current?.abort();
    const controller = new AbortController();
    activeBatch.current = controller;
    setBatchLoading(true);
    setBatchError("");
    try {
      const payload = await fetchBatch(
        selected,
        confirmed.filter((r) => r.importance !== "unresolved"),
        controller.signal,
      );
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
      if (acquired.length) await onCapture(acquired);
    } catch (error) {
      if (!controller.signal.aborted)
        setBatchError(error instanceof Error ? error.message : "批量获取未完成。");
    } finally {
      if (!controller.signal.aborted) setBatchLoading(false);
    }
  };

  function cancelBatch() {
    activeBatch.current?.abort();
    setBatchLoading(false);
    setBatchError("已取消，已保存的网页仍在资料库。");
  }
  // A follow-up can reuse the query text, but only explicit approval can send it.
  function approve() {
    const query = pendingSearchQuery;
    setSearchConfirmOpen(false);
    setPendingSearchQuery("");
    void searchPublicSources(query);
  }
  return {
    state: searchState,
    checkpoint: discovery,
    extraEvidence,
    restore,
    cancelPending,
    stopSearch,
    requestSearchConfirmation,
    capturedIds: [
      ...new Set(batchResults.flatMap((r) => (r.source ? [r.source.sourceVersionId] : []))),
    ],
    results: {
      results: searchResults,
      meta: searchMeta,
      checked: selectedSearchIds,
      batch: batchResults,
      busy: batchLoading,
      error: batchError,
      searching: searchState === "loading",
      onMore: continueSearch,
      onToggle: toggleSearchResult,
      onCapture: analyzeSelectedSources,
      onCancel: cancelBatch,
    },
    confirmation: {
      open: searchConfirmOpen,
      close: () => setSearchConfirmOpen(false),
      approve,
      pendingLimit,
      editingSearch,
      edit: () => setEditingSearch(true),
      pendingSearchQuery,
      setPendingSearchQuery,
      includeCriteria,
      setIncludeCriteria,
      hasCriteria: confirmed.some((r) => r.importance !== "unresolved"),
      activeCriteria,
    },
  };
}
export type Discovery = ReturnType<typeof useDiscovery>;
