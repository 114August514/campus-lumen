import { SOURCE_BATCH_LIMIT } from "./source-batch";
import { z } from "zod";
import { CandidateSource } from "./comparison";
import { PassageKind, ReadingFormat } from "./brief";

// A research question needs only a goal and selected public versions.
// It has no implicit opportunity, eligibility constraint or decision.
export const ReadingRequest=z.object({
  question:z.string().trim().min(2).max(4000),
  versionIds:z.array(CandidateSource.shape.versionId).min(1).max(SOURCE_BATCH_LIMIT),
  format:ReadingFormat,
  research:z.object({
    phase:z.enum(["review","synthesis"]),
    gaps:z.array(z.string().max(500)).max(5),
  }).strict().optional(),
}).strict().refine(v=>new Set(v.versionIds).size===v.versionIds.length);
export type ReadingRequest=z.infer<typeof ReadingRequest>;

export const ReadingDraft=z.object({
  passages:z.array(z.object({
    kind:PassageKind.optional(),
    text:z.string().trim().min(1).max(1000),
    citations:z.array(z.object({document:z.string().max(8),quote:z.string().min(1).max(800),start:z.int().nonnegative().optional()}).strict()).min(1).max(4),
  }).strict()).max(8),
  unanswered:z.array(z.string().trim().min(1).max(500)).max(5),
}).strict();
export type ReadingInput=Pick<ReadingRequest,"question"|"format"|"research">&{
  documents:{id:string;title:string;text:string;acquiredAt:string}[];
};
export type Researcher=(input:ReadingInput,signal?:AbortSignal)=>Promise<unknown>;
