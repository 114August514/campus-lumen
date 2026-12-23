import { Interpretation, MatchStatus } from "./semantic-assessment";
export { MatchStatus } from "./semantic-assessment";
import { heldTableRow } from "./opportunity-table";
import { z } from "zod";
import { Evidence, Requirement } from "./evidence";
import { Field, insideScope, OpportunityScope } from "./opportunity-evidence";
import {
  deriveOpportunityCandidates,
  mentionKey,
  OpportunityKind,
  type OpportunityCheckpoint,
  type OpportunityCandidate,
  type OpportunityMention,
} from "./opportunities";

const ConditionSet = z
  .array(
    Requirement.refine(
      (r) =>
        r.origin === "user" &&
        r.importance !== "unresolved" &&
        r.description.length <= 500 &&
        r.id.length <= 200,
    ),
  )
  .min(1)
  .max(12)
  .refine((rs) => new Set(rs.map((r) => r.id)).size === rs.length);

export const Citation = z.enum(["title", ...Field.options]);
export type Citation = "title" | Field;
export const AssessmentTarget = z
  .object({
    kind: OpportunityKind,
    title: Evidence,
    scope: OpportunityScope,
    proseReviewed: z.boolean(),
  })
  .strict()
  .refine(
    (t) =>
      t.proseReviewed === (t.scope.origin === "prose") &&
      /^[a-f0-9]{64}$/u.test(t.title.sourceVersionId) &&
      [t.title, ...Object.values(t.scope.fields)].every(
        (e) => e.quote.length <= 2048 && insideScope(e, t.scope, t.title.sourceVersionId),
      ),
    "Missing review or invalid scope",
  );
export type AssessmentTarget = z.infer<typeof AssessmentTarget>;
export const OpportunityAssessmentRequest = z
  .object({
    target: AssessmentTarget,
    requirements: ConditionSet,
  })
  .strict();
export type OpportunityAssessmentRequest = z.infer<typeof OpportunityAssessmentRequest>;

export function targetFor(
  m: OpportunityMention,
  value: OpportunityCheckpoint,
): AssessmentTarget | null {
  if (!m.scope || heldTableRow(m)) return null;
  const proseReviewed = m.scope.origin === "prose";
  if (proseReviewed && !value.accepted?.includes(mentionKey(m))) return null;
  return { kind: m.kind, title: m.title, scope: m.scope, proseReviewed };
}

export function evidenceOf(t: AssessmentTarget, key: Citation) {
  return key === "title" ? t.title : t.scope.fields[key];
}

const Match = z
  .object({
    requirementId: z.string().min(1).max(200),
    status: MatchStatus,
    reason: z.string().trim().min(1).max(500),
    citations: z.array(Citation).max(5),
  })
  .strict();
export const DraftEnvelope = z.object({ assessments: z.array(z.unknown()).max(12) }).strict();
export const ScopedDraft = Match.extend({ interpretation: Interpretation });
export type ScopedDraft = z.infer<typeof ScopedDraft>;
export function confirmedConditions(requirements: Requirement[]) {
  return requirements.filter((r) => r.origin === "user" && r.importance !== "unresolved");
}
export const ScopedRow = Match.extend({
  interpretation: Interpretation.optional(),
  basis: z.enum(["guardrail", "model", "unknown"]),
});
export type ScopedRow = z.infer<typeof ScopedRow>;

/** Two labels can point to the same passage. Count its version and
 * coordinates once, regardless of how many names the model gave it. */
