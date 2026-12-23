import { OpportunityDialog } from "../opportunities/OpportunityWorkspace";
import { ComparisonDialog } from "./ComparisonWorkspace";
import { type SelectedSource } from "../sources/SourceAnalysis";
import type { RequirementWorkspace } from "../conversation/useRequirementWorkspace";
import type { ComparisonWorkspace } from "./useComparison";
import type { BriefWorkspace } from "../briefs/useBrief";
import type { CandidateSource } from "../../domain/comparison";
import type { Evidence } from "../../domain/evidence";

export function ComparisonDialogs({
  brief,
  comparison,
  requirements,
  onSelect,
}: {
  brief: BriefWorkspace;
  comparison: ComparisonWorkspace;
  requirements: RequirementWorkspace;
  onSelect: (source: SelectedSource) => void;
}) {
  const openSnapshot = (
    source: CandidateSource,
    evidence: Pick<Evidence, "start" | "end" | "quote">,
  ) =>
    onSelect({
      kind: "local",
      source: {
        versionId: source.versionId,
        title: source.title,
        url: source.url,
        kind: "public-discovery",
        acquiredAt: source.acquiredAt,
        characters: 0,
      },
      focusEvidence: evidence,
    });
  return (
    <>
      <OpportunityDialog
        onBrief={brief.canOpportunity ? () => brief.create("opportunity") : undefined}
        briefError={brief.error}
        sources={comparison.sources}
        requirements={requirements.confirmed}
        workspace={comparison.opportunities}
        selected={comparison.selected}
        onOpenSnapshot={openSnapshot}
      />
      <ComparisonDialog
        onBrief={brief.canSource ? () => brief.create("source") : undefined}
        briefError={brief.error}
        workspace={comparison}
        requirements={requirements.confirmed}
        onOpenSnapshot={openSnapshot}
      />
    </>
  );
}
