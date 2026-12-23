import { comparisonPrompt } from "./prompts/comparison";
import { modelTaskSignal } from "./task-signal";
import { generateText, Output, type LanguageModel } from "ai";
import { generation } from "./semantic-assessment";
import { AssessmentDrafts, type ComparisonRequest } from "../domain/comparison";
import type { SourceVersion } from "../domain/evidence";

import { COMPARISON_TEXT_LIMIT } from "../domain/source-batch";
export { COMPARISON_TEXT_LIMIT };
export type CandidateAnalyzer = (
  source: SourceVersion,
  requirements: ComparisonRequest["requirements"],
  signal?: AbortSignal,
) => Promise<unknown>;

export async function assessCandidate(
  model: LanguageModel,
  source: SourceVersion,
  requirements: ComparisonRequest["requirements"],
  signal?: AbortSignal,
) {
  const response = await generateText({
    model,
    output: Output.json(),
    ...generation,
    abortSignal: modelTaskSignal(signal),
    system: comparisonPrompt,
    prompt: JSON.stringify({
      requirements: requirements.filter((r) => r.importance !== "unresolved"),
      acquiredAt: source.acquiredAt,
      sourceText: source.content.slice(0, COMPARISON_TEXT_LIMIT),
    }),
  });
  return AssessmentDrafts.parse(response.output);
}
