import { SOURCE_BATCH_LIMIT } from "./source-batch";
import { z } from "zod";
import { CandidateSource } from "./comparison";
import { PassageKind, ReadingFormat, ReadingTitle } from "./brief";

// A research question needs only a goal and selected public versions.
// It has no implicit opportunity, eligibility constraint or decision.
export const ReadingRequest = z
  .object({
    question: z.string().trim().min(2).max(4000),
    versionIds: z.array(CandidateSource.shape.versionId).min(1).max(SOURCE_BATCH_LIMIT),
    format: ReadingFormat,
    research: z
      .object({
        phase: z.enum(["review", "synthesis"]),
        gaps: z.array(z.string().max(500)).max(5),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((v) => new Set(v.versionIds).size === v.versionIds.length);
export type ReadingRequest = z.infer<typeof ReadingRequest>;

// The model addresses numbered lines. The adapter resolves these to exact
// quotes before either a summary or a table is accepted by the server.
export function readingTableDraft<T extends z.ZodType>(citation: T) {
  const cell = z.strictObject({
    text: z.string().trim().min(1).max(650),
    citations: z.array(citation).min(1).max(4),
  });
  return z.strictObject({
    columns: z
      .array(
        z.strictObject({
          name: z.string().trim().min(1).max(100),
          documents: z.array(z.string().max(8)).max(6),
        }),
      )
      .min(2)
      .max(4),
    rows: z
      .array(
        z.strictObject({
          label: z.string().trim().min(1).max(64),
          cells: z.array(cell.nullable()).min(2).max(4),
        }),
      )
      .min(1)
      .max(6),
  });
}
const citation = z
  .object({
    document: z.string().max(8),
    quote: z.string().min(1).max(800),
    start: z.int().nonnegative().optional(),
  })
  .strict();
export const ReadingDraft = z
  .object({
    title: ReadingTitle.optional().catch(undefined),
    comparison: readingTableDraft(citation).optional(),
    passages: z
      .array(
        z
          .object({
            kind: PassageKind.optional(),
            text: z.string().trim().min(1).max(1000),
            citations: z.array(citation).min(1).max(4),
          })
          .strict(),
      )
      .max(8),
    unanswered: z.array(z.string().trim().min(1).max(500)).max(5),
  })
  .strict();
export type ReadingInput = Pick<ReadingRequest, "question" | "format" | "research"> & {
  documents: { id: string; title: string; text: string; acquiredAt: string }[];
};
export type Researcher = (input: ReadingInput, signal?: AbortSignal) => Promise<unknown>;
