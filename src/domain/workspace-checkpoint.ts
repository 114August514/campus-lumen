import { discoveryLimit } from "../search/types";
import { SOURCE_BATCH_LIMIT, WEB_CAPTURE_LIMIT } from "./source-batch";
import {
  AssessmentWorkspace,
  interruptRun,
  reconcileWorkspace,
  validWorkspace,
} from "./opportunity-assessment";
import { z } from "zod";
import { Requirement } from "./evidence";
import { IntentProposal } from "./requirements";
import { CandidateSource, CandidateComparison } from "./comparison";
import {
  OpportunityCheckpoint,
  reconcileStoredOpportunity,
  StoredOpportunityCheckpoint,
} from "./opportunities";

const confirmedRequirement = Requirement.refine((r) => r.origin === "user");
export const RequirementCheckpoint = z
  .object({
    text: z.string().max(8000),
    direct: z.boolean().optional(),
    background: z.string().max(2000).optional(),
    information: z.array(z.string().trim().min(1).max(500)).max(100).optional(),
    clarifications: z
      .array(z.object({ question: z.string().max(300), answer: z.string().max(8000) }))
      .max(50)
      .optional(),
    proposal: IntentProposal.nullable(),
    confirmed: z.array(confirmedRequirement).max(100),
    manual: z.string().max(500),
    answers: z.record(z.string(), z.string().max(8000)),
  })
  .refine(
    (v) =>
      v.proposal === null ||
      v.proposal.suggestions.every(
        (s) => s.requirement.origin === "inferred" && s.requirement.importance === "unresolved",
      ),
    "Unconfirmed suggestions must remain unresolved",
  );

export const ComparisonResult = z
  .object({
    source: CandidateSource,
    state: z.enum(["pending", "done", "failed", "cancelled"]),
    comparison: CandidateComparison.optional(),
  })
  .refine(
    (r) =>
      r.state === "done" ? r.comparison?.source.versionId === r.source.versionId : !r.comparison,
    "Comparison result state mismatch",
  );
export type ComparisonResult = z.infer<typeof ComparisonResult>;

const StoredComparison = z
  .object({
    sources: z.array(CandidateSource).max(1000),
    selected: z.array(z.string()).max(SOURCE_BATCH_LIMIT),
    results: z.array(ComparisonResult).max(SOURCE_BATCH_LIMIT),
    evaluatedRequirements: z.array(confirmedRequirement).max(12),
    opportunity: StoredOpportunityCheckpoint.optional(),
    opportunityAssessment: AssessmentWorkspace.optional(),
  })
  .superRefine((v, ctx) => {
    if (
      v.opportunityAssessment &&
      (!v.opportunity || !validWorkspace(v.opportunity, v.opportunityAssessment))
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Saved assessment does not match opportunity groups or reviews",
      });
    }
    const ids = v.results.map((r) => r.source.versionId);
    if (
      new Set(ids).size !== ids.length ||
      v.results.some(
        (r) =>
          r.comparison &&
          JSON.stringify(r.comparison.assessments.map((a) => a.requirement)) !==
            JSON.stringify(v.evaluatedRequirements),
      )
    ) {
      ctx.addIssue({ code: "custom", message: "Saved result conditions or sources mismatch" });
    }
  });
