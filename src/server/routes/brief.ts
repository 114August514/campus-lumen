import { ReadingRequest } from "../../domain/research";
import { researchSources } from "../services/research";
import { BriefQuestion, SynthesisRequest } from "../../domain/brief";
import { ZodError } from "zod";
import {
  askBrief,
  synthesizeBrief,
  InvalidBriefEvidence,
  InvalidBriefReference,
} from "../services/brief";
import { type ScopeReceipts } from "../scope-receipts";
import { Hono } from "hono";
import type { ReadSnapshot } from "../services/brief";
import type { AppDependencies } from "../dependencies";

function failureCode(error: unknown, fallback: "unavailable" | "upstream") {
  if (error instanceof InvalidBriefReference) return "uncited";
  if (error instanceof ZodError) return "invalid-answer";
  if (error instanceof Error && error.name === "TimeoutError") return "timeout";
  return fallback;
}
export function briefRoutes(
  dependencies: AppDependencies,
  getSnapshot: ReadSnapshot,
  receipts: ScopeReceipts,
) {
  const app = new Hono();
  app.post("/brief/read", async (context) => {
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
      const code = failureCode(error, "unavailable");
      return context.json({ error: "Reading unavailable", code }, 502);
    }
  });

  app.post("/brief/synthesize", async (context) => {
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
      const code = failureCode(error, "upstream");
      return context.json({ error: "Brief unavailable", code }, 502);
    }
  });

  app.post("/brief/ask", async (context) => {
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
      const code = failureCode(error, "upstream");
      return context.json({ error: "No verifiable answer returned", code }, 502);
    }
  });

  return app;
}
