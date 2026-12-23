import { Hono } from "hono";
import { verifiesCapture } from "../../domain/acquisition";
import {
  analyzeSelectedSources,
  SourceAnalysisBatchRequestSchema,
} from "../services/source-analysis-batch";
import {
  analyzeSelectedSource,
  analyzeStoredCapture,
  SourceAnalyzeRequestSchema,
  SourceAnalysisOptionsSchema,
  SourceClaimExtractionError,
  SourceSnapshotPersistenceError,
  SourceTextUnavailableError,
} from "../services/source-analysis";
import type { AppDependencies } from "../dependencies";

export function sourceRoutes(dependencies: AppDependencies) {
  const app = new Hono();

  async function readLocalSnapshot(id: string) {
    const capture =
      (await dependencies.localSources?.get(id)) ?? (await dependencies.sourceStore?.get(id));
    return capture && verifiesCapture(capture) && capture.version.id === id ? capture : undefined;
  }

  // Local snapshots are an operator-selected public corpus, never live discovery.
  app.get("/sources/local", async (context) => {
    try {
      const captures = [
        ...((await dependencies.localSources?.list()) ?? []),
        ...((await dependencies.sourceStore?.list?.()) ?? []),
      ];
      const unique = [
        ...new Map(captures.filter(verifiesCapture).map((c) => [c.version.id, c])).values(),
      ];
      return context.json({
        sources: unique.map((c) => ({
          versionId: c.version.id,
          title: c.source.title,
          url: c.source.url,
          kind: c.source.kind,
          acquiredAt: c.version.acquiredAt,
          characters: c.version.content.length,
        })),
      });
    } catch {
      return context.json({ error: "Local sources could not be read" }, 500);
    }
  });

  app.get("/sources/local/:id", async (context) => {
    const id = context.req.param("id");
    if (!/^[a-f0-9]{64}$/u.test(id))
      return context.json({ error: "Invalid source version id" }, 400);
    try {
      const capture = await readLocalSnapshot(id);
      if (!capture) return context.json({ error: "Source not found" }, 404);
      return context.json({ versionId: id, content: capture.version.content });
    } catch {
      return context.json({ error: "Local source could not be read" }, 500);
    }
  });

  app.post("/sources/local/:id/analyze", async (context) => {
    const id = context.req.param("id");
    if (!/^[a-f0-9]{64}$/u.test(id))
      return context.json({ error: "Invalid source version id" }, 400);
    if ((!dependencies.localSources && !dependencies.sourceStore) || !dependencies.sourceAnalyzer)
      return context.json({ error: "Local sources or model not configured" }, 503);
    try {
      const capture = await readLocalSnapshot(id);
      if (!capture) return context.json({ error: "Source not found" }, 404);
      const options = SourceAnalysisOptionsSchema.safeParse(
        await context.req.json().catch(() => ({})),
      );
      if (!options.success) return context.json({ error: "Invalid source analysis options" }, 400);
      const result = await analyzeStoredCapture(
        capture,
        dependencies.sourceAnalyzer,
        context.req.raw.signal,
        false,
        null,
        options.data.confirmedRequirements,
      );
      return context.json(result);
    } catch {
      return context.json({ error: "Local source analysis failed; snapshot retained" }, 502);
    }
  });

  app.post("/sources/analyze-batch", async (context) => {
    const body: unknown = await context.req.json().catch(() => null);
    const parsed = SourceAnalysisBatchRequestSchema.safeParse(body);
    if (!parsed.success)
      return context.json({ error: "Invalid batch source analysis request" }, 400);
    if (!dependencies.contentProvider || !dependencies.sourceStore || !dependencies.sourceAnalyzer)
      return context.json(
        { error: "Source content provider, snapshot store and model must be configured" },
        503,
      );
    try {
      const result = await analyzeSelectedSources({
        request: parsed.data,
        contentProvider: dependencies.contentProvider,
        sourceStore: dependencies.sourceStore,
        sourceAnalyzer: dependencies.sourceAnalyzer,
        signal: context.req.raw.signal,
      });
      return context.json(result);
    } catch {
      return context.json({ error: "Batch source analysis failed" }, 502);
    }
  });

  app.post("/sources/analyze", async (context) => {
    let body: unknown;
    try {
      body = await context.req.json();
    } catch {
      return context.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = SourceAnalyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid source analysis request",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        400,
      );
    }

    if (!dependencies.contentProvider) {
      return context.json({ error: "Source content provider is not configured" }, 503);
    }
    if (!dependencies.sourceStore) {
      return context.json({ error: "Source snapshot store is not configured" }, 503);
    }
    if (!dependencies.sourceAnalyzer) {
      return context.json({ error: "Model provider is not configured" }, 503);
    }

    try {
      const result = await analyzeSelectedSource({
        request: parsed.data,
        contentProvider: dependencies.contentProvider,
        sourceStore: dependencies.sourceStore,
        sourceAnalyzer: dependencies.sourceAnalyzer,
        signal: context.req.raw.signal,
      });
      return context.json(result);
    } catch (error) {
      if (error instanceof SourceTextUnavailableError) {
        return context.json({ error: "Selected source text is unavailable" }, 422);
      }
      if (error instanceof SourceSnapshotPersistenceError) {
        return context.json({ error: "Source snapshot could not be stored" }, 500);
      }
      if (error instanceof SourceClaimExtractionError) {
        return context.json(
          { error: "Source snapshot was stored, but model extraction failed" },
          502,
        );
      }
      return context.json({ error: "Source analysis failed" }, 502);
    }
  });

  return app;
}
