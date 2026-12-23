import { GuideRequest, type Guide } from "../domain/workflows";
import { channelRoutes, type ChannelAccess } from "./channels";
import { localFileRoutes } from "./project-files";
import { stream } from "hono/streaming";
import { AuthorizedInvestigation } from "../domain/investigation";
import type { Investigate } from "./services/investigation";
import { campusRoutes, type CampusProvider } from "./campus";
import { ReadingRequest, type Researcher } from "../domain/research";
import { researchSources } from "./services/research";
import { BriefQuestion, SynthesisRequest } from "../domain/brief";
import type { BriefResponder, BriefAuthor } from "../ai/brief";
import { ZodError } from "zod";
import {
  askBrief,
  synthesizeBrief,
  InvalidBriefEvidence,
  InvalidBriefReference,
} from "./services/brief";
import { scopeReceipts, type ScopeReceipts } from "./scope-receipts";
import type { OpportunityAssessor } from "../ai/opportunity-assessment";
import {
  OpportunityAssessmentRequest,
  type OpportunityAssessment,
} from "../domain/opportunity-assessment";
import {
  assessOpportunity,
  InvalidAssessmentScope,
  MissingAssessor,
} from "./services/opportunity-assessment";
import { OpportunityRequest, OpportunityResolution } from "../domain/opportunities";
import { InvalidOpportunityCursor, resolveOpportunities } from "./services/opportunities";
import type { OpportunityAnalyzer } from "../ai/opportunities";
import { Hono } from "hono";
import { ComparisonRequest, type CandidateComparison } from "../domain/comparison";
import { COMPARISON_TEXT_LIMIT } from "../ai/comparison";
import { candidateSource, compareSnapshot, MissingAnalyzer } from "./services/comparison";
import type { CandidateAnalyzer } from "../ai/comparison";
import { IntentRequest, IntentProposal } from "../domain/requirements";
import type { IntentProposal as IntentProposalValue } from "../domain/requirements";
import { verifiesCapture } from "../domain/acquisition";
import { SearchRequestSchema, type SearchProvider } from "../search/types";
import type { ContentProvider } from "../search/content-types";
import {
  discoverPublicSources,
  SearchDiscoveryRequestSchema,
  type SearchPlanner,
} from "./services/search-discovery";
import {
  analyzeSelectedSources,
  SourceAnalysisBatchRequestSchema,
} from "./services/source-analysis-batch";
import type { FileSourceStore, SourceStore } from "./source-store";
import {
  analyzeSelectedSource,
  analyzeStoredCapture,
  SourceAnalyzeRequestSchema,
  SourceAnalysisOptionsSchema,
  SourceClaimExtractionError,
  SourceSnapshotPersistenceError,
  SourceTextUnavailableError,
  type SourceAnalyzer,
} from "./services/source-analysis";

export type AppDependencies = {
  channels?: ChannelAccess;
  campus?: CampusProvider;
  fileProject?: string;
  investigate?: Investigate;
  searchProvider?: SearchProvider;
  searchPlanner?: SearchPlanner;
  contentProvider?: ContentProvider;
  sourceStore?: SourceStore;
  comparisonSources?: Pick<FileSourceStore, "list" | "get">;
  candidateAnalyzer?: CandidateAnalyzer;
  briefResponder?: BriefResponder;
  briefAuthor?: BriefAuthor;
  researcher?: Researcher;
  // Trusted, already grounded local replay inputs. These never come from requests.
  previous?: { source?: CandidateComparison; opportunity?: OpportunityAssessment };
  scopeReceipts?: ScopeReceipts;
  opportunityAssessor?: OpportunityAssessor;
  opportunityAnalyzer?: OpportunityAnalyzer;
  localSources?: Pick<FileSourceStore, "list" | "get">;
  sourceAnalyzer?: SourceAnalyzer;
  guide?: (input: GuideRequest, signal: AbortSignal) => Promise<Guide>;
  intentAnalyzer?: (
    text: string,
    signal?: AbortSignal,
    direct?: boolean,
  ) => Promise<IntentProposalValue>;
};

