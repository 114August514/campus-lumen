import { readingPrompt } from "./prompts/research";
import { generateText, Output, type LanguageModel } from "ai";
import { modelTaskSignal } from "./task-signal";
import { z } from "zod";
import { ReadingDraft, readingTableDraft, type ReadingInput } from "../domain/research";

export const READING_VERSION = "source-reading-v6";
const range = z
  .object({ document: z.string().max(8), first: z.int().positive(), last: z.int().positive() })
  .strict();
const selected = ReadingDraft.extend({
  comparison: readingTableDraft(range).optional(),
  passages: z
    .array(ReadingDraft.shape.passages.element.extend({ citations: z.array(range).min(1).max(4) }))
    .max(8),
});

// Number original lines rather than asking the model to retype an ambiguous
// quote. Keep exact UTF-16 bounds. Long lines get multiple addressable pieces.
function indexText(text: string) {
  const parts: { line: number; start: number; text: string }[] = [];
  let offset = 0;
  for (const row of text.split("\n")) {
    let start = 0;
    while (start < row.length) {
      let end = Math.min(start + 400, row.length);
      if (end < row.length && row.charCodeAt(end) >= 0xdc00 && row.charCodeAt(end) <= 0xdfff) end--;
      parts.push({ line: parts.length + 1, start: offset + start, text: row.slice(start, end) });
      start = end;
    }
    offset += row.length + 1;
  }
  return parts;
}

export function numberedReading(input: ReadingInput) {
  const docs = input.documents.map((d) => ({ ...d, parts: indexText(d.text) }));
  return {
    prompt: {
      ...input,
      documents: docs.map(({ id, title, acquiredAt, parts }) => ({
        id,
        title,
        acquiredAt,
        lines: parts.map(({ line, text }) => ({ line, text })),
      })),
    },
    resolve(raw: unknown) {
      const draft = selected.parse(raw);
      const resolve = (c: z.infer<typeof range>) => {
        const doc = docs.find((d) => d.id === c.document);
        const first = doc?.parts[c.first - 1],
          last = doc?.parts[c.last - 1];
        if (!doc || !first || !last || last.start < first.start)
          throw new Error("Unavailable passage");
        return {
          document: c.document,
          start: first.start,
          quote: doc.text.slice(first.start, last.start + last.text.length),
        };
      };
      const { comparison, passages, unanswered } = draft;
      return {
        ...(draft.title ? { title: draft.title } : {}),
        passages: passages.map((p) => ({
          ...p,
          ...(input.format === "checklist"
            ? { kind: p.kind === "action" ? ("action" as const) : ("context" as const) }
            : {}),
          citations: p.citations.map(resolve),
        })),
        unanswered,
        ...(comparison
          ? {
              comparison: {
                columns: comparison.columns,
                rows: comparison.rows.map((row) => ({
                  label: row.label,
                  cells: row.cells.map(
                    (cell) => cell && { text: cell.text, citations: cell.citations.map(resolve) },
                  ),
                })),
              },
            }
          : {}),
      };
    },
  };
}
export async function readDocuments(
  model: LanguageModel,
  input: ReadingInput,
  signal?: AbortSignal,
) {
  const reading = numberedReading(input);
  const result = await generateText({
    model,
    output: Output.json(),
    maxRetries: 0,
    maxOutputTokens: 3400,
    abortSignal: modelTaskSignal(signal, input.research?.phase),
    system: readingPrompt(input),
    prompt: JSON.stringify(reading.prompt),
  });
  return reading.resolve(result.output);
}