export const ComparisonCheckpoint = StoredComparison.safeExtend({
  opportunity: OpportunityCheckpoint.optional(),
});
// Save discovery metadata only on the explicit save action. Never repeat
// a provider request or store a second copy of an acquired full document.
export const DiscoveryCheckpoint = z
  .object({
    results: z.array(
      z.object({
        rank: z.number(),
        providerResultId: z.string(),
        url: z.string(),
        title: z.string().nullable(),
        publishedAt: z.string().nullable(),
        author: z.string().nullable(),
        providerScore: z.number().nullable(),
        highlights: z.array(z.string()),
        matchedQueries: z.array(z.string()),
        providerRanks: z.array(z.number()),
      }),
    ),
    selected: z.array(z.string()).max(WEB_CAPTURE_LIMIT),
    meta: z
      .object({
        lastSearch: z
          .object({ query: z.string().min(2).max(4000), limit: discoveryLimit })
          .optional(),
        provider: z.string(),
        searchTimeMs: z.number(),
        warnings: z.array(z.string()),
        notices: z.array(z.string()),
        strategy: z.enum(["model-expanded", "direct", "direct-fallback"]),
        queries: z.array(z.object({ query: z.string(), purpose: z.string() })),
        costUsd: z.number().nullable(),
      })
      .nullable(),
    acquired: z.array(
      z.object({
        title: z.string(),
        url: z.string(),
        status: z.enum(["done", "extraction-failed"]),
        source: z.object({
          sourceVersionId: CandidateSource.shape.versionId,
          sourceId: z.string(),
          title: z.string(),
          url: z.url({ protocol: /^https$/ }),
          contentCharacters: z.int().nonnegative(),
          acquiredAt: CandidateSource.shape.acquiredAt,
          reportedPublishedAt: z.string().nullable(),
          captureMethod: z.enum([
            "provider-extracted",
            "direct-http",
            "browser-rendered",
            "unknown",
          ]),
          stored: z.boolean(),
        }),
      }),
    ),
  })
  .refine(
    (d) => d.selected.every((url) => d.results.some((c) => c.url === url)),
    "Unknown selected discovery result",
  );
export type DiscoveryCheckpoint = z.infer<typeof DiscoveryCheckpoint>;

const StoredWorkspace = z.object({
  format: z.literal("campus-lumen-workspace-v1"),
  savedAt: z.iso.datetime({ offset: true }),
  requirement: RequirementCheckpoint,
  comparison: StoredComparison,
  discovery: DiscoveryCheckpoint.optional(),
});
export const WorkspaceCheckpoint = StoredWorkspace.extend({ comparison: ComparisonCheckpoint });
export type RequirementCheckpoint = z.infer<typeof RequirementCheckpoint>;
export type ComparisonCheckpoint = z.infer<typeof ComparisonCheckpoint>;
export type WorkspaceCheckpoint = z.infer<typeof WorkspaceCheckpoint>;
export const CHECKPOINT_KEY = "campus-lumen.workspace.v1";

/** Restoring a checkpoint cannot resurrect an in-flight HTTP request. */
export function restoreCheckpoint(
  raw: unknown,
): WorkspaceCheckpoint & { opportunityReviewChanged?: boolean } {
  // First validate the original associations, including all saved results.
  // Only a change in edition or column rules is eligible for recovery.
  const value = StoredWorkspace.parse(raw);
  const previous = value.comparison.opportunity;
  const opportunity = previous && reconcileStoredOpportunity(previous);
  const changed = opportunity !== previous;
  if (opportunity && changed) {
    value.comparison.opportunity = opportunity;
    if (value.comparison.opportunityAssessment)
      value.comparison.opportunityAssessment = reconcileWorkspace(
        opportunity,
        value.comparison.opportunityAssessment,
      );
  }
  const state = value.comparison.opportunityAssessment;
  if (state?.run) state.run = interruptRun(state.run);
  return {
    ...value,
    ...(changed ? { opportunityReviewChanged: true } : {}),
    comparison: {
      ...value.comparison,
      results: value.comparison.results.map((r) =>
        r.state === "pending" ? { ...r, state: "cancelled" as const } : r,
      ),
    },
  };
}

export function createCheckpoint(
  requirement: RequirementCheckpoint,
  comparison: ComparisonCheckpoint,
  now = new Date().toISOString(),
  discovery?: DiscoveryCheckpoint,
) {
  return restoreCheckpoint(
    WorkspaceCheckpoint.parse({
      format: "campus-lumen-workspace-v1",
      savedAt: now,
      requirement,
      comparison,
      discovery,
    }),
  );
}