export function createApp(dependencies: AppDependencies = {}) {
  const app = new Hono();
  if (dependencies.channels)
    app.route(
      "/api/channels",
      channelRoutes(dependencies.channels, dependencies.sourceStore, dependencies.researcher),
    );
  app.route("/api/files", localFileRoutes(dependencies.fileProject, dependencies.researcher));
  app.route("/api/campus", campusRoutes(dependencies.campus, dependencies.researcher));
  const receipts = dependencies.scopeReceipts ?? scopeReceipts();

  app.get("/api/health", (context) =>
    context.json({
      status: "ok" as const,
      ...(dependencies.channels
        ? {
            sourceAccess: true,
            browserAccess: !!dependencies.channels.browser,
            linkAvailable: !!dependencies.channels.reader,
            renderAvailable: !!(dependencies.channels.render || dependencies.channels.reader),
            personalAccess: !!dependencies.channels.reach,
          }
        : {}),
      ...(dependencies.fileProject ? { fileImport: true } : {}),
      ...(dependencies.campus ? { campusAvailable: true } : {}),
      searchProvider: dependencies.searchProvider?.name ?? null,
      searchPlannerConfigured: Boolean(dependencies.searchPlanner),
      contentProvider: dependencies.contentProvider?.name ?? null,
      modelConfigured: Boolean(dependencies.sourceAnalyzer),
      sourceStoreConfigured: Boolean(dependencies.sourceStore),
    }),
  );

  app.get("/api/comparison/sources", async (context) => {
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

  app.post("/api/comparison/assess", async (context) => {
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

  const getSnapshot = async (id: string) =>
    (await dependencies.localSources?.get(id)) ??
    (await dependencies.comparisonSources?.get(id)) ??
    (await dependencies.sourceStore?.get(id));

  app.post("/api/brief/read", async (context) => {
    const parsed = ReadingRequest.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: "Invalid research request" }, 400);
    if (!dependencies.researcher)
      return context.json({ error: "Model provider is not configured" }, 503);
    try {
      return context.json(
        await researchSources(
          parsed.data,
          getSnapshot,
          dependencies.researcher,
          context.req.raw.signal,
        ),
      );
    } catch (error) {
      if (error instanceof InvalidBriefEvidence)
        return context.json({ error: "No readable public version" }, 422);
      const code =
        error instanceof InvalidBriefReference
          ? "uncited"
          : error instanceof ZodError
            ? "invalid-answer"
            : error instanceof Error && error.name === "TimeoutError"
              ? "timeout"
              : "unavailable";
      return context.json({ error: "Reading unavailable", code }, 502);
    }
  });

  app.post("/api/brief/synthesize", async (context) => {
    const parsed = SynthesisRequest.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: "Invalid brief scope" }, 400);
    if (!dependencies.briefAuthor)
      return context.json({ error: "Model provider is not configured" }, 503);
    try {
      return context.json(
        await synthesizeBrief(
          parsed.data,
          getSnapshot,
          receipts,
          dependencies.briefAuthor,
          context.req.raw.signal,
        ),
      );
    } catch (error) {
      if (error instanceof InvalidBriefEvidence)
        return context.json({ error: "Evidence unavailable" }, 422);
      const code =
        error instanceof InvalidBriefReference
          ? "uncited"
          : error instanceof ZodError
            ? "invalid-answer"
            : error instanceof Error && error.name === "TimeoutError"
              ? "timeout"
              : "upstream";
      return context.json({ error: "Brief unavailable", code }, 502);
    }
  });

  app.post("/api/brief/ask", async (context) => {
    const parsed = BriefQuestion.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: "Invalid question or sources" }, 400);
    if (!dependencies.briefResponder)
      return context.json({ error: "Model provider is not configured" }, 503);
    try {
      return context.json(
        await askBrief(
          parsed.data,
          getSnapshot,
          receipts,
          dependencies.briefResponder,
          context.req.raw.signal,
        ),
      );
    } catch (error) {
      if (error instanceof InvalidBriefEvidence)
        return context.json({ error: "Cannot verify selected evidence" }, 422);
      const code =
        error instanceof InvalidBriefReference
          ? "uncited"
          : error instanceof ZodError
            ? "invalid-answer"
            : error instanceof Error && error.name === "TimeoutError"
              ? "timeout"
              : "upstream";
      return context.json({ error: "No verifiable answer returned", code }, 502);
    }
  });

  app.post("/api/opportunities/assess", async (context) => {
    const parsed = OpportunityAssessmentRequest.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!parsed.success) return context.json({ error: "Invalid scoped assessment" }, 400);
    try {
      const id = parsed.data.target.title.sourceVersionId;
      const capture = await getSnapshot(id);
      if (!capture || !verifiesCapture(capture) || capture.version.id !== id)
        return context.json({ error: "Public source snapshot not found" }, 404);
      return context.json(
        await assessOpportunity(
          capture,
          parsed.data,
          dependencies.opportunityAssessor,
          context.req.raw.signal,
          receipts,
          dependencies.previous?.opportunity,
        ),
      );
    } catch (error) {
      if (error instanceof InvalidAssessmentScope)
        return context.json({ error: "Scope does not match snapshot" }, 422);
      if (error instanceof MissingAssessor)
        return context.json({ error: "Model provider is not configured" }, 503);
      return context.json({ error: "Opportunity assessment failed" }, 502);
    }
  });

  app.post("/api/opportunities/resolve", async (context) => {
    const request = OpportunityRequest.safeParse(await context.req.json().catch(() => null));
    if (!request.success) return context.json({ error: "Invalid opportunity request" }, 400);
    try {
      const { versionIds, cursor } = request.data;
      const loaded = await Promise.allSettled(versionIds.map(getSnapshot));
      const unavailableVersionIds: string[] = [];
      const captures = loaded.flatMap((item, index) => {
        const id = versionIds[index]!;
        const capture = item.status === "fulfilled" ? item.value : null;
        if (capture && capture.version.id === id && verifiesCapture(capture)) return [capture];
        unavailableVersionIds.push(id);
        return [];
      });
      if (!captures.length) return context.json({ error: "Public source snapshot not found" }, 404);
      const result = await resolveOpportunities(
        captures,
        dependencies.opportunityAnalyzer,
        context.req.raw.signal,
        cursor,
      );
      for (const proposal of result.proposals) {
        for (const { kind, title, scope } of proposal.mentions) {
          if (scope?.origin === "prose") await receipts.issue({ kind, title, scope });
        }
      }
      if (unavailableVersionIds.length)
        return context.json(
          OpportunityResolution.parse({ ...result, versionIds, unavailableVersionIds }),
        );
      if (result.sources.every((s) => s.failure === "model-unconfigured"))
        return context.json({ error: "Model provider is not configured" }, 503);
      return context.json(result);
    } catch (error) {
      if (error instanceof InvalidOpportunityCursor)
        return context.json({ error: "Invalid continuation" }, 400);
      return context.json({ error: "Opportunity resolution failed" }, 502);
    }
  });

  app.post("/api/guide", async (c) => {
    if (!dependencies.guide) return c.json({ error: "No model" }, 503);
    const input = GuideRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid question" }, 400);
    try {
      return c.json(await dependencies.guide(input.data, c.req.raw.signal));
    } catch {
      return c.json({ error: "Guide unavailable" }, 502);
    }
  });

  app.post("/api/requirements/propose", async (context) => {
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

  app.post("/api/research/run", async (c) => {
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

  app.post("/api/search/discover", async (context) => {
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

  app.post("/api/research/collect", async (c) => {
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

  app.post("/api/search", async (context) => {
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

  // Local snapshots are an operator-selected public corpus, never live discovery.
  app.get("/api/sources/local", async (context) => {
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

  app.get("/api/sources/local/:id", async (context) => {
    const id = context.req.param("id");
    if (!/^[a-f0-9]{64}$/u.test(id))
      return context.json({ error: "Invalid source version id" }, 400);
    try {
      const capture =
        (await dependencies.localSources?.get(id)) ?? (await dependencies.sourceStore?.get(id));
      if (!capture || !verifiesCapture(capture) || capture.version.id !== id)
        return context.json({ error: "Source not found" }, 404);
      return context.json({ versionId: id, content: capture.version.content });
    } catch {
      return context.json({ error: "Local source could not be read" }, 500);
    }
  });

  app.post("/api/sources/local/:id/analyze", async (context) => {
    const id = context.req.param("id");
    if (!/^[a-f0-9]{64}$/u.test(id))
      return context.json({ error: "Invalid source version id" }, 400);
    if ((!dependencies.localSources && !dependencies.sourceStore) || !dependencies.sourceAnalyzer)
      return context.json({ error: "Local sources or model not configured" }, 503);
    try {
      const capture =
        (await dependencies.localSources?.get(id)) ?? (await dependencies.sourceStore?.get(id));
      if (!capture || !verifiesCapture(capture) || capture.version.id !== id)
        return context.json({ error: "Source not found" }, 404);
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

  app.post("/api/sources/analyze-batch", async (context) => {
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

  app.post("/api/sources/analyze", async (context) => {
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
