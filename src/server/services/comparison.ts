import { sameRequirement } from "../../domain/semantic-assessment";
import {
  CandidateComparison,
  detectComparisonWarnings,
  groundAssessments,
  type CandidateSource,
  type ComparisonRequest,
} from "../../domain/comparison";
import { COMPARISON_TEXT_LIMIT, type CandidateAnalyzer } from "../../ai/comparison";
import { verifiesEvidence } from "../../domain/evidence";
import { verifiesCapture, type Capture } from "../../domain/acquisition";

export function candidateSource(capture: Capture): CandidateSource {
  return {
    versionId: capture.version.id,
    title: capture.source.title,
    url: capture.version.origin,
    acquiredAt: capture.version.acquiredAt,
  };
}

export class MissingAnalyzer extends Error {}

export async function compareSnapshot(
  capture: Capture,
  request: ComparisonRequest,
  analyzer?: CandidateAnalyzer,
  signal?: AbortSignal,
  previous?: CandidateComparison,
) {
  if (!verifiesCapture(capture) || capture.version.id !== request.versionId)
    throw new Error("Invalid public snapshot");
  const version = capture.version;
  const processed = Math.min(version.content.length, COMPARISON_TEXT_LIMIT);
  const prior = previous && CandidateComparison.parse(previous);
  const retained =
    prior?.source.versionId === version.id
      ? prior.assessments.filter(
          (row) =>
            row.interpretation &&
            row.evidence.every((e) => e.end <= processed && verifiesEvidence(e, version)) &&
            request.requirements.some((r) => sameRequirement(r, row.requirement)),
        )
      : [];
  const requirements = request.requirements.filter(
    (r) => r.importance !== "unresolved" && !retained.some((a) => a.requirement.id === r.id),
  );
  let draft: unknown = { assessments: [] };
  let modelStatus: CandidateComparison["modelStatus"] = "complete";
  if (requirements.length) {
    try {
      if (!analyzer) throw new MissingAnalyzer();
      draft = await analyzer(version, requirements, signal);
      signal?.throwIfAborted();
    } catch (error) {
      if (signal?.aborted || !retained.length) throw error;
      modelStatus = "unavailable";
    }
  }
  const assessments = groundAssessments(version, request.requirements, draft, processed).map(
    (row) => retained.find((a) => a.requirement.id === row.requirement.id) ?? row,
  );
  return CandidateComparison.parse({
    source: candidateSource(capture),
    textCoverage: processed < version.content.length ? "partial" : "full",
    assessments,
    warnings: detectComparisonWarnings(assessments),
    modelStatus,
  });
}
