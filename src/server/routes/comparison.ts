import { Hono } from "hono";
import { ComparisonRequest } from "../../domain/comparison";
import { candidateSource, compareSnapshot, MissingAnalyzer } from "../services/comparison";
import { verifiesCapture } from "../../domain/acquisition";
import type { AppDependencies } from "../dependencies";

export function comparisonRoutes(dependencies: AppDependencies) {
  const app = new Hono();
  app.get("/comparison/sources", async (context) => {
    try {
      const captures = [
        ...((await dependencies.localSources?.list()) ?? []),
        ...((await dependencies.comparisonSources?.list()) ?? []),
      ];
      const sources = [
        ...new Map(
          captures.filter(verifiesCapture).map((c) => [c.version.id, candidateSource(c)]),
        ).values(),
      ];
      return context.json({ sources });
    } catch {
      return context.json({ error: "Comparison sources unavailable" }, 500);
    }
  });

  app.post("/comparison/assess", async (context) => {
    const parsed = ComparisonRequest.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: "Invalid comparison request" }, 400);
    if (!dependencies.localSources && !dependencies.comparisonSources)
      return context.json({ error: "Comparison snapshot store is not configured" }, 503);
    try {
      const capture =
        (await dependencies.localSources?.get(parsed.data.versionId)) ??
        (await dependencies.comparisonSources?.get(parsed.data.versionId));
      if (!capture || !verifiesCapture(capture) || capture.version.id !== parsed.data.versionId)
        return context.json({ error: "Public source snapshot not found" }, 404);
      return context.json(
        await compareSnapshot(
          capture,
          parsed.data,
          dependencies.candidateAnalyzer,
          context.req.raw.signal,
          dependencies.previous?.source,
        ),
      );
    } catch (error) {
      if (error instanceof MissingAnalyzer)
        return context.json({ error: "Model provider is not configured" }, 503);
      return context.json({ error: "Candidate assessment failed" }, 502);
    }
  });

  return app;
}
