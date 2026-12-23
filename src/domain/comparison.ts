import {
  sameRequirement,
  Interpretation,
  MatchStatus,
  supportedStatus,
  unsupportedReason,
} from "./semantic-assessment";
import { z } from "zod";
import { Evidence, Requirement, type SourceVersion, verifiesEvidence } from "./evidence";

const versionId = z.string().regex(/^[a-f0-9]{64}$/u);
const status = MatchStatus;
export const ComparisonRequest = z
  .object({
    versionId,
    requirements: z
      .array(Requirement.refine((r) => r.origin === "user" && r.description.length <= 500))
      .min(1)
      .max(12),
  })
  .strict()
  .refine(
    (r) => new Set(r.requirements.map((x) => x.id)).size === r.requirements.length,
    "Duplicate requirement id",
  );
export type ComparisonRequest = z.infer<typeof ComparisonRequest>;

export const AssessmentDrafts = z.object({
  assessments: z
    .array(
      z.object({
        requirementId: z.string().min(1).max(200),
        status,
        interpretation: Interpretation,
        reason: z.string().trim().min(1).max(500),
        quotes: z.array(z.string().min(1).max(800)).max(3),
      }),
    )
    .max(12),
});
const AssessmentRow = z.object({
  requirement: Requirement,
  status,
  interpretation: Interpretation.optional(),
  reason: z.string(),
  evidence: z.array(Evidence),
});
export const CandidateSource = z.object({
  versionId,
  title: z.string(),
  url: z.string().url(),
  acquiredAt: z.iso.datetime({ offset: true }),
});
export type CandidateSource = z.infer<typeof CandidateSource>;
export const ComparisonWarning = z.object({
  code: z.enum(["historical-period", "eligibility-scope"]),
  requirementId: z.string().min(1),
  message: z.string().trim().min(1).max(500),
  evidence: z.array(Evidence).min(1).max(3),
});
export type ComparisonWarning = z.infer<typeof ComparisonWarning>;
export const CandidateComparison = z.object({
  source: CandidateSource,
  textCoverage: z.enum(["full", "partial"]),
  assessments: z.array(AssessmentRow),
  warnings: z.array(ComparisonWarning).default([]),
  modelStatus: z.enum(["complete", "unavailable"]).default("complete"),
});
export type CandidateComparison = z.infer<typeof CandidateComparison>;
export const ComparisonSources = z.object({ sources: z.array(CandidateSource) });

/** Warnings are projections of grounded interpretations. A raw document
 * or a keyword in a user's request cannot produce one on its own. */
export function detectComparisonWarnings(
  rows: CandidateComparison["assessments"],
): ComparisonWarning[] {
  const warnings: ComparisonWarning[] = [];
  for (const { requirement, status, interpretation, reason, evidence } of rows) {
    if (!evidence.length || requirement.importance === "unresolved" || !interpretation?.concern)
      continue;
    const code =
      interpretation.concern === "time" && status === "violated"
        ? "historical-period"
        : interpretation.concern === "scope" && status === "unknown"
          ? "eligibility-scope"
          : undefined;
    if (code) warnings.push({ code, requirementId: requirement.id, message: reason, evidence });
  }
  return warnings;
}

export function groundAssessments(
  source: SourceVersion,
  requirements: ComparisonRequest["requirements"],
  value: unknown,
  processedCharacters: number,
) {
  const drafts = AssessmentDrafts.parse(value).assessments;
  const visible = source.content.slice(0, processedCharacters);
  return requirements.map((requirement): CandidateComparison["assessments"][number] => {
    const unknown = (reason: string) => ({
      requirement,
      status: "unknown" as const,
      reason,
      evidence: [],
    });
    if (requirement.importance === "unresolved")
      return unknown("用户尚未确定此条件，不作符合性判断。");
    const matches = drafts.filter((d) => d.requirementId === requirement.id);
    const draft = matches[0];
    if (!draft || matches.length !== 1) return unknown("模型未提供唯一评估。");
    const evidence = draft.quotes.flatMap((quote) => {
      const start = visible.indexOf(quote);
      if (start < 0 || visible.indexOf(quote, start + 1) >= 0) return [];
      const span = { sourceVersionId: source.id, start, end: start + quote.length, quote };
      return verifiesEvidence(span, source) ? [span] : [];
    });
    if (
      evidence.length !== draft.quotes.length ||
      new Set(draft.quotes).size !== evidence.length ||
      (!evidence.length && draft.status !== "unknown") ||
      (draft.status === "conflicting" && evidence.length < 2)
    )
      return unknown("未能定位完整的原文依据，保留未知。");
    const status = supportedStatus(
      draft.status,
      draft.interpretation,
      requirement.description,
      draft.quotes,
    );
    return {
      requirement,
      status,
      interpretation: draft.interpretation,
      evidence,
      reason: status === draft.status ? draft.reason : unsupportedReason,
    };
  });
}

/** Browser recovery after a failed refresh. Reuse only the exact same
 * public version and unchanged confirmed inputs. Never send old answers. */
export function recoverComparison(
  prior: CandidateComparison | undefined,
  source: CandidateSource,
  requirements: Requirement[],
) {
  if (!prior || source.versionId !== prior.source.versionId) return;
  const kept = prior.assessments.filter((row) =>
    requirements.some((r) => sameRequirement(row.requirement, r)),
  );
  if (!kept.length) return;
  const assessments = requirements.map(
    (requirement) =>
      kept.find((r) => r.requirement.id === requirement.id) ?? {
        requirement,
        status: "unknown" as const,
        reason: "本次评估未完成，待重试。",
        evidence: [],
      },
  );
  const warnings = prior.warnings.filter((w) =>
    kept.some((r) => r.requirement.id === w.requirementId),
  );
  return CandidateComparison.parse({ ...prior, assessments, warnings, modelStatus: "unavailable" });
}
