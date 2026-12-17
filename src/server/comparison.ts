import { CandidateComparison, detectComparisonWarnings, groundAssessments, type CandidateSource, type ComparisonRequest } from "../comparison";
import { COMPARISON_TEXT_LIMIT, type CandidateAnalyzer } from "../ai/comparison";
import { verifiesCapture, type Capture } from "../acquisition";

export function candidateSource(capture: Capture): CandidateSource {
  return { versionId: capture.version.id, title: capture.source.title, url: capture.version.origin, acquiredAt: capture.version.acquiredAt };
}

export async function compareSnapshot(capture: Capture, request: ComparisonRequest, analyzer: CandidateAnalyzer, signal?: AbortSignal) {
  if (!verifiesCapture(capture) || capture.version.id !== request.versionId) throw new Error("Invalid public snapshot");
  const version = capture.version;
  const processed = Math.min(version.content.length, COMPARISON_TEXT_LIMIT);
  const warnings = detectComparisonWarnings(version, request.requirements, processed);
  let draft: unknown = { assessments: [] };
  let modelStatus: "complete" | "unavailable" = "complete";
  if (request.requirements.some(r => r.importance !== "unresolved")) {
    try {
      draft = await analyzer(version, request.requirements, signal);
    } catch (error) {
      if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
      // Preserve deterministic, source-grounded warnings even when the model is unavailable.
      if (!warnings.length) throw error;
      modelStatus = "unavailable";
    }
  }
  return CandidateComparison.parse({
    source: candidateSource(capture), textCoverage: processed < version.content.length ? "partial" : "full",
    assessments: groundAssessments(version, request.requirements, draft, processed, warnings),
    warnings, modelStatus,
  });
}
