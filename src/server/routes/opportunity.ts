import { type ScopeReceipts } from "../scope-receipts";
import { OpportunityAssessmentRequest } from "../../domain/opportunity-assessment";
import {
  assessOpportunity,
  InvalidAssessmentScope,
  MissingAssessor,
} from "../services/opportunity-assessment";
import { OpportunityRequest, OpportunityResolution } from "../../domain/opportunities";
import { InvalidOpportunityCursor, resolveOpportunities } from "../services/opportunities";
import { Hono } from "hono";
import { verifiesCapture } from "../../domain/acquisition";
import type { ReadSnapshot } from "../services/brief";
import type { AppDependencies } from "../dependencies";

export function opportunityRoutes(
  dependencies: AppDependencies,
  getSnapshot: ReadSnapshot,
  receipts: ScopeReceipts,
) {
  const app = new Hono();
  app.post("/opportunities/assess", async (context) => {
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

  app.post("/opportunities/resolve", async (context) => {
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

  return app;
}
