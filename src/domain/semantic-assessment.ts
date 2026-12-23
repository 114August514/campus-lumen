import type { Requirement } from "./evidence";
import { z } from "zod";

export const MatchStatus = z.enum(["met", "violated", "conflicting", "unknown"]);
export type MatchStatus = z.infer<typeof MatchStatus>;

// A relation is about the complete confirmed condition. A true fact about
// another subject is not support. These are model proposals, never facts
// derived by inspecting prose in the application.
export const Interpretation = z
  .object({
    relation: z.enum(["entails", "contradicts", "conflicting", "insufficient"]),
    applicability: z.enum(["applies", "uncertain", "different"]),
    concern: z.enum(["time", "scope"]).nullable(),
    counterevidence: z
      .object({
        kind: z.enum(["explicit-negation", "exclusive-rule", "incompatible-value"]),
        conditionQuote: z.string().trim().min(1).max(500),
        sourceQuote: z.string().trim().min(1).max(2048),
      })
      .strict()
      .nullish(),
  })
  .strict();
export type Interpretation = z.infer<typeof Interpretation>;

const outcome: Record<Interpretation["relation"], MatchStatus> = {
  entails: "met",
  contradicts: "violated",
  insufficient: "unknown",
  conflicting: "conflicting",
};

export function supportedStatus(
  status: MatchStatus,
  interpretation: Interpretation,
  condition: string,
  cited: string[],
) {
  if (interpretation.applicability !== "applies" || outcome[interpretation.relation] !== status)
    return "unknown";
  const proof = interpretation.counterevidence;
  if (status === "violated") {
    if (
      !proof ||
      !condition.includes(proof.conditionQuote) ||
      !cited.some((q) => q.includes(proof.sourceQuote))
    )
      return "unknown";
  } else if (proof) return "unknown";
  return status;
}

export const unsupportedReason = "证据关系或适用范围不足以支持该判断，需核对原文。";

export function sameRequirement(a: Requirement, b: Requirement) {
  return (
    a.id === b.id &&
    a.importance === b.importance &&
    a.description === b.description &&
    a.origin === b.origin
  );
}