export function distinctCitations(target: AssessmentTarget, keys: Citation[]) {
  const seen = new Set<string>();
  return keys.filter((key) => {
    const span = evidenceOf(target, key);
    if (!span) return false;
    const id = [span.sourceVersionId, span.start, span.end].join(":");
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function validCitations(target: AssessmentTarget, row: z.infer<typeof Match>) {
  if (distinctCitations(target, row.citations).length !== row.citations.length) return false;
  const excerpts = row.citations.map((id) => evidenceOf(target, id));
  if (row.status === "unknown") return true;
  return row.status === "conflicting"
    ? new Set(excerpts.map((e) => e?.quote)).size >= 2
    : excerpts.length > 0;
}

const AssessmentRecord = z
  .object({
    request: OpportunityAssessmentRequest,
    modelStatus: z.enum(["complete", "partial", "unavailable", "not-needed"]),
    rows: z.array(ScopedRow).min(1).max(12),
  })
  .strict();
export const OpportunityAssessment = AssessmentRecord.refine(
  (v) =>
    v.rows.length === v.request.requirements.length &&
    v.rows.every(
      (row, index) =>
        row.requirementId === v.request.requirements[index]?.id &&
        validCitations(v.request.target, row) &&
        (row.basis !== "unknown" || row.status === "unknown") &&
        (v.modelStatus !== "not-needed" || row.basis !== "unknown") &&
        (v.modelStatus !== "unavailable" || row.basis !== "model" || !!row.interpretation),
    ),
  "Assessment does not match the selected evidence or conditions",
);
export type OpportunityAssessment = z.infer<typeof OpportunityAssessment>;

/** All judgments stay visible at source level. A missing or inconclusive member
 * cannot clear a condition, and contradictory judgments take precedence. */
export function aggregateStatus(statuses: (MatchStatus | undefined)[]): MatchStatus {
  if (
    statuses.includes("conflicting") ||
    (statuses.includes("met") && statuses.includes("violated"))
  )
    return "conflicting";
  if (!statuses.length || statuses.includes(undefined) || statuses.includes("unknown"))
    return "unknown";
  return statuses[0]!;
}

const ids = z
  .array(z.string().min(1))
  .max(4)
  .refine((values) => new Set(values).size === values.length);
// Older checkpoints could cite one passage under different field names.
// Keep a single copy only for identical spans. Missing keys, repeated keys
// and conflicts without distinct evidence still fail normal validation.
const StoredAssessment = AssessmentRecord.transform((value) => {
  for (const row of value.rows) {
    const keys = row.citations;
    if (keys.length < 2 || new Set(keys).size !== keys.length) continue;
    const spans = keys.map((key) => evidenceOf(value.request.target, key));
    if (spans.some((span) => !span)) continue;
    row.citations = keys.filter(
      (_, i) =>
        spans.findIndex(
          (other) =>
            other!.start === spans[i]!.start &&
            other!.end === spans[i]!.end &&
            other!.quote === spans[i]!.quote,
        ) === i,
    );
  }
  return value;
}).pipe(OpportunityAssessment);
const MemberResult = z
  .object({
    key: z.string().min(1),
    state: z.enum(["pending", "completed", "failed", "interrupted"]),
    assessment: StoredAssessment.optional(),
  })
  .refine((r) => (r.state === "completed") === Boolean(r.assessment));
export type MemberResult = z.infer<typeof MemberResult>;
export const AssessmentRun = z.object({
  selected: ids,
  requirements: ConditionSet,
  results: z.array(MemberResult).min(1).max(16),
});
export type AssessmentRun = z.infer<typeof AssessmentRun>;
export const AssessmentWorkspace = z.object({ selected: ids, run: AssessmentRun.optional() });
export type AssessmentWorkspace = z.infer<typeof AssessmentWorkspace>;

export function needsRetry(row: MemberResult) {
  return row.state !== "completed" || row.assessment?.rows.some((r) => r.basis === "unknown");
}

export function candidatesFor(
  value: OpportunityCheckpoint,
  selected: string[],
): OpportunityCandidate[] {
  return deriveOpportunityCandidates(value).filter(
    (c) => selected.includes(c.id) && c.mentions.every((m) => targetFor(m, value)),
  );
}

export function matchesRequest(
  output: OpportunityAssessment,
  request: OpportunityAssessmentRequest,
) {
  return (
    JSON.stringify(output.request) === JSON.stringify(OpportunityAssessmentRequest.parse(request))
  );
}

export function validWorkspace(value: OpportunityCheckpoint, state: AssessmentWorkspace) {
  if (candidatesFor(value, state.selected).length !== state.selected.length) return false;
  const run = state.run;
  if (!run) return true;
  const candidates = candidatesFor(value, run.selected);
  const members = candidates.flatMap((c) => c.mentions);
  const keys = new Set(run.results.map((r) => r.key));
  if (
    candidates.length !== run.selected.length ||
    keys.size !== members.length ||
    run.results.length !== members.length
  )
    return false;
  return members.every((m) => {
    const item = run.results.find((r) => r.key === mentionKey(m));
    const target = targetFor(m, value);
    return (
      !!item &&
      !!target &&
      (!item.assessment ||
        matchesRequest(item.assessment, { target, requirements: run.requirements }))
    );
  });
}

export function interruptRun(run: AssessmentRun): AssessmentRun {
  return {
    ...run,
    results: run.results.map((r) => (r.state === "pending" ? { ...r, state: "interrupted" } : r)),
  };
}

/** Keep unrelated candidates and completed judgments when an identity or
 * attribution decision is revoked. Never move them to the new group. */
export function reconcileWorkspace(
  value: OpportunityCheckpoint,
  state: AssessmentWorkspace,
): AssessmentWorkspace {
  if (validWorkspace(value, state)) return state;
  const selected = candidatesFor(value, state.selected).map((c) => c.id);
  const run = state.run;
  if (!run) return { selected };
  const kept = candidatesFor(value, run.selected).filter((candidate) =>
    candidate.mentions.every((m) => {
      const old = run.results.find((r) => r.key === mentionKey(m));
      const target = targetFor(m, value);
      return (
        old &&
        target &&
        (!old.assessment ||
          matchesRequest(old.assessment, { target, requirements: run.requirements }))
      );
    }),
  );
  if (!kept.length) return { selected };
  const keys = new Set(kept.flatMap((c) => c.mentions.map(mentionKey)));
  return {
    selected,
    run: {
      ...run,
      selected: kept.map((c) => c.id),
      results: run.results.filter((r) => keys.has(r.key)),
    },
  };
}

export function retryConditions(previous: OpportunityAssessment) {
  return previous.request.requirements.filter((_, i) => previous.rows[i]?.basis === "unknown");
}

export function mergeRetry(
  previous: OpportunityAssessment,
  fresh: OpportunityAssessment,
): OpportunityAssessment {
  const request = { target: previous.request.target, requirements: retryConditions(previous) };
  if (!matchesRequest(fresh, request)) throw new Error("Different assessment inputs");
  const rows = previous.rows.map(
    (row) => fresh.rows.find((r) => r.requirementId === row.requirementId) ?? row,
  );
  const modelStatus = rows.some((r) => r.basis === "unknown")
    ? rows.some((r) => r.basis === "model")
      ? "partial"
      : fresh.modelStatus
    : "complete";
  return OpportunityAssessment.parse({ ...previous, rows, modelStatus });
}
