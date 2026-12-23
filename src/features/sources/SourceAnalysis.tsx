import { SOURCE_BATCH_LIMIT } from "../../domain/source-batch";
import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
  useMediaQuery,
  IconButton,
  Tooltip,
  Menu,
  MenuItem,
} from "@mui/material";
import type { SourceAnalysisResponse } from "../../server/services/source-analysis";
import type { SearchProviderResult } from "../../search/types";
import type { Requirement } from "../../domain/evidence";
import type { ComparisonWorkspace } from "../comparison/ComparisonWorkspace";
import type { CandidateSource } from "../../domain/comparison";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import {
  SelectableDocumentList,
  SelectableDocumentRow,
} from "../../components/SelectableDocumentRow";

type LocalSource = {
  versionId: string;
  title: string;
  url: string;
  kind: string;
  acquiredAt: string;
  characters: number;
};
export type SelectedSource =
  | {
      kind: "local";
      source: LocalSource;
      preview?: boolean;
      fileText?: string;
      analysis?: SourceAnalysisResponse;
      focusEvidence?: { start: number; end: number; quote: string };
    }
  | { kind: "search"; source: SearchProviderResult };

export function SourceRows({
  workspace: w,
  sources,
  onSelect,
  onRead,
  maxHeight,
}: {
  workspace: ComparisonWorkspace;
  sources: CandidateSource[];
  onSelect?: (source: SelectedSource) => void;
  onRead?: (id: string) => void;
  maxHeight?: string | number | undefined;
}) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; source: CandidateSource }>();
  const close = () => setMenu(undefined);
  const open = (source: CandidateSource, preview: boolean) => {
    close();
    onSelect?.({
      kind: "local",
      preview,
      source: { ...source, kind: "public-discovery", characters: 0 },
    });
  };
  return (
    <Box>
      {sources.length > 0 && (
        <SelectableDocumentList maxHeight={maxHeight}>
          {sources.map((source) => {
            const id = source.versionId;
            const checked = w.selected.includes(id);
            const title = source.title || source.url;
            const disabled =
              w.loading ||
              w.opportunities.busy ||
              (!checked && w.selected.length >= SOURCE_BATCH_LIMIT);
            return (
              <SelectableDocumentRow
                key={id}
                checked={checked}
                disabled={disabled}
                onToggle={() => w.toggle(id)}
                title={title}
                meta={new URL(source.url).hostname}
                date={source.acquiredAt.slice(0, 10)}
                onPreview={onSelect ? () => open(source, true) : undefined}
                actions={
                  onSelect && (
                    <IconButton
                      size="small"
                      aria-haspopup="menu"
                      aria-expanded={menu?.source === source}
                      aria-label={"更多操作 " + title}
                      onClick={(e) => setMenu({ anchor: e.currentTarget, source })}
                    >
                      <MoreHorizRounded />
                    </IconButton>
                  )
                }
              />
            );
          })}
        </SelectableDocumentList>
      )}
      {menu && (
        <Menu open anchorEl={menu.anchor} onClose={close}>
          <MenuItem onClick={() => open(menu.source, true)}>预览原文</MenuItem>
          <MenuItem
            onClick={() => {
              close();
              onRead?.(menu.source.versionId);
            }}
          >
            只问这份资料
          </MenuItem>
          <MenuItem onClick={() => open(menu.source, false)}>查看原文与分析</MenuItem>
          <MenuItem
            component="a"
            href={menu.source.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
          >
            访问原站
          </MenuItem>
        </Menu>
      )}
    </Box>
  );
}

export function LocalSources({
  workspace: w,
  onSelect,
  onRead,
  onSearch,
}: {
  workspace: ComparisonWorkspace;
  onSelect: (source: SelectedSource) => void;
  onRead: (ids?: string[]) => void;
  onSearch: () => void;
}) {
  const [all, setAll] = useState(!w.selected.length);
  const current = w.sources.filter((s) => w.selected.includes(s.versionId));
  const showAll = all || !current.length;
  return (
    <Stack spacing={1.75}>
      <Stack className="property-header" direction="row">
        <Typography variant="subtitle2" component="h2">
          本次使用 {current.length} 份
        </Typography>
        <Tooltip title="刷新资料库">
          <span>
            <IconButton
              aria-label="刷新资料库"
              size="small"
              disabled={w.refreshing || w.loading}
              onClick={() => void w.refresh()}
            >
              <RefreshRounded />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
      {w.refreshing && (
        <Typography variant="body2" role="status">
          正在读取资料库…
        </Typography>
      )}
      {w.error && (
        <Alert severity="warning" action={<Button onClick={() => void w.refresh()}>重试</Button>}>
          {w.error}
        </Alert>
      )}
      {!w.refreshing && !w.error && !w.sources.length && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          获取网页全文后，可以在这里选择资料。
        </Typography>
      )}
      {w.sources.length > 0 && (
        <Box>
          <Typography className="property-label">
            {showAll
              ? "资料库 " + w.sources.length + " 份，最多选 " + SOURCE_BATCH_LIMIT + " 份"
              : "已选来源"}
          </Typography>
          <SourceRows
            workspace={w}
            sources={showAll ? w.sources : current}
            onSelect={onSelect}
            onRead={(id) => onRead([id])}
            maxHeight={showAll && w.sources.length > 6 ? "min(52dvh, 420px)" : undefined}
          />
          {current.length > 0 && (
            <Button
              size="small"
              color="inherit"
              onClick={() => {
                if (!showAll) void w.refresh();
                setAll(!showAll);
              }}
            >
              {showAll ? "仅看已选" : "从资料库添加"}
            </Button>
          )}
        </Box>
      )}
      {current.length > 0 && (
        <Button variant="contained" onClick={() => onRead()}>
          问所选资料
        </Button>
      )}
      <Button variant={current.length ? "text" : "outlined"} onClick={onSearch}>
        搜索网页
      </Button>
    </Stack>
  );
}

