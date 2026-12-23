import { GuideRequest } from "../../domain/workflows";
import { stream } from "hono/streaming";
import { AuthorizedInvestigation } from "../../domain/investigation";
import { Hono } from "hono";
import { IntentRequest, IntentProposal } from "../../domain/requirements";
import {
  analyzeSelectedSources,
  SourceAnalysisBatchRequestSchema,
} from "../services/source-analysis-batch";
import type { AppDependencies } from "../dependencies";

export function researchRoutes(dependencies: AppDependencies) {
  const app = new Hono();
  app.post("/guide", async (c) => {
    if (!dependencies.guide) return c.json({ error: "No model" }, 503);
    const input = GuideRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid question" }, 400);
    try {
      return c.json(await dependencies.guide(input.data, c.req.raw.signal));
    } catch {
      return c.json({ error: "Guide unavailable" }, 502);
    }
  });

  app.post("/requirements/propose", async (context) => {
    const body: unknown = await context.req.json().catch(() => null);
    const parsed = IntentRequest.safeParse(body);
    if (!parsed.success) return context.json({ error: "Invalid intent request" }, 400);
    if (!dependencies.intentAnalyzer)
      return context.json({ error: "Model provider is not configured" }, 503);
    try {
      const proposal = IntentProposal.parse(
        await dependencies.intentAnalyzer(
          parsed.data.text,
          context.req.raw.signal,
          parsed.data.direct,
        ),
      );
      // An injected analyzer must not promote any suggestion to a confirmed constraint.
      if (
        proposal.suggestions.some(
          (s) => s.requirement.importance !== "unresolved" || s.requirement.origin !== "inferred",
        )
      )
        throw new Error("Unconfirmed requirement invariant");
      return context.json(parsed.data.direct ? { ...proposal, questions: [] } : proposal);
    } catch {
      return context.json({ error: "Intent proposal failed" }, 502);
    }
  });

  app.post("/research/run", async (c) => {
    const run = dependencies.investigate;
    const request = AuthorizedInvestigation.safeParse(await c.req.json().catch(() => null));
    if (!request.success) return c.json({ error: "Review scope and budget first" }, 400);
    if (!run) return c.json({ error: "Missing model or search service" }, 503);
    c.header("Content-Type", "application/x-ndjson; charset=utf-8");
    c.header("Cache-Control", "no-store");
    return stream(c, async (output) => {
      const stop = new AbortController();
      output.onAbort(() => stop.abort());
      const signal = AbortSignal.any([c.req.raw.signal, stop.signal]);
      try {
        await run(
          request.data,
          async (message) => {
            signal.throwIfAborted();
            await output.writeln(JSON.stringify(message));
          },
          signal,
        );
      } catch {
        if (!signal.aborted)
          await output.writeln(
            JSON.stringify({
              kind: "error",
              message: "本次研究没有完成。已读取的资料会保留，可调整后继续。",
            }),
          );
      }
    });
  });

  app.post("/research/collect", async (c) => {
    const input = SourceAnalysisBatchRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success || input.data.sources.length > 2 || input.data.confirmedRequirements.length)
      return c.json({ error: "Invalid web selection" }, 400);
    if (!dependencies.contentProvider || !dependencies.sourceStore)
      return c.json({ error: "Web provider unavailable" }, 503);
    const batch = await analyzeSelectedSources({
      request: input.data,
      contentProvider: dependencies.contentProvider,
      sourceStore: dependencies.sourceStore,
      signal: c.req.raw.signal,
    });
    return c.json({
      sources: batch.results.flatMap((r) =>
        r.source
          ? [
              {
                title: r.source.title,
                url: r.source.url,
                acquiredAt: r.source.acquiredAt,
                versionId: r.source.sourceVersionId,
              },
            ]
          : [],
      ),
      costUsd: batch.costUsd,
    });
  });

  return app;
}
