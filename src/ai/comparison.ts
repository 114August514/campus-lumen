import { modelTaskSignal } from "./task-signal";
import { generateText, Output, type LanguageModel } from "ai";
import { assessmentPolicy, generation } from "./semantic-assessment";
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
    system: [
      assessmentPolicy,
      "Assess one public source as a whole. Keep different options within the source separate. A favorable passage about one cannot clear another.",
      'Return JSON {"assessments":[{"requirementId":"...","status":"...","reason":"...","quotes":[],"interpretation":{"relation":"...","applicability":"...","concern":null,"counterevidence":null}}]}.',
      "Use up to three verbatim unique contiguous quotes of at most 800 characters each from sourceText. Definite answers and warnings require exact quotes. A conflict needs two distinct passages. Use [] for missing evidence.",
    ].join("\n"),
    prompt: JSON.stringify({
      requirements: requirements.filter((r) => r.importance !== "unresolved"),
      acquiredAt: source.acquiredAt,
      sourceText: source.content.slice(0, COMPARISON_TEXT_LIMIT),
    }),
  });
  return AssessmentDrafts.parse(response.output);
}
