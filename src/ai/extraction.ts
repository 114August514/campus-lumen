import { extractionPrompt } from "./prompts/extraction";
import { modelTaskSignal } from "./task-signal";
import { createHash } from "node:crypto";
import { generateText, Output, type LanguageModel } from "ai";
import { z } from "zod";
import {
  Evidence,
  SourceVersion,
  verifiesEvidence,
  type Evidence as EvidenceValue,
  type Requirement as RequirementValue,
  type SourceVersion as SourceVersionValue,
} from "../domain/evidence";

export const ClaimDraftSchema = z.object({
  statement: z.string().trim().min(1).max(500),
  quote: z.string().trim().min(1).max(800),
  category: z.string().trim().min(1).max(64),
  temporalHint: z.string().trim().max(200).optional(),
});
export const ClaimDraftsSchema = z.object({
  claims: z.array(ClaimDraftSchema).max(20),
});
export type ClaimDraft = z.infer<typeof ClaimDraftSchema>;

export interface ClaimProposal {
  id: string;
  subjectId: string;
  statement: string;
  quote: string;
  categoryHint: ClaimDraft["category"];
  temporalHint: string | null;
  evidence: EvidenceValue[];
  grounding: "quote-attached" | "unanchored";
}
export interface ExtractionResult {
  sourceVersionId: string;
  textCoverage: "full" | "partial";
  sourceCharacters: number;
  processedCharacters: number;
  proposals: ClaimProposal[];
}

const MAX_SOURCE_CHARACTERS = 24_000;
const MAX_OCCURRENCES = 5;

function stableId(input: string): string {
  return createHash("sha256").update(input).digest("hex").slice(0, 32);
}

function findOccurrences(content: string, quote: string): number[] {
  const found: number[] = [];
  let from = 0;
  while (found.length < MAX_OCCURRENCES) {
    const index = content.indexOf(quote, from);
    if (index < 0) break;
    found.push(index);
    from = index + Math.max(1, quote.length);
  }
  return found;
}

/** Attaches only exact source spans. A quote match does not prove semantic entailment. */
export function groundClaimDrafts(
  subjectId: string,
  source: SourceVersionValue,
  drafts: readonly ClaimDraft[],
): ClaimProposal[] {
  const version = SourceVersion.parse(source);
  return drafts.map((draft) => {
    const evidence = findOccurrences(version.content, draft.quote).map((start) =>
      Evidence.parse({
        sourceVersionId: version.id,
        start,
        end: start + draft.quote.length,
        quote: draft.quote,
      }),
    );
    return {
      id: stableId([version.id, subjectId, draft.statement, draft.quote].join("\0")),
      subjectId,
      statement: draft.statement,
      quote: draft.quote,
      categoryHint: draft.category,
      temporalHint: draft.temporalHint ?? null,
      evidence,
      grounding: evidence.length ? "quote-attached" : "unanchored",
    };
  });
}

export async function extractClaimProposals(input: {
  model: LanguageModel;
  source: SourceVersionValue;
  subjectId: string;
  signal?: AbortSignal;
  confirmedRequirements?: RequirementValue[];
}): Promise<ExtractionResult> {
  const source = SourceVersion.parse(input.source);
  const content = source.content.slice(0, MAX_SOURCE_CHARACTERS);
  const result = await generateText({
    model: input.model,
    output: Output.json(),
    maxRetries: 0,
    maxOutputTokens: input.confirmedRequirements?.length ? 4096 : 2048,
    abortSignal: modelTaskSignal(input.signal),
    system: extractionPrompt,
    prompt: JSON.stringify({
      task: "Extract candidate facts from this source.",
      sourceUrl: source.origin,
      sourceVersion: source.id,
      confirmedRequirements: (input.confirmedRequirements ?? [])
        .filter((r) => r.importance !== "unresolved")
        .map((r) => ({ importance: r.importance, description: r.description })),
      sourceText: content,
    }),
  });
  const parsed = ClaimDraftsSchema.safeParse(result.output);
  if (!parsed.success) {
    throw new Error(
      "Model returned invalid claim proposal JSON: " +
        parsed.error.issues
          .slice(0, 5)
          .map((issue) => issue.path.join(".") + " " + issue.message)
          .join("; "),
    );
  }
  const drafts = parsed.data.claims;
  const uniqueDrafts = [...new Map(drafts.map((d) => [d.quote + "\0" + d.statement, d])).values()];
  const proposals = groundClaimDrafts(input.subjectId, source, uniqueDrafts);
  // Check the final contract again at the boundary; this proves offsets only, not entailment.
  for (const proposal of proposals) {
    for (const evidence of proposal.evidence) {
      if (!verifiesEvidence(evidence, source))
        throw new Error("Evidence grounding invariant failed");
    }
  }
  return {
    sourceVersionId: source.id,
    textCoverage: source.content.length > content.length ? "partial" : "full",
    sourceCharacters: source.content.length,
    processedCharacters: content.length,
    proposals,
  };
}
