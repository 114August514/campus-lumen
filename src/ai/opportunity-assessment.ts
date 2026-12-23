import { modelTaskSignal } from "./task-signal";
import { generateText, Output, type LanguageModel } from "ai";
import { assessmentPolicy, generation } from "./semantic-assessment";
import type { Requirement } from "../domain/evidence";
import type { Citation } from "../domain/opportunity-assessment";

export type AssessmentInput = {
  evidence: Partial<Record<Citation, string>>;
  requirements: Requirement[];
};
export type OpportunityAssessor = (
  input: AssessmentInput,
  signal?: AbortSignal,
) => Promise<unknown>;

export async function proposeScopedMatches(
  model: LanguageModel,
  input: AssessmentInput,
  signal?: AbortSignal,
) {
  const response = await generateText({
    model,
    output: Output.json(),
    ...generation,
    abortSignal: modelTaskSignal(signal),
    system: [
      assessmentPolicy,
      "Assess ONE opportunity. Only the named fields are in scope. Never import facts from the surrounding document. For a group assessment, respond for this member alone.",
      'Return JSON {"assessments":[{"requirementId":"...","status":"...","reason":"...","citations":[],"interpretation":{"relation":"...","applicability":"...","concern":null,"counterevidence":null}}]}.',
      "citations contains up to five distinct evidence keys. Cite the fields bearing the actual statement, including relevant exceptions. Every definite answer needs support. A conflict needs two distinct passages. Use [] if no supplied passage is relevant.",
    ].join("\n"),
    prompt: JSON.stringify(input),
  });
  return response.output;
}
