import {
  sameRequirement,
  supportedStatus,
  unsupportedReason,
} from "../../domain/semantic-assessment";
import type { ScopeReceipts } from "../scope-receipts";
import { verifiesCapture, type Capture } from "../../domain/acquisition";
import { verifiesEvidence } from "../../domain/evidence";
import type { OpportunityAssessor, AssessmentInput } from "../../ai/opportunity-assessment";
import { OPPORTUNITY_TEXT_LIMIT } from "../../domain/opportunities";
import { groundTableRow, opportunityTable } from "../../domain/opportunity-table";
import { lineBounds, PROSE_FIELD_LIMIT } from "../../domain/opportunity-evidence";
import { candidateSource } from "./comparison";
import {
  Citation,
  evidenceOf,
  OpportunityAssessment,
  DraftEnvelope,
  ScopedDraft,
  validCitations,
  type AssessmentTarget,
  type OpportunityAssessmentRequest,
  type ScopedRow,
} from "../../domain/opportunity-assessment";

export class InvalidAssessmentScope extends Error {}
export class MissingAssessor extends Error {}

/** Rebuild structured rows from the server's snapshot. A client cannot
 * bypass row isolation by relabelling a table as reviewed prose. */
export function verifiesTarget(capture: Capture, target: AssessmentTarget) {
  const { version } = capture;
  const { scope, title } = target;
  if (!verifiesCapture(capture) || !verifiesEvidence(title, version)) return false;
  const table = opportunityTable(version.content);
  if (table) {
    const row = table.rows.find((r) => r.start === scope.start);
    const member = row && groundTableRow(row, version, candidateSource(capture));
    if (
      !member?.scope ||
      member.scope.rejectedCount ||
      member.kind !== target.kind ||
      scope.origin !== "table-row" ||
      scope.end !== member.scope.end ||
      scope.rejectedCount !== 0
    )
      return false;
    const original = { ...member, scope: member.scope, proseReviewed: false };
    return Citation.options.every((key) => {
      const a = evidenceOf(target, key),
        b = evidenceOf(original, key);
      return !a || !b
        ? a === b
        : a.start === b.start &&
            a.end === b.end &&
            a.quote === b.quote &&
            a.sourceVersionId === b.sourceVersionId;
    });
  }
  if (
    scope.origin !== "prose" ||
    !target.proseReviewed ||
    title.quote.length > 240 ||
    scope.end - scope.start > OPPORTUNITY_TEXT_LIMIT
  )
    return false;
  const fields = Object.values(scope.fields);
  if (!fields.every((e) => e.quote.length <= PROSE_FIELD_LIMIT && verifiesEvidence(e, version)))
    return false;
  if (target.kind === "position") {
    const line = lineBounds(version.content, title, 0, version.content.length);
    if (title.quote.includes("\n") || scope.start < line.start || scope.end > line.end)
      return false;
  }
  return (
    scope.start === Math.min(title.start, ...fields.map((e) => e.start)) &&
    scope.end === Math.max(title.end, ...fields.map((e) => e.end))
  );
}

function excerpts(target: AssessmentTarget): AssessmentInput["evidence"] {
  const evidence: AssessmentInput["evidence"] = {};
  for (const key of Citation.options) {
    const span = evidenceOf(target, key);
    if (span) evidence[key] = span.quote;
  }
  return evidence;
}

function groundRow(
  target: AssessmentTarget,
  condition: OpportunityAssessmentRequest["requirements"][number],
  items: unknown[],
): ScopedRow {
  const requirementId = condition.id;
  const missing: ScopedRow = {
    requirementId,
    status: "unknown",
    basis: "unknown",
    citations: [],
    reason: "缺少唯一、可定位的评估依据，需核实。",
  };
  const matching = items.filter(
    (item) =>
      item &&
      typeof item === "object" &&
      "requirementId" in item &&
      item.requirementId === requirementId,
  );
  if (matching.length !== 1) return missing;
  const parsed = ScopedDraft.safeParse(matching[0]);
  if (!parsed.success || !validCitations(target, parsed.data)) return missing;
  const draft = parsed.data;
  const status = supportedStatus(
    draft.status,
    draft.interpretation,
    condition.description,
    draft.citations.map((key) => evidenceOf(target, key)!.quote),
  );
  if (status !== draft.status) {
    const uncertain =
      draft.interpretation.relation === "insufficient" ||
      draft.interpretation.applicability !== "applies";
    return {
      ...draft,
      status,
      basis: uncertain ? "guardrail" : "unknown",
      reason: unsupportedReason,
    };
  }
  // Keep the existing warning channel, with the model interpretation
  // attached so the UI can distinguish this from a verified fact.
  return {
    ...draft,
    basis: draft.interpretation.concern && status !== "met" ? "guardrail" : "model",
  };
}

/** Previously validated decisions may be supplied by a trusted local replay.
 * Never accept them from an HTTP request or for a different evidence set. */
function retainedRows(request: OpportunityAssessmentRequest, prior?: OpportunityAssessment) {
  if (!prior || JSON.stringify(prior.request.target) !== JSON.stringify(request.target)) return [];
  return prior.rows.filter(
    (row, i) =>
      row.basis !== "unknown" &&
      row.interpretation &&
      request.requirements.some((r) => sameRequirement(r, prior.request.requirements[i]!)),
  );
}

export async function assessOpportunity(
  capture: Capture,
  request: OpportunityAssessmentRequest,
  assessor?: OpportunityAssessor,
  signal?: AbortSignal,
  receipts?: ScopeReceipts,
  prior?: OpportunityAssessment,
): Promise<OpportunityAssessment> {
  signal?.throwIfAborted();
  if (
    !verifiesTarget(capture, request.target) ||
    (request.target.scope.origin === "prose" && !(await receipts?.has(request.target)))
  )
    throw new InvalidAssessmentScope();
  const retained = retainedRows(request, prior && OpportunityAssessment.parse(prior));
  const requirements = request.requirements.filter(
    (r) => !retained.some((row) => row.requirementId === r.id),
  );
  if (!assessor && !retained.length) throw new MissingAssessor();
  let items: unknown[] = [];
  let modelStatus: OpportunityAssessment["modelStatus"] = requirements.length
    ? "complete"
    : "not-needed";
  if (requirements.length) {
    try {
      if (!assessor) throw new MissingAssessor();
      const output = await assessor({ requirements, evidence: excerpts(request.target) }, signal);
      signal?.throwIfAborted();
      items = DraftEnvelope.parse(output).assessments;
    } catch (error) {
      if (signal?.aborted) throw error;
      modelStatus = "unavailable";
    }
  }
  const rows = request.requirements.map(
    (condition) =>
      retained.find((r) => r.requirementId === condition.id) ??
      groundRow(request.target, condition, items),
  );
  if (modelStatus === "complete" && rows.some((r) => r.basis === "unknown"))
    modelStatus = "partial";
  return OpportunityAssessment.parse({ request, modelStatus, rows });
}
