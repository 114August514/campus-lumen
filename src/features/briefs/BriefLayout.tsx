import type { ReactNode } from "react";
import { Box, Tab, Tabs, useMediaQuery } from "@mui/material";

export type BriefPane = "sources" | "brief" | "questions";
type Props = {
  wide: boolean;
  pane: BriefPane;
  setPane: (value: BriefPane) => void;
  toolbar: ReactNode;
  panels: Record<BriefPane, ReactNode>;
  reading: boolean;
  local: boolean;
};

export function BriefLayout({ pane, setPane, toolbar, panels, wide, reading, local }: Props) {
  const compact = useMediaQuery("(max-width:1023px)");
  const names: Record<BriefPane, string> = {
    sources: "来源",
    brief: reading ? "正文" : "简报",
    questions: local ? "继续查找" : "追问",
  };
  const main = wide || !compact || pane !== "sources";
  return (
    <Box className={wide ? "reader reader-wide" : "reader"}>
      <Box component="header" className="reader-header">
        {toolbar}
      </Box>
      {compact && !wide && (
        <Tabs
          variant="fullWidth"
          value={pane}
          onChange={(_, v: BriefPane) => setPane(v)}
          aria-label="阅读面板"
          sx={{ minHeight: 42, borderBottom: 1, borderColor: "divider" }}
        >
          {Object.entries(names).map(([key, label]) => (
            <Tab key={key} value={key} label={label} />
          ))}
        </Tabs>
      )}
      <Box className="reader-body">
        <Box
          component="section"
          className="reader-sources"
          aria-label={names.sources}
          hidden={wide || (compact && pane !== "sources")}
        >
          {panels.sources}
        </Box>
        <Box className="reader-scroll" hidden={!main}>
          <Box
            component="section"
            className="reader-article"
            aria-label={names.brief}
            hidden={compact && pane !== "brief"}
          >
            {panels.brief}
          </Box>
          <Box
            component="section"
            className="reader-chat"
            aria-label={names.questions}
            hidden={wide || (compact && pane !== "questions")}
          >
            {panels.questions}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
