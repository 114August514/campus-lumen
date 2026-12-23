import { opportunityPrompt } from "./prompts/opportunities";
import { modelTaskSignal } from "./task-signal";
import { generateText, Output, type LanguageModel } from "ai";
import type { SourceVersion } from "../domain/evidence";
import { z } from "zod";
import { AttributedExcerpt, Field } from "../domain/opportunity-evidence";
import {
  OpportunityDrafts,
  OPPORTUNITY_MENTION_LIMIT,
  OPPORTUNITY_TEXT_LIMIT,
} from "../domain/opportunities";

const AttributedDrafts = OpportunityDrafts.extend({
  opportunities: z
    .array(
      OpportunityDrafts.shape.opportunities.element.extend({
        fields: z.partialRecord(Field, AttributedExcerpt.nullable()),
      }),
    )
    .max(OPPORTUNITY_MENTION_LIMIT),
});
export const EXTRACTION_VERSION = "scoped-excerpts-v3";
export const extractionGeneration = { maxRetries: 0, maxOutputTokens: 4200 } as const;
export type OpportunityAnalyzer = (source: SourceVersion, signal?: AbortSignal) => Promise<unknown>;

export async function proposeOpportunities(
  model: LanguageModel,
  source: SourceVersion,
  signal?: AbortSignal,
) {
  const result = await generateText({
    model,
    output: Output.json(),
    ...extractionGeneration,
    abortSignal: modelTaskSignal(signal),
    system: opportunityPrompt,
    prompt: JSON.stringify({ sourceText: source.content.slice(0, OPPORTUNITY_TEXT_LIMIT) }),
  });
  return AttributedDrafts.parse(result.output);
}
