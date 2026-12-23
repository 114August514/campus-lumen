import { intentPrompt } from "./prompts/requirements";
import { modelTaskSignal } from "./task-signal";
import { generateText, Output, type LanguageModel } from "ai";
import { groundIntentDraft, IntentRequest, type IntentProposal } from "../domain/requirements";

export async function proposeIntent(
  model: LanguageModel,
  text: string,
  signal?: AbortSignal,
  direct = false,
): Promise<IntentProposal> {
  const input = IntentRequest.parse({ text });
  const result = await generateText({
    model,
    output: Output.json(),
    maxOutputTokens: 1800,
    maxRetries: 0,
    abortSignal: modelTaskSignal(signal),
    system: intentPrompt(direct),
    prompt: input.text,
  });
  const proposal = groundIntentDraft(input.text, result.output);
  return { ...proposal, questions: direct ? [] : proposal.questions.slice(0, 1) };
}
