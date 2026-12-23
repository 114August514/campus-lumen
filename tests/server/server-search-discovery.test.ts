import { ExaSearchProvider } from "../../src/search/exa-provider";
import { describe, expect, test } from "bun:test";
import { createApp } from "../../src/server/app";
import type { SearchProvider, SearchProviderResponse } from "../../src/search/types";
import type { SearchPlan } from "../../src/search/planning";

const original = "本科生暑期科研机会";
const query1 = "USTC undergraduate summer research official laboratory";
const query2 = "中国科学技术大学 暑期科研 招募通知";
const urls = [
  "https://example.org/a",
  "https://example.org/shared#section",
  "https://example.org/b",
] as const;
function hit(id: string, url: string, rank: number): SearchProviderResponse["results"][number] {
  return {
    rank,
    providerResultId: id,
    url,
    title: id,
    publishedAt: null,
    author: null,
    providerScore: 0.5,
    highlights: ["snippet only"],
  };
}
function searchResponse(
  id: string,
  results: SearchProviderResponse["results"],
): SearchProviderResponse {
  return {
    provider: "fixture",
    requestId: id,
    searchTimeMs: 10,
    resolvedSearchType: "neural",
    costUsd: 0.01,
    warnings: [],
    notices: [],
    results,
  };
}
function req(query = original, extra: Record<string, unknown> = {}) {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, ...extra }),
  };
}
describe("Hono multi-query public-source discovery", () => {
  test("runs at most two complementary queries concurrently and merges duplicate URLs without synthetic scores", async () => {
    let active = 0,
      peak = 0;
    const calls: string[] = [];
    const limits: number[] = [];
    const provider: SearchProvider = {
      name: "fixture",
      search: async (request) => {
        calls.push(request.query);
        limits.push(request.limit ?? 0);
        active++;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active--;
        if (request.query === original)
          return searchResponse("r0", [hit("a", urls[0]!, 1), hit("shared-0", urls[1]!, 2)]);
        if (request.query === query1)
          return searchResponse("r1", [
            hit("shared-1", "https://example.org/shared", 1),
            hit("b", urls[2]!, 2),
          ]);
        throw new Error("simulated provider failure");
      },
    };
    const plan: SearchPlan = {
      strategy: "model-expanded",
      queries: [
        { query: original, purpose: "original" },
        { query: query1, purpose: "official labs" },
        { query: query2, purpose: "Chinese notices" },
      ],
      warnings: [],
    };
    const app = createApp({ searchProvider: provider, searchPlanner: async () => plan });
    const result = await app.request("/api/search/discover", req(original, { limit: 7 }));
    expect(result.status).toBe(200);
    const body = (await result.json()) as {
      strategy: string;
      queries: Array<{ query: string; purpose: string }>;
      requestIds: string[];
      costUsd: number;
      warnings: string[];
      results: Array<{
        rank: number;
        url: string;
        matchedQueries: string[];
        providerRanks: number[];
      }>;
    };
    expect(calls).toEqual([original, query1, query2]);
    expect(limits).toEqual([7, 4, 4]);
    expect(peak).toBeLessThanOrEqual(2);
    expect(body.strategy).toBe("model-expanded");
    expect(body.queries.map((q) => q.query)).toEqual([original, query1, query2]);
    expect(body.requestIds).toEqual(["r0", "r1"]);
    expect(body.costUsd).toBe(0.02);
    expect(body.warnings.some((w) => w.includes(query2))).toBe(true);
    expect(body.results.map((r) => r.url)).toEqual([urls[0], urls[1], urls[2]]);
    expect(body.results[1]?.matchedQueries).toEqual([original, query1]);
    expect(body.results[1]?.providerRanks).toEqual([2, 1]);
    expect(body.results.map((r) => r.rank)).toEqual([1, 2, 3]);
    expect("confidence" in body.results[1]!).toBe(false);
  });

  test("preserves the complete original budget even if the planner orders it last", async () => {
    const calls: Array<{ query: string; limit: number | undefined }> = [];
    const provider: SearchProvider = {
      name: "fixture",
      search: async (request) => {
        calls.push({ query: request.query, limit: request.limit });
        const prefix = request.query === original ? "original" : "extra";
        return searchResponse(
          prefix,
          Array.from({ length: request.limit ?? 0 }, (_, i) =>
            hit(prefix + i, "https://example.org/" + prefix + i, i + 1),
          ),
        );
      },
    };
    const app = createApp({
      searchProvider: provider,
      searchPlanner: async () => ({
        strategy: "model-expanded",
        queries: [
          { query: query1, purpose: "supplement" },
          { query: original, purpose: "original" },
        ],
        warnings: [],
      }),
    });
    const result = await app.request("/api/search/discover", req(original, { limit: 5 }));
    expect(result.status).toBe(200);
    const body = (await result.json()) as { results: Array<{ url: string }> };
    expect(calls).toEqual([
      { query: original, limit: 5 },
      { query: query1, limit: 5 },
    ]);
    expect(body.results.map((r) => r.url)).toEqual(
      ["original", "extra"].flatMap((prefix) =>
        Array.from({ length: 5 }, (_, i) => "https://example.org/" + prefix + i),
      ),
    );
  });

  test("does not send unresolved conditions to the query planner", async () => {
    let plannedRequirements: string[] = [];
    let objective = "";
    const provider: SearchProvider = {
      name: "fixture",
      search: async (request) => {
        objective = request.objective ?? "";
        return searchResponse("r", []);
      },
    };
    const app = createApp({
      searchProvider: provider,
      searchPlanner: async (input) => {
        plannedRequirements = input.confirmedRequirements.map((r) => r.description);
        return {
          strategy: "direct",
          queries: [{ query: original, purpose: "original" }],
          warnings: [],
        };
      },
    });
    const response = await app.request(
      "/api/search/discover",
      req(original, {
        confirmedRequirements: [
          { id: "hard", description: "只考虑校内", importance: "hard", origin: "user" },
          { id: "soft", description: "最好有导师", importance: "soft", origin: "user" },
          {
            id: "unknown",
            description: "是否提供住宿尚不确定",
            importance: "unresolved",
            origin: "user",
          },
        ],
      }),
    );
    expect(response.status).toBe(200);
    expect(plannedRequirements).toEqual(["只考虑校内", "最好有导师"]);
    expect(objective).toContain("只考虑校内");
    expect(objective).toContain("最好有导师");
    expect(objective).not.toContain("是否提供住宿尚不确定");
  });

  test("falls back to the original query when the planner fails", async () => {
    const calls: string[] = [];
    const provider: SearchProvider = {
      name: "fixture",
      search: async (request) => {
        calls.push(request.query);
        return searchResponse("direct", []);
      },
    };
    const app = createApp({
      searchProvider: provider,
      searchPlanner: async () => {
        throw new Error("private model error");
      },
    });
    const result = await app.request("/api/search/discover", req());
    expect(result.status).toBe(200);
    const body = (await result.json()) as {
      strategy: string;
      queries: Array<{ query: string; purpose: string }>;
      warnings: string[];
      results: unknown[];
    };
    expect(calls).toEqual([original]);
    expect(body.strategy).toBe("direct-fallback");
    expect(body.queries).toEqual([{ query: original, purpose: expect.stringMatching(/\S/) }]);
    expect(body.warnings.some((warning) => warning.trim().length > 0)).toBe(true);
    expect(JSON.stringify(body)).not.toContain("private model error");
    expect(body.results).toEqual([]);
  });

  test("uses direct provider search and sends confirmed criteria as objective without enabling model planning", async () => {
    let objective = "";
    const provider: SearchProvider = {
      name: "fixture",
      search: async (request) => {
        objective = request.objective ?? "";
        return searchResponse("direct", []);
      },
    };
    const app = createApp({ searchProvider: provider });
    const result = await app.request(
      "/api/search/discover",
      req(original, {
        confirmedRequirements: [
          { id: "hard", description: "2027年暑期", importance: "hard", origin: "user" },
          { id: "soft", description: "优先官方实验室", importance: "soft", origin: "user" },
          {
            id: "unknown",
            description: "费用是否报销未知",
            importance: "unresolved",
            origin: "user",
          },
        ],
      }),
    );
    expect(result.status).toBe(200);
    const body = (await result.json()) as {
      strategy: string;
      queries: Array<{ query: string; purpose: string }>;
    };
    expect(body.strategy).toBe("direct");
    expect(body.queries).toEqual([{ query: original, purpose: expect.stringMatching(/\S/) }]);
    expect(objective).toContain("2027年暑期");
    expect(objective).toContain("优先官方实验室");
    expect(objective).not.toContain("费用是否报销未知");
  });

  test("validates request and requirement provenance and returns explicit configuration errors", async () => {
    const app = createApp();
    expect((await app.request("/api/search/discover", req(" "))).status).toBe(400);
    expect(
      (
        await app.request(
          "/api/search/discover",
          req(original, {
            confirmedRequirements: [
              {
                id: "r",
                description: "only local",
                importance: "unresolved",
                origin: "inferred",
              },
            ],
          }),
        )
      ).status,
    ).toBe(400);
    expect((await app.request("/api/search/discover", req())).status).toBe(503);
  });

  test("returns a sanitized failure if every provider query fails", async () => {
    const app = createApp({
      searchProvider: {
        name: "fixture",
        search: async () => {
          throw new Error("secret key");
        },
      },
    });
    const result = await app.request("/api/search/discover", req());
    expect(result.status).toBe(502);
    expect(await result.text()).not.toContain("secret key");
  });
});

test("explicit web continuation makes one larger provider query, with no extra planning", async () => {
  const calls: number[] = [];
  let plans = 0;
  const searchProvider = new ExaSearchProvider("test-only", {
    search: async (q, opts) => {
      calls.push(opts.numResults);
      return { requestId: "r", results: [{ id: "a", url: urls[0], title: q }] };
    },
  });
  const app = createApp({
    searchProvider,
    searchPlanner: async () => {
      plans++;
      throw Error();
    },
  });
  for (const limit of [16, 32])
    expect((await app.request("/api/search/discover", req(original, { limit }))).status).toBe(200);
  expect((await app.request("/api/search/discover", req(original, { limit: 33 }))).status).toBe(
    400,
  );
  expect(calls).toEqual([16, 32]);
  expect(plans).toBe(0);
});
