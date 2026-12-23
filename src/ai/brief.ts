import { answerPrompt, synthesisPrompt } from "./prompts/brief";
import { modelTaskSignal } from "./task-signal";
import { generateText, Output, type LanguageModel } from "ai";
import { Answer } from "../domain/brief";

export const BRIEF_PROMPT_VERSION = "brief-question-v3";
export type BriefInput = {
  question: string;
  history?: { question: string; answer: string }[];
  sources: {
    name: string;
    sourceTitle: string;
    origin: string;
    acquiredAt: string;
    passages: { id: string; field: string; quote: string }[];
  }[];
};
export type BriefResponder = (input: BriefInput, signal?: AbortSignal) => Promise<unknown>;

export async function answerBrief(model: LanguageModel, input: BriefInput, signal?: AbortSignal) {
  const response = await generateText({
    model,
    output: Output.json(),
    maxOutputTokens: 2600,
    maxRetries: 0,
    abortSignal: modelTaskSignal(signal),
    system: answerPrompt,
    // Alphabetic prefix keeps reference identifiers distinct from decimal numbers.
    prompt: JSON.stringify({
      ...input,
      sources: input.sources.map((s) => ({
        ...s,
        passages: s.passages.map((p) => ({ ...p, id: "E" + p.id })),
      })),
    }),
  });
  const answer = Answer.parse(response.output);
  return {
    ...answer,
    passages: answer.passages.map((p) => ({
      ...p,
      references: p.references.map((id) => (id.startsWith("E") ? id.slice(1) : id)),
    })),
  };
}

export const SYNTHESIS_VERSION = "decision-brief-v3";
export type AuthorInput = {
  background: string;
  criteria: { description: string; importance: string }[];
  candidates: BriefInput["sources"][];
};
export type BriefAuthor = (input: AuthorInput, signal?: AbortSignal) => Promise<unknown>;

export async function authorBrief(model: LanguageModel, input: AuthorInput, signal?: AbortSignal) {
  const candidates = input.candidates.map((group, i) => ({
    column: i + 1,
    sources: group,
  }));
  const result = await generateText({
    model,
    output: Output.json(),
    maxOutputTokens: 3700,
    maxRetries: 0,
    abortSignal: modelTaskSignal(signal),
    system: synthesisPrompt,
    prompt: JSON.stringify({ ...input, candidates }),
  });
  return result.output;
}
