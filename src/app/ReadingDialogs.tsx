import { localFiles } from "../domain/project-files";
import { StudyDialog, type StudySelection } from "../features/sources/StudyDialog";
import { type Brief, briefSources } from "../domain/brief";
import { BriefReader } from "../features/briefs/BriefReader";
import type { SelectedSource } from "../features/sources/SourceAnalysis";
import type { ComparisonWorkspace } from "../features/comparison/useComparison";
import type { BriefWorkspace } from "../features/briefs/useBrief";

type ReaderProps = {
  brief: BriefWorkspace;
  comparison: ComparisonWorkspace;
  onSelect: (s: SelectedSource) => void;
  onSearch: (query: string) => void;
};

export function LibraryReader({
  brief,
  comparison,
  selection,
  onClose,
  onSelect,
  onSearch,
  onRead,
}: ReaderProps & {
  selection: StudySelection;
  onClose: () => void;
  onRead: (result: Brief) => void;
}) {
  return (
    <StudyDialog
      initial={selection}
      savedCampus={brief.library?.filter((b) => b.reading?.campus) ?? []}
      onSaved={(b) => {
        if (brief.show(b)) onClose();
      }}
      sources={comparison.sources}
      refreshing={comparison.refreshing}
      failed={!!comparison.error && !comparison.sources.length}
      onRefresh={() => void comparison.refresh()}
      onClose={onClose}
      onSearch={(query) => {
        onClose();
        onSearch(query);
      }}
      onPreview={(source) =>
        onSelect({
          kind: "local",
          preview: true,
          source: { ...source, kind: "public-discovery", characters: 0 },
        })
      }
      onReady={(result) => {
        if (!brief.show(result, true)) return;
        onClose();
        comparison.setSelected(briefSources(result).map((s) => s.member.source.versionId));
        onRead(result);
      }}
    />
  );
}

export function ActiveBrief({
  brief,
  comparison,
  projectId,
  onSelect,
  onMethod,
  onAdjust,
  onSearch,
}: ReaderProps & {
  projectId: string;
  onMethod: (b: Brief) => void;
  onAdjust: (b: Brief) => void;
}) {
  const active = brief.active;
  if (!brief.open || !active) return null;
  function closeComparison() {
    comparison.setOpen(false);
    comparison.opportunities.setOpen(false);
  }
  return (
    <BriefReader
      key={active.id}
      w={brief}
      brief={active}
      onMethod={() => onMethod(active)}
      onSearch={(query) => {
        closeComparison();
        onSearch(query);
      }}
      onAdjust={() => {
        closeComparison();
        onAdjust(active);
      }}
      onOpen={(source, evidence) => {
        const files = active.reading?.files;
        let fileText: string | undefined;
        // A local document can be reopened only from the same project's library.
        if (files)
          try {
            fileText = localFiles(projectId).find((f) => f.versionId === source.versionId)?.text;
          } catch {
            // The preview will report that this version is unavailable.
          }
        onSelect({
          kind: "local",
          preview: true,
          ...(fileText ? { fileText } : {}),
          source: {
            ...source,
            kind: files
              ? "project-file"
              : active.reading?.campus
                ? "campus-local"
                : "public-discovery",
            characters: 0,
          },
          ...(evidence ? { focusEvidence: evidence } : {}),
        });
      }}
    />
  );
}
