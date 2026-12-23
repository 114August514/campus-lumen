import { inTrial } from "../../session";
import { useMemo, useState } from "react";
import { Alert, Box, Button, Dialog, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import EditOutlined from "@mui/icons-material/EditOutlined";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import { BriefLayout, type BriefPane } from "./BriefLayout";
import { BriefQuestions } from "./BriefQuestions";
import {
  contextScope,
  followUpSelection,
  briefSources,
  briefType,
  type Brief,
} from "../../domain/brief";
import { downloadBrief } from "../../domain/brief-file";
import type { BriefWorkspace } from "./useBrief";
import type { CandidateSource } from "../../domain/comparison";
import type { Evidence } from "../../domain/evidence";
import { BriefSources } from "./BriefSources";
import { ReadingContent } from "./ReadingContent";
type Open = (source: CandidateSource, evidence?: Evidence) => void;
export function BriefReader({
  brief,
  w,
  onOpen,
  onAdjust,
  onSearch,
  onMethod,
}: {
  onMethod?: () => void;
  onSearch: (query: string) => void;
  brief: Brief;
  w: BriefWorkspace;
  onOpen: Open;
  onAdjust: () => void;
}) {
  const [wide, setWide] = useState(false);
  const [pane, setPane] = useState<BriefPane>("brief");
  const sources = useMemo(() => briefSources(brief), [brief]);
  const { contexts, missing } = followUpSelection(brief, sources);
  const selected = contexts.map((c) => c.number);
  function toggleSource(n: number) {
    const next = sources.flatMap((s) =>
      s.context && (s.number === n) !== selected.includes(s.number) ? [s.context] : [],
    );
    w.selectScope(contextScope(next));
  }
  function locate(id: string) {
    for (const s of sources) {
      const quote = s.quotes.find((q) => q.id === id);
      if (quote) return onOpen(s.member.source, quote.evidence);
    }
  }
  const close = () => w.setOpen(false);
  const localOnly =
    !!brief.reading?.files ||
    (!!brief.reading?.campus && !(inTrial && brief.reading.processing === "model-assisted"));
  return (
    <Dialog fullScreen open onClose={close} aria-labelledby="brief-heading">
      <BriefLayout
        local={localOnly}
        reading={!!brief.reading}
        wide={wide}
        pane={pane}
        setPane={setPane}
        toolbar={
          <>
            <Stack direction="row" sx={{ alignItems: "center", gap: { xs: 0.25, sm: 1 } }}>
              <Tooltip title="返回任务">
                <IconButton aria-label="返回任务" onClick={close}>
                  <ArrowBackRounded fontSize="small" />
                </IconButton>
              </Tooltip>
              <Typography id="brief-heading" variant="subtitle1" component="h2" sx={{ flex: 1 }}>
                {briefType(brief)}
              </Typography>
              <Typography
                role="status"
                variant="caption"
                sx={{
                  color: w.dirty ? "text.secondary" : "success.main",
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                }}
              >
                {w.dirty ? "未保存" : "已存本机"}
              </Typography>
              <Tooltip title={brief.reading ? "修改问题和来源" : "调整需求"}>
                <IconButton
                  aria-label={brief.reading ? "修改问题和来源" : "调整需求"}
                  onClick={() => {
                    close();
                    onAdjust();
                  }}
                >
                  <EditOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="下载 Markdown 文件">
                <IconButton
                  aria-label={brief.reading ? "下载成果" : "下载简报"}
                  onClick={() => downloadBrief(brief)}
                >
                  <DownloadRounded fontSize="small" />
                </IconButton>
              </Tooltip>
              <Button
                variant="contained"
                size="small"
                sx={{ minWidth: 64 }}
                aria-label={brief.reading ? "保存成果" : "保存简报"}
                onClick={w.save}
                disabled={!w.dirty}
              >
                {w.dirty ? "保存" : "已保存"}
              </Button>
            </Stack>
            {!localOnly && missing && (
              <Alert severity="warning">部分来源无法恢复，请重新勾选追问范围。</Alert>
            )}
            {w.error && <Alert severity="warning">{w.error}</Alert>}
          </>
        }
        panels={{
          sources: (
            <BriefSources
              local={localOnly}
              sources={sources}
              selected={selected}
              onOpen={onOpen}
              toggle={toggleSource}
            />
          ),
          brief: (
            <>
              <ReadingContent
                brief={brief}
                sources={sources}
                update={w.update}
                onOpen={onOpen}
                wide={wide}
                toggle={() => {
                  setPane("brief");
                  setWide(!wide);
                }}
                locate={locate}
                search={(query) => {
                  close();
                  onSearch(query);
                }}
              />
              {onMethod && !wide && (
                <Button size="small" onClick={onMethod}>
                  保存为工作流
                </Button>
              )}
            </>
          ),
          questions: localOnly ? (
            <Box sx={{ pt: 2, pb: 4 }}>
              <Button
                variant="outlined"
                color="inherit"
                onClick={() => {
                  close();
                  onAdjust();
                }}
              >
                {brief.reading?.files ? "继续查找项目文件" : "调整问题或分析所选资料"}
              </Button>
            </Box>
          ) : (
            <BriefQuestions
              brief={brief}
              fullScope={!missing && contexts.length === sources.filter((s) => s.context).length}
              contexts={missing ? [] : contexts}
              onQuote={locate}
              onAppend={w.appendTurn}
            />
          ),
        }}
      />
    </Dialog>
  );
}
