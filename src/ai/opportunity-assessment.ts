import { scopedAssessmentPrompt } from "./prompts/opportunity-assessment";
import { modelTaskSignal } from "./task-signal";
import { generateText, Output, type LanguageModel } from "ai";
import { generation } from "./semantic-assessment";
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
    system: scopedAssessmentPrompt,
    prompt: JSON.stringify(input),
  });
  return response.output;
}
