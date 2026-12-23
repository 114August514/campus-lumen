import { useEffect, useRef } from "react";
import { Box, Button, IconButton, Stack, Tab, Tabs, Tooltip } from "@mui/material";
import CloseRounded from "@mui/icons-material/CloseRounded";
import { WorkspaceControls, type SavedCheckpoint } from "./WorkspaceControls";
import { BriefLibrary } from "../features/briefs/BriefLibrary";
import type { BriefWorkspace } from "../features/briefs/useBrief";
import { LocalSources, type SelectedSource } from "../features/sources/SourceAnalysis";
import { ComparisonPanel } from "../features/comparison/ComparisonPanel";
import type { ComparisonWorkspace } from "../features/comparison/useComparison";
import {
  RequirementPanel,
  type RequirementWorkspace,
} from "../features/conversation/RequirementWorkspace";
import type { DiscoveryCheckpoint } from "../domain/workspace-checkpoint";

const names = { sources: "来源", requirements: "需求", comparison: "比较", artifacts: "成果" };
export type ContextTab = keyof typeof names;
const tabs = Object.keys(names) as ContextTab[];

export function ContextPanel({
  onCompareReading,
  onDirect,
  onInfo,
  onClose,
  onRead,
  onSelect,
  tab,
  onTabChange,
  searching,
  discovery,
  requirements,
  comparison,
  onRestoreWorkspace,
  brief,
  onSearchTask,
}: {
  onCompareReading: () => void;
  onDirect: () => void;
  onInfo: () => void;
  onClose: () => void;
  onRead: (ids?: string[]) => void;
  onSelect: (source: SelectedSource) => void;
  tab: ContextTab;
  onTabChange: (tab: ContextTab) => void;
  searching: boolean;
  discovery: DiscoveryCheckpoint;
  requirements: RequirementWorkspace;
  comparison: ComparisonWorkspace;
  brief: BriefWorkspace;
  onRestoreWorkspace: (saved: SavedCheckpoint) => void;
  onSearchTask: () => void;
}) {
  const header = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      header.current
        ?.querySelector<HTMLElement>('[aria-selected="true"]')
        ?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <Box className="source-panel">
      <Stack ref={header} className="workspace-tabs" direction="row">
        <Tabs
          variant="fullWidth"
          className="context-tabs"
          sx={{ flex: 1, minWidth: 0 }}
          aria-label="工作区面板"
          value={tab}
          onChange={(_, v: ContextTab) => onTabChange(v)}
        >
          {tabs.map((t) => (
            <Tab key={t} id={"tab-" + t} aria-controls={"pane-" + t} label={names[t]} value={t} />
          ))}
        </Tabs>
        <WorkspaceControls
          projectId={brief.projectId}
          requirements={requirements}
          comparison={comparison}
          onRestore={onRestoreWorkspace}
          discovery={discovery}
          onInfo={onInfo}
        />
        <Tooltip title="关闭工作区" enterDelay={450} disableFocusListener>
          <IconButton size="small" onClick={onClose} aria-label="关闭工作区">
            <CloseRounded />
          </IconButton>
        </Tooltip>
      </Stack>
      {tabs.map((t) => (
        <Box
          className="pane-body"
          role="tabpanel"
          key={t}
          id={"pane-" + t}
          tabIndex={0}
          aria-labelledby={"tab-" + t}
          hidden={t !== tab}
        >
          {t === tab && t === "sources" && (
            <LocalSources
              workspace={comparison}
              onRead={onRead}
              onSelect={onSelect}
              onSearch={onSearchTask}
            />
          )}
          {t === tab && t === "requirements" && (
            <>
              <RequirementPanel workspace={requirements} />
              {!!requirements.pending.length && (
                <Button size="small" disabled={requirements.loading} onClick={onDirect}>
                  直接回答
                </Button>
              )}
              {!requirements.editing && requirements.text.trim().length >= 2 && (
                <Button
                  fullWidth
                  className="pane-action"
                  variant="outlined"
                  disabled={requirements.loading || searching}
                  onClick={onSearchTask}
                >
                  预览检索内容
                </Button>
              )}
            </>
          )}
          {t === tab && t === "comparison" && (
            <ComparisonPanel
              onCompareReading={onCompareReading}
              workspace={comparison}
              requirements={requirements.confirmed}
              onConditions={() => onTabChange("requirements")}
            />
          )}
          {t === tab && t === "artifacts" && (
            <BriefLibrary
              w={brief}
              onRead={() => onRead()}
              onCompare={() => onTabChange("comparison")}
            />
          )}
        </Box>
      ))}
    </Box>
  );
}
