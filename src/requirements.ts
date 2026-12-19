import { z } from "zod";
import { Requirement } from "./domain";

export const IntentRequest = z.object({
  text: z.string().trim().min(1).max(8000),
}).strict();

const proposedImportance = z.enum(["hard", "soft", "unresolved"]);

// Optional for existing saved tasks. The user reviews these before any external request.
const researchPlan=z.object({
  verifyQuery:z.string().trim().min(2).max(300).optional(),
  publicQuery:z.string().trim().min(2).max(300),
  format:z.enum(["answer","digest","checklist","comparison"]),
  approach:z.string().trim().min(1).max(300),
});

// Short verbatim excerpts distinguish who is asking and what they want to
// learn from conditions that could rule an option in or out.
const excerpts=z.array(z.string().trim().min(1).max(200)).max(8);
const contextFields={reply:z.string().trim().min(1).max(1000).optional(),background:excerpts.optional(),information:excerpts.optional()};
export const IntentDraft = z.object({
  ...contextFields,
  plan:researchPlan.optional(),
  goal: z.string().trim().min(1).max(500),
  suggestions: z.array(z.object({
    description: z.string().trim().min(1).max(500),
    suggestedImportance: proposedImportance,
    // Exact user quote, or null for a proposed inference.
    userQuote: z.string().min(1).max(500).nullable(),
  })).max(12),
  questions: z.array(z.string().trim().min(1).max(300)).max(3),
});

export const RequirementSuggestion = z.object({
  requirement: Requirement,
  suggestedImportance: proposedImportance,
  userQuote: z.string().nullable(),
});

export const IntentProposal = z.object({
  ...contextFields,
  plan:researchPlan.optional(),
  goal: z.string().trim().min(1).max(500),
  suggestions: z.array(RequirementSuggestion).max(12),
  questions: z.array(z.string().trim().min(1).max(300)).max(3),
});
export type IntentProposal = z.infer<typeof IntentProposal>;
export type RequirementSuggestion = z.infer<typeof RequirementSuggestion>;

/** Even explicit-looking text is an AI proposal until the user confirms its meaning.
 * An exact quote establishes textual provenance, not the semantic interpretation.
 */
export function groundIntentDraft(text: string, value: unknown): IntentProposal {
  const draft = IntentDraft.parse(value);
  const seen = new Set<string>();
  const grounded=(values:string[])=>[...new Set(values.filter(value=>text.includes(value)))];
  return IntentProposal.parse({
    ...(draft.background?{background:grounded(draft.background)}:{}),
    ...(draft.information?{information:grounded(draft.information)}:{}),
    goal: draft.goal,
    ...(draft.reply?{reply:draft.reply}:{}),
    ...(draft.plan ? { plan:draft.plan } : {}),
    suggestions: draft.suggestions.flatMap((item, index) => {
      if (seen.has(item.description)) return [];
      seen.add(item.description);
      const quote = item.userQuote && text.includes(item.userQuote) ? item.userQuote : null;
      return [{
        requirement: { id: "suggestion-" + index, description: item.description, origin: "inferred", importance: "unresolved" },
        suggestedImportance: quote ? item.suggestedImportance : "unresolved",
        userQuote: quote,
      }];
    }),
    questions: [...new Set(draft.questions)],
  });
}
