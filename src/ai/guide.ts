import { guidePrompt } from "./prompts/guide";
import { generateText, Output, type LanguageModel } from "ai";
import { Guide, type GuideRequest } from "../domain/workflows";
import { modelTaskSignal } from "./task-signal";

export const GUIDE_VERSION = "guide-v2";

export async function guide(model: LanguageModel, request: GuideRequest, signal: AbortSignal) {
  const response = await generateText({
    model,
    abortSignal: modelTaskSignal(signal),
    maxRetries: 0,
    maxOutputTokens: 1600,
    output: Output.json(),
    system: guidePrompt,
    prompt: JSON.stringify(request),
  });
  const result = Guide.parse(response.output);
  const asked = new Set(request.turns.map((t) => t.question));
  return { ...result, questions: result.questions.filter((q) => !asked.has(q.text)) };
}
