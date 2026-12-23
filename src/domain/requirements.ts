import { ReadingFormat } from "./brief";
import { researchCatalog } from "../search/research-catalog";
import { z } from "zod";
import { Requirement } from "./evidence";

export const IntentRequest = z
  .object({
    text: z.string().trim().min(1).max(8000),
    direct: z.boolean().optional(),
  })
  .strict();

const proposedImportance = z.enum(["hard", "soft", "unresolved"]);

// Optional for existing saved tasks. The user reviews these before any external request.
const researchPlan = z.object({
  next: z.enum(["answer", "campus", "web"]).optional().catch(undefined),
  startUrl: z.string().url().optional(),
  extraQuery: z.string().trim().min(2).max(300).optional(),
  literature: z.boolean().optional(),
  verifyQuery: z.string().trim().min(2).max(300).optional(),
  publicQuery: z.string().trim().min(2).max(300),
  format: ReadingFormat,
  approach: z.string().trim().min(1).max(300),
});

// Short verbatim excerpts distinguish who is asking and what they want to
// learn from conditions that could rule an option in or out.
const excerpts = z.array(z.string().trim().min(1).max(200)).max(8);
const contextFields = {
  reply: z.string().trim().min(1).max(1000).optional(),
  background: excerpts.optional(),
  information: excerpts.optional(),
};
export const IntentDraft = z.object({
  ...contextFields,
  plan: researchPlan
    .omit({ startUrl: true })
    .extend({
      sourceNumber: z.int().positive().optional().catch(undefined),
      extraQuery: researchPlan.shape.extraQuery.catch(undefined),
      literature: researchPlan.shape.literature.catch(undefined),
    })
    .optional(),
  goal: z.string().trim().min(1).max(500),
  suggestions: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(500),
        suggestedImportance: proposedImportance,
        // Exact user quote, or null for a proposed inference.
        userQuote: z.string().min(1).max(500).nullable(),
      }),
    )
    .max(12),
  questions: z.array(z.string().trim().min(1).max(300)).max(3),
});

export const RequirementSuggestion = z.object({
  requirement: Requirement,
  suggestedImportance: proposedImportance,
  userQuote: z.string().nullable(),
});

export const IntentProposal = z.object({
  ...contextFields,
  plan: researchPlan.optional(),
  goal: z.string().trim().min(1).max(500),
  suggestions: z.array(RequirementSuggestion).max(12),
  questions: z.array(z.string().trim().min(1).max(300)).max(3),
});
export type IntentProposal = z.infer<typeof IntentProposal>;
export type RequirementSuggestion = z.infer<typeof RequirementSuggestion>;

/** Even explicit-looking text is an AI proposal until the user confirms its meaning.
 * An exact quote establishes textual provenance, not the semantic interpretation.
 */
function unescapedInputTexts(text: string): string[] {
  if (!text.trim().startsWith("{")) return [text];
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || !("latest" in parsed)) return [text];
    const pool: string[] = [];
    for (const key of ["latest", "goal", "profile"]) {
      if (typeof parsed[key] === "string" && parsed[key]) pool.push(parsed[key]);
    }
    if (Array.isArray(parsed.conditions)) {
      for (const item of parsed.conditions) if (typeof item === "string" && item) pool.push(item);
    }
    if (Array.isArray(parsed.history)) {
      for (const turn of parsed.history) {
        if (
          turn &&
          typeof turn === "object" &&
          (turn as { role?: unknown }).role === "user" &&
          typeof (turn as { content?: unknown }).content === "string"
        ) {
          pool.push((turn as { content: string }).content);
        }
      }
    }
    return pool;
  } catch {
    /* Plain text input, not JSON context. */
  }
  return [text];
}

export function groundIntentDraft(text: string, value: unknown): IntentProposal {
  const draft = IntentDraft.parse(value);
  const start = draft.plan?.sourceNumber ? researchCatalog[draft.plan.sourceNumber - 1] : undefined;
  const seen = new Set<string>();
  const sources = unescapedInputTexts(text);
  const contains = (fragment: string) => sources.some((src) => src.includes(fragment));
  const grounded = (values: string[]) => [...new Set(values.filter(contains))];
  return IntentProposal.parse({
    ...(draft.background ? { background: grounded(draft.background) } : {}),
    ...(draft.information ? { information: grounded(draft.information) } : {}),
    goal: draft.goal,
    ...(draft.reply ? { reply: draft.reply } : {}),
    ...(draft.plan ? { plan: { ...draft.plan, ...(start ? { startUrl: start.url } : {}) } } : {}),
    suggestions: draft.suggestions.flatMap((item, index) => {
      if (seen.has(item.description)) return [];
      seen.add(item.description);
      const quote = item.userQuote && contains(item.userQuote) ? item.userQuote : null;
      return [
        {
          requirement: {
            id: "suggestion-" + index,
            description: item.description,
            origin: "inferred",
            importance: "unresolved",
          },
          suggestedImportance: quote ? item.suggestedImportance : "unresolved",
          userQuote: quote,
        },
      ];
    }),
    questions: [...new Set(draft.questions)],
  });
}
