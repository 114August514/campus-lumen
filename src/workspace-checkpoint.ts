import { AssessmentWorkspace, interruptRun, reconcileWorkspace, validWorkspace } from "./opportunity-assessment";
import { z } from "zod";
import { Requirement } from "./domain";
import { IntentProposal } from "./requirements";
import { CandidateSource, CandidateComparison } from "./comparison";
import { OpportunityCheckpoint, reconcileStoredOpportunity, StoredOpportunityCheckpoint } from "./opportunities";

const confirmedRequirement = Requirement.refine(r => r.origin === "user");
export const RequirementCheckpoint = z.object({
  text: z.string().max(8000),
  proposal: IntentProposal.nullable(),
  confirmed: z.array(confirmedRequirement).max(100),
  manual: z.string().max(500),
  answers: z.record(z.string(), z.string().max(8000)),
}).refine(v => v.proposal === null || v.proposal.suggestions.every(s =>
  s.requirement.origin === "inferred" && s.requirement.importance === "unresolved"),
"Unconfirmed suggestions must remain unresolved");

export const ComparisonResult = z.object({
  source: CandidateSource,
  state: z.enum(["pending", "done", "failed", "cancelled"]),
  comparison: CandidateComparison.optional(),
}).refine(r => r.state === "done" ? r.comparison?.source.versionId === r.source.versionId : !r.comparison,
"Comparison result state mismatch");
export type ComparisonResult = z.infer<typeof ComparisonResult>;

const StoredComparison = z.object({
  sources: z.array(CandidateSource).max(1000),
  selected: z.array(z.string()).max(4),
  results: z.array(ComparisonResult).max(4),
  evaluatedRequirements: z.array(confirmedRequirement).max(12),
  opportunity: StoredOpportunityCheckpoint.optional(),
  opportunityAssessment: AssessmentWorkspace.optional(),
}).superRefine((v, ctx) => {
  if (v.opportunityAssessment && (!v.opportunity || !validWorkspace(v.opportunity,v.opportunityAssessment))) {
    ctx.addIssue({code:"custom",message:"Saved assessment does not match opportunity groups or reviews"});
  }
  const ids = v.results.map(r => r.source.versionId);
  if (new Set(ids).size !== ids.length || v.results.some(r => r.comparison &&
    JSON.stringify(r.comparison.assessments.map(a => a.requirement)) !== JSON.stringify(v.evaluatedRequirements))) {
    ctx.addIssue({code:"custom",message:"Saved result conditions or sources mismatch"});
  }
});
export const ComparisonCheckpoint = StoredComparison.safeExtend({opportunity:OpportunityCheckpoint.optional()});
const StoredWorkspace = z.object({
  format: z.literal("campus-lumen-workspace-v1"),
  savedAt: z.iso.datetime({offset:true}),
  requirement: RequirementCheckpoint,
  comparison: StoredComparison,
});
export const WorkspaceCheckpoint = StoredWorkspace.extend({comparison:ComparisonCheckpoint});
export type RequirementCheckpoint = z.infer<typeof RequirementCheckpoint>;
export type ComparisonCheckpoint = z.infer<typeof ComparisonCheckpoint>;
export type WorkspaceCheckpoint = z.infer<typeof WorkspaceCheckpoint>;
export const CHECKPOINT_KEY = "campus-lumen.workspace.v1";

/** Restoring a checkpoint cannot resurrect an in-flight HTTP request. */
export function restoreCheckpoint(raw: unknown): WorkspaceCheckpoint & {opportunityReviewChanged?:boolean} {
  // First validate the original associations, including all saved results.
  // Only a change in edition or column rules is eligible for recovery.
  const value = StoredWorkspace.parse(raw);
  const previous=value.comparison.opportunity;
  const opportunity=previous && reconcileStoredOpportunity(previous);
  const changed=opportunity!==previous;
  if (opportunity && changed) {
    value.comparison.opportunity=opportunity;
    if (value.comparison.opportunityAssessment)
      value.comparison.opportunityAssessment=reconcileWorkspace(opportunity,value.comparison.opportunityAssessment);
  }
  const state = value.comparison.opportunityAssessment;
  if (state?.run) state.run = interruptRun(state.run);
  return {...value, ...(changed?{opportunityReviewChanged:true}:{}), comparison: {...value.comparison, results: value.comparison.results.map(r =>
    r.state === "pending" ? {...r,state:"cancelled" as const} : r)}};
}

export function createCheckpoint(requirement: RequirementCheckpoint, comparison: ComparisonCheckpoint, now = new Date().toISOString()) {
  return restoreCheckpoint(WorkspaceCheckpoint.parse({format:"campus-lumen-workspace-v1",savedAt:now,requirement,comparison}));
}