export function SourceAnalysisDialog({
  selected,
  confirmedRequirements,
  onClose,
}: {
  selected: SelectedSource | null;
  confirmedRequirements: Requirement[];
  onClose: () => void;
}) {
  const compact = useMediaQuery("(max-width:599px)");
  const inspect = selected?.kind === "local" && !!(selected.preview || selected.focusEvidence);
  const [result, setResult] = useState<SourceAnalysisResponse | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [snapshotError, setSnapshotError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeEvidence, setActiveEvidence] = useState<{
    start: number;
    end: number;
    quote: string;
  } | null>(null);
  const [snapshotExpanded, setSnapshotExpanded] = useState(false);
  const activeQuoteRef = useRef<HTMLElement | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setResult(selected?.kind === "local" ? (selected.analysis ?? null) : null);
    setError("");
    setLoading(false);
    setSnapshot(null);
    setSnapshotError("");
    setActiveEvidence(selected?.kind === "local" ? (selected.focusEvidence ?? null) : null);
    setSnapshotExpanded(inspect);
    const controller = new AbortController();
    if (selected?.kind === "local" && selected.source.kind === "project-file") {
      if (selected.fileText) setSnapshot(selected.fileText);
      else setSnapshotError("此项目中已找不到原文件。已保存的摘录仍可阅读。");
    } else if (selected?.kind === "local") {
      void apiFetch(
        (selected.source.kind === "campus-local"
          ? "/api/campus/versions/"
          : "/api/sources/local/") + encodeURIComponent(selected.source.versionId),
        { signal: controller.signal },
      )
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const data = (await response.json()) as { content: string };
          if (typeof data.content !== "string") throw new Error();
          if (!controller.signal.aborted) setSnapshot(data.content);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSnapshotError("无法打开原文，请稍后重试。");
        });
    }
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [selected, inspect]);
  useEffect(() => {
    if (activeEvidence && snapshotExpanded)
      activeQuoteRef.current?.scrollIntoView({ block: "center" });
  }, [activeEvidence, snapshot, snapshotExpanded]);

  async function analyze() {
    if (!selected) return;
    const controller = new AbortController();
    active.current?.abort();
    active.current = controller;
    setLoading(true);
    setError("");
    try {
      const url =
        selected.kind === "local"
          ? "/api/sources/local/" + encodeURIComponent(selected.source.versionId) + "/analyze"
          : "/api/sources/analyze";
      const response = await apiFetch(url, {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          selected.kind === "search"
            ? {
                url: selected.source.url,
                title: (selected.source.title || selected.source.url).slice(0, 200),
                confirmedRequirements,
              }
            : { confirmedRequirements },
        ),
      });
      if (!response.ok)
        throw new Error(
          response.status === 503 ? "模型或资料服务尚未配置。" : "分析未完成，请重试。",
        );
      const data = (await response.json()) as SourceAnalysisResponse;
      if (!data.source || !Array.isArray(data.extraction?.proposals))
        throw new Error("分析结果格式异常。");
      if (!controller.signal.aborted) setResult(data);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "分析未完成。");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  function cancel() {
    active.current?.abort();
    setLoading(false);
  }
  return (
    <Dialog open={selected !== null} onClose={onClose} maxWidth="md" fullWidth fullScreen={compact}>
      <DialogTitle>{inspect ? "核对原文" : "来源分析"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} className="snapshot-frame">
          <Box>
            <Typography variant="h6">{selected?.source.title || selected?.source.url}</Typography>
            {selected && (
              <Stack
                direction="row"
                useFlexGap
                sx={{ alignItems: "center", gap: 1.5, flexWrap: "wrap", mt: 0.75 }}
              >
                {selected.kind === "local" && selected.source.kind === "project-file" ? (
                  <Typography variant="body2">本机文件</Typography>
                ) : (
                  <Typography
                    component="a"
                    variant="body2"
                    href={selected.source.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {new URL(selected.source.url).hostname}
                  </Typography>
                )}
                {selected.kind === "local" && (
                  <>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {selected.source.acquiredAt.slice(0, 10)} 获取
                    </Typography>
                    <Box component="details">
                      <Typography
                        component="summary"
                        variant="caption"
                        sx={{ color: "text.secondary" }}
                      >
                        快照版本
                      </Typography>
                      <Typography component="p" variant="caption" sx={{ overflowWrap: "anywhere" }}>
                        {selected.source.versionId}
                      </Typography>
                      {activeEvidence && (
                        <Typography component="p" variant="caption">
                          原文位置 {activeEvidence.start}–{activeEvidence.end}
                        </Typography>
                      )}
                    </Box>
                  </>
                )}
              </Stack>
            )}
          </Box>
          {inspect && snapshot === null && !snapshotError && (
            <Typography role="status">正在打开原文…</Typography>
          )}
          {snapshotError && <Alert severity="warning">{snapshotError}</Alert>}
          {activeEvidence &&
            snapshot !== null &&
            snapshot.slice(activeEvidence.start, activeEvidence.end) !== activeEvidence.quote && (
              <Alert severity="warning">引文与原文不符，请核对。</Alert>
            )}
          {snapshot !== null && (
            <Box>
              {!inspect && (
                <Button size="small" onClick={() => setSnapshotExpanded((value) => !value)}>
                  {snapshotExpanded ? "收起原文" : "查看原文"}
                </Button>
              )}
              {snapshotExpanded && (
                <Box
                  tabIndex={0}
                  aria-label="快照原文"
                  className="snapshot-page"
                  sx={{ maxHeight: inspect ? "58dvh" : 320 }}
                >
                  <Box
                    component="pre"
                    sx={{
                      m: 0,
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                      fontFamily: "var(--source-type)",
                      fontSize: "1rem",
                      lineHeight: 1.85,
                    }}
                  >
                    {activeEvidence &&
                    snapshot.slice(activeEvidence.start, activeEvidence.end) ===
                      activeEvidence.quote ? (
                      <>
                        {snapshot.slice(0, activeEvidence.start)}
                        <Box
                          component="mark"
                          ref={activeQuoteRef as React.Ref<HTMLSpanElement>}
                          sx={{
                            backgroundColor: "var(--highlight)",
                            color: "text.primary",
                            scrollMarginBlock: 32,
                          }}
                        >
                          {snapshot.slice(activeEvidence.start, activeEvidence.end)}
                        </Box>
                        {snapshot.slice(activeEvidence.end)}
                      </>
                    ) : (
                      snapshot
                    )}
                  </Box>
                </Box>
              )}
            </Box>
          )}
          {!inspect && (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              分析会把公开正文和已确认条件发给模型。
            </Typography>
          )}
          {loading && (
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <CircularProgress size={18} />
              <Typography>分析中…</Typography>
            </Stack>
          )}
          {error && <Alert severity="warning">{error}</Alert>}
          {result && (
            <>
              {selected?.kind === "search" && (
                <Typography variant="caption" color="text.secondary">
                  {result.source.acquiredAt.slice(0, 10)} 获取
                </Typography>
              )}
              {result.extraction.textCoverage === "partial" && (
                <Typography variant="body2" sx={{ color: "warning.main" }}>
                  已读前 {result.extraction.processedCharacters} 字符，共{" "}
                  {result.source.contentCharacters} 字符。
                </Typography>
              )}

              <Typography variant="subtitle1">
                模型提取（{result.extraction.proposals.length}）
              </Typography>
              {result.extraction.proposals.length === 0 && (
                <Typography>未找到可引用的内容。</Typography>
              )}
              {result.extraction.proposals.map((proposal) => (
                <Box key={proposal.id} sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
                  <Typography variant="body1">{proposal.statement}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {proposal.temporalHint ?? "未注明时间"}
                  </Typography>
                  {proposal.evidence.length ? (
                    proposal.evidence.map((e) => (
                      <Box
                        key={e.start + ":" + e.end}
                        sx={{
                          borderLeft: "3px solid",
                          borderColor: "primary.light",
                          pl: 1.5,
                          mt: 1,
                        }}
                      >
                        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                          {e.quote}
                        </Typography>
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ alignItems: "center", flexWrap: "wrap" }}
                        >
                          <Button
                            size="small"
                            disabled={snapshot === null}
                            onClick={() => {
                              if (snapshot?.slice(e.start, e.end) !== e.quote) {
                                setSnapshotError("未找到对应原文，请核对。");
                                return;
                              }
                              setActiveEvidence({ start: e.start, end: e.end, quote: e.quote });
                              setSnapshotExpanded(true);
                            }}
                          >
                            定位原文
                          </Button>
                        </Stack>
                      </Box>
                    ))
                  ) : (
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      未找到对应原文
                    </Typography>
                  )}
                </Box>
              ))}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          关闭
        </Button>
        {!inspect &&
          (loading ? (
            <Button onClick={cancel}>取消分析</Button>
          ) : (
            <Button variant="contained" onClick={analyze}>
              {result ? "重新分析" : "开始分析"}
            </Button>
          ))}
      </DialogActions>
    </Dialog>
  );
}
