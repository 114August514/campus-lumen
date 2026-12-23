import { apiFetch } from "../../session";
import type {
  SearchDiscoveryResponse,
  DiscoverySearchResult,
} from "../../server/services/search-discovery";
import type { SourceAnalysisBatchResponse } from "../../server/services/source-analysis-batch";
import type { Requirement } from "../../domain/evidence";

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

export async function fetchDiscovery(
  query: string,
  activeCriteria: Requirement[],
  pendingLimit: number,
  signal: AbortSignal,
) {
  const response = await apiFetch("/api/search/discover", {
    method: "POST",
    signal,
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

  return payload;
}
export async function fetchBatch(
  selected: DiscoverySearchResult[],
  confirmedRequirements: Requirement[],
  signal: AbortSignal,
) {
  const response = await apiFetch("/api/sources/analyze-batch", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      sources: selected.map((source) => ({
        url: source.url,
        title: (source.title || source.url).slice(0, 200),
        kind: "public-discovery",
      })),
      confirmedRequirements,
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

  return payload;
}
