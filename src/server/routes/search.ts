import { Hono } from "hono";
import { SearchRequestSchema } from "../../search/types";
import { discoverPublicSources, SearchDiscoveryRequestSchema } from "../services/search-discovery";
import type { AppDependencies } from "../dependencies";

export function searchRoutes(dependencies: AppDependencies) {
  const app = new Hono();
  app.post("/search/discover", async (context) => {
    const body: unknown = await context.req.json().catch(() => null);
    const parsed = SearchDiscoveryRequestSchema.safeParse(body);
    if (!parsed.success) return context.json({ error: "Invalid discovery search request" }, 400);
    if (!dependencies.searchProvider)
      return context.json({ error: "Search provider is not configured" }, 503);
    try {
      const result = await discoverPublicSources({
        request: parsed.data,
        provider: dependencies.searchProvider,
        ...(dependencies.searchPlanner ? { planner: dependencies.searchPlanner } : {}),
        signal: context.req.raw.signal,
      });
      return context.json(result);
    } catch {
      return context.json({ error: "Public-source discovery failed" }, 502);
    }
  });

  app.post("/search", async (context) => {
    let body: unknown;
    try {
      body = await context.req.json();
    } catch {
      return context.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = SearchRequestSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid search request",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        400,
      );
    }

    const provider = dependencies.searchProvider;
    if (!provider) {
      return context.json({ error: "Search provider is not configured" }, 503);
    }

    try {
      const result = await provider.search({
        ...parsed.data,
        signal: context.req.raw.signal,
      });
      return context.json(result);
    } catch {
      return context.json({ error: "Search provider request failed" }, 502);
    }
  });

  return app;
}
