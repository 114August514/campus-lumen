import { searchPlanPrompt } from "./prompts/search-planning";
import { generateText, Output, type LanguageModel } from "ai";
import { groundSearchPlan, SearchPlanRequestSchema, type SearchPlan } from "../search/planning";

export async function planSearchQueries(
  model: LanguageModel,
  input: { query: string; confirmedRequirements: unknown },
  signal?: AbortSignal,
): Promise<SearchPlan> {
  const request = SearchPlanRequestSchema.parse(input);
  const result = await generateText({
    model,
    output: Output.json(),
    maxOutputTokens: 900,
    maxRetries: 0,
    abortSignal: AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]),
    system: searchPlanPrompt,
    prompt: JSON.stringify({
      query: request.query,
      confirmedRequirements: request.confirmedRequirements
        .filter((r) => r.importance !== "unresolved")
        .map((r) => r.description),
    }),
  });
  return groundSearchPlan(request, result.output);
}
