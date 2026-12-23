import { SOURCE_BATCH_LIMIT, addToSelection } from "../../domain/source-batch";
import { apiFetch } from "../../session";
import { SourceRows } from "../sources/SourceAnalysis";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from "@mui/material";
import WarningAmberRounded from "@mui/icons-material/WarningAmberRounded";
import { importanceLabels, statusColors, statusLabels } from "../../domain/brief";
import {
  recoverComparison,
  CandidateComparison,
  ComparisonRequest,
  ComparisonSources,
  type CandidateSource,
} from "../../domain/comparison";
import type { ComparisonCheckpoint, ComparisonResult } from "../../domain/workspace-checkpoint";
import type { Requirement } from "../../domain/evidence";
import { useOpportunityResolution } from "../opportunities/useOpportunityResolution";

type Result = ComparisonResult;
const shouldRetry = (r: Result) =>
  r.state !== "done" || r.comparison?.modelStatus === "unavailable";

export function useComparison() {
  const opportunities = useOpportunityResolution();
  const [sources, setSources] = useState<CandidateSource[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [evaluatedRequirements, setEvaluatedRequirements] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const active = useRef<AbortController | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      listRequest.current?.abort();
    },
    [],
  );
  function cancel() {
    active.current?.abort();
    setLoading(false);
    setResults((old) => old.map((r) => (r.state === "pending" ? { ...r, state: "cancelled" } : r)));
  }
  function reset() {
    opportunities.reset();
    cancel();
    listRequest.current?.abort();
    setRefreshing(false);
    setSources([]);
    setSelected([]);
    setResults([]);
    setEvaluatedRequirements([]);
    setError("");
    setOpen(false);
  }
  async function refresh(additions: string[] = []) {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setRefreshing(true);
    setError("");
    try {
      const response = await apiFetch("/api/comparison/sources", { signal: controller.signal });
      if (!response.ok) throw new Error();
      const data = ComparisonSources.parse(await response.json());
      if (!controller.signal.aborted) {
        setSources(data.sources);
        const available = new Set(data.sources.map((s) => s.versionId));
        setSelected((old) =>
          addToSelection(
            old.filter((id) => available.has(id)),
            additions.filter((id) => available.has(id)),
          ),
        );
      }
    } catch {
      if (!controller.signal.aborted) setError("无法读取候选资料。");
    } finally {
      if (!controller.signal.aborted) setRefreshing(false);
    }
  }
  function toggle(id: string) {
    setSelected((old) =>
      old.includes(id) ? old.filter((x) => x !== id) : addToSelection(old, [id]),
    );
  }
  async function run(requirements: Requirement[]) {
    const chosen = sources.filter((s) => selected.includes(s.versionId));
    if (
      !chosen.length ||
      !ComparisonRequest.safeParse({ versionId: chosen[0]!.versionId, requirements }).success
    ) {
      setError("请选择资料，并确认 1–12 项条件。");
      return;
    }
    await execute(
      chosen.map((source) => ({ source, state: "pending" })),
      requirements,
    );
  }
  async function resume(requirements: Requirement[]) {
    if (loading || JSON.stringify(requirements) !== JSON.stringify(evaluatedRequirements)) {
      setError("条件已变化，请重新比较。");
      return;
    }
    if (!results.some(shouldRetry)) return;
    await execute(
      results.map((r) => (!shouldRetry(r) ? r : { source: r.source, state: "pending" })),
      evaluatedRequirements,
    );
  }
  async function execute(initial: Result[], requirements: Requirement[]) {
    cancel();
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setLoading(true);
    setEvaluatedRequirements(requirements.map((r) => ({ ...r })));
    setResults(initial);
    setOpen(true);
    const queue = initial.filter((r) => r.state === "pending").map((r) => r.source);
    async function worker() {
      while (!controller.signal.aborted && queue.length) {
        const source = queue.shift()!;
        try {
          const response = await apiFetch("/api/comparison/assess", {
            method: "POST",
            headers: { "content-type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({ versionId: source.versionId, requirements }),
          });
          if (!response.ok) throw new Error();
          const comparison = CandidateComparison.parse(await response.json());
          if (
            comparison.source.versionId !== source.versionId ||
            JSON.stringify(comparison.assessments.map((r) => r.requirement)) !==
              JSON.stringify(requirements)
          )
            throw new Error("Mismatched evaluation");
          if (!controller.signal.aborted)
            setResults((old) =>
              old.map((r) =>
                r.source.versionId === source.versionId ? { ...r, state: "done", comparison } : r,
              ),
            );
        } catch {
          if (controller.signal.aborted) return;
          const prior = results.find((r) => r.source.versionId === source.versionId)?.comparison;
          const saved = recoverComparison(prior, source, requirements);
          setResults((old) =>
            old.map((r) =>
              r.source.versionId !== source.versionId
                ? r
                : saved
                  ? { source, state: "done", comparison: saved }
                  : { source, state: "failed" },
            ),
          );
        }
      }
    }
    await Promise.all([worker(), worker()]);
    if (!controller.signal.aborted) setLoading(false);
  }
  function exportResult() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: "campus-lumen-comparison-v1",
            generatedAt: new Date().toISOString(),
            note: "Provisional source-based assessments, not verified eligibility decisions. No candidates excluded.",
            requirements: evaluatedRequirements,
            results,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "campus-lumen-comparison.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function checkpoint(): ComparisonCheckpoint {
    const opportunity = opportunities.checkpoint();
    const opportunityAssessment = opportunities.assessment.state;
    return {
      sources,
      selected,
      results,
      evaluatedRequirements,
      ...(opportunity ? { opportunity, opportunityAssessment } : {}),
    };
  }
  function restore(value: ComparisonCheckpoint) {
    opportunities.reset();
    cancel();
    listRequest.current?.abort();
    setRefreshing(false);
    setError("");
    setOpen(false);
    opportunities.restore(value.opportunity, value.opportunityAssessment);
    setSources(value.sources);
    setSelected(value.selected);
    setEvaluatedRequirements(value.evaluatedRequirements);
    setResults(
      value.results.map((r) => (r.state === "pending" ? { ...r, state: "cancelled" } : r)),
    );
  }
  return {
    opportunities,
    checkpoint,
    restore,
    resume,
    sources,
    selected,
    setSelected,
    results,
    evaluatedRequirements,
    loading,
    refreshing,
    error,
    open,
    setOpen,
    refresh,
    toggle,
    run,
    cancel,
    reset,
    exportResult,
  };
}
export type ComparisonWorkspace = ReturnType<typeof useComparison>;

export function ComparisonPanel({
  workspace: w,
  requirements,
  onConditions,
  onCompareReading,
}: {
  workspace: ComparisonWorkspace;
  requirements: Requirement[];
  onConditions: () => void;
  onCompareReading: () => void;
}) {
  const [picking, setPicking] = useState(!w.selected.length);
  const chosen = w.sources.filter((s) => w.selected.includes(s.versionId));
  const conditions = requirements.filter((r) => r.importance !== "unresolved");
  const disabled = w.loading || !chosen.length || !conditions.length || requirements.length > 12;
  const retry =
    w.results.some(shouldRetry) &&
    JSON.stringify(requirements) === JSON.stringify(w.evaluatedRequirements) &&
    w.selected.length === w.results.length &&
    w.results.every((r) => w.selected.includes(r.source.versionId));
  return (
    <Stack spacing={2}>
      <Box>
        <Stack className="property-header" direction="row">
          <Typography component="h2" variant="subtitle2">
            比较对象{chosen.length > 0 && `　${chosen.length} / ${SOURCE_BATCH_LIMIT}`}
          </Typography>
          <Button
            color="inherit"
            size="small"
            disabled={w.refreshing || w.loading}
            onClick={() => {
              if (!picking || !chosen.length) void w.refresh();
              setPicking(!picking || !chosen.length);
            }}
          >
            {picking ? (chosen.length ? "完成选择" : "刷新资料库") : "调整选择"}
          </Button>
        </Stack>
        {w.error && <Alert severity="warning">{w.error}</Alert>}
        {w.refreshing && (
          <Typography role="status" variant="body2">
            正在读取资料库…
          </Typography>
        )}
        {!w.refreshing && !w.sources.length && !w.error && (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            先从「来源」获取资料。
          </Typography>
        )}
        {picking || !chosen.length ? (
          <SourceRows
            workspace={w}
            sources={w.sources}
            maxHeight={w.sources.length > 5 ? "min(36dvh, 280px)" : undefined}
          />
        ) : (
          chosen.map((s) => (
            <Box className="context-value" key={s.versionId}>
              <span className="clamp-two" title={s.title}>
                {s.title}
              </span>
              <span className="row-hint">{new URL(s.url).hostname}</span>
            </Box>
          ))
        )}
      </Box>
      <Box>
        <Stack direction="row" className="property-header">
          <Typography className="property-label" component="h3">
            筛选条件　{conditions.length}
          </Typography>
          <Button color="inherit" size="small" onClick={onConditions}>
            {conditions.length ? "调整条件" : "确认条件"}
          </Button>
        </Stack>
        {conditions.map((c) => (
          <Typography key={c.id} className="condition-preview">
            {c.description}
          </Typography>
        ))}
      </Box>
      {requirements.length > 12 && <Alert severity="warning">最多比较 12 项条件，请先精简。</Alert>}
      <Button
        variant={conditions.length ? "outlined" : "contained"}
        disabled={w.loading}
        onClick={onCompareReading}
      >
        按问题生成对照表
      </Button>
      {!!conditions.length && (
        <Typography variant="caption" sx={{ color: "text.secondary" }}>
          比较会把所选正文和已确认条件发送给模型。
        </Typography>
      )}
      {w.loading ? (
        <Button onClick={w.cancel}>取消比较</Button>
      ) : retry ? (
        <Button variant="contained" onClick={() => w.resume(requirements)}>
          继续未完成评估
        </Button>
      ) : (
        !!conditions.length && (
          <Button variant="contained" disabled={disabled} onClick={() => w.run(requirements)}>
            开始候选比较
          </Button>
        )
      )}
      {w.results.length > 0 && <Button onClick={() => w.setOpen(true)}>查看最近比较</Button>}
      {!!chosen.length && (
        <Box sx={{ pt: 1.5, borderTop: 1, borderColor: "divider" }}>
          <Typography variant="body2">一份资料含多个项目？</Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            分开查看时，模型只读取所选资料。
          </Typography>
          <Stack direction="row" useFlexGap sx={{ mt: 1, gap: 1, flexWrap: "wrap" }}>
            <Button
              size="small"
              variant="outlined"
              disabled={w.loading || w.opportunities.busy}
              onClick={() => w.opportunities.run(w.selected)}
            >
              识别实际机会
            </Button>
            {(w.opportunities.result || w.opportunities.loading) && (
              <Button size="small" onClick={() => w.opportunities.setOpen(true)}>
                查看机会识别结果
              </Button>
            )}
          </Stack>
        </Box>
      )}
    </Stack>
  );
}

export function ComparisonDialog({
  workspace: w,
  requirements,
  onOpenSnapshot,
  onBrief,
  briefError,
}: {
  onBrief: (() => void) | undefined;
  briefError: string;
  workspace: ComparisonWorkspace;
  requirements: Requirement[];
  onOpenSnapshot: (
    source: CandidateSource,
    evidence: { start: number; end: number; quote: string },
  ) => void;
}) {
  const compact = useMediaQuery("(max-width:699px)");
  const stale = JSON.stringify(requirements) !== JSON.stringify(w.evaluatedRequirements);
  const [warningsOpen, setWarningsOpen] = useState(false);
  useEffect(() => {
    if (!w.open) setWarningsOpen(false);
  }, [w.open]);
  const allWarnings = w.results.flatMap((r) => [
    ...(r.comparison?.modelStatus === "unavailable"
      ? [
          {
            key: r.source.versionId + ":unavailable",
            source: r.source,
            message: "模型评估暂不可用，可重试。",
            evidence: [] as { start: number; end: number; quote: string }[],
          },
        ]
      : []),
    ...(r.comparison?.warnings.map((warning, idx) => ({
      key: r.source.versionId + ":" + warning.code + ":" + warning.requirementId + ":" + idx,
      source: r.source,
      message: warning.message,
      evidence: warning.evidence,
    })) ?? []),
  ]);
  return (
    <Dialog
      open={w.open}
      onClose={() => w.setOpen(false)}
      fullWidth
      maxWidth="lg"
      fullScreen={compact}
    >
      <DialogTitle>候选资料对比</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.75}>
          <Stack
            direction="row"
            useFlexGap
            sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}
          >
            <Typography variant="body2" color="text.secondary">
              按整份资料比较
            </Typography>
            {allWarnings.length > 0 && (
              <Button
                size="small"
                color="inherit"
                startIcon={<WarningAmberRounded fontSize="small" sx={{ color: "warning.main" }} />}
                aria-expanded={warningsOpen}
                onClick={() => setWarningsOpen((v) => !v)}
              >
                {warningsOpen ? "收起风险提示" : "查看 " + allWarnings.length + " 项风险提示"}
              </Button>
            )}
          </Stack>
          {stale && (
            <Alert severity="warning">条件已变化：此处展示上次评估时的条件。请重新比较。</Alert>
          )}
          {allWarnings.length > 0 && (
            <Collapse in={warningsOpen}>
              <Stack
                role="region"
                aria-label="风险提示"
                spacing={1.25}
                sx={{
                  px: 2,
                  py: 1.5,
                  bgcolor: "background.paper",
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ color: "warning.main" }}>
                  核验与风险提示（{allWarnings.length}）
                </Typography>
                {allWarnings.map((item) => (
                  <Box
                    key={item.key}
                    sx={{
                      pt: 1,
                      borderTop: 1,
                      borderColor: "divider",
                      "&:first-of-type": { borderTop: 0, pt: 0 },
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 600, display: "block" }}>
                      {item.source.title}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.25 }}>
                      {item.message}
                    </Typography>
                    {item.evidence.map((e) => (
                      <Stack
                        key={e.start + ":" + e.end}
                        direction="row"
                        useFlexGap
                        sx={{ alignItems: "center", flexWrap: "wrap", gap: 1, mt: 0.5 }}
                      >
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ maxWidth: "100%", overflowWrap: "anywhere" }}
                        >
                          {e.quote.slice(0, 120)}
                          {e.quote.length > 120 ? "…" : ""}
                        </Typography>
                        <Button size="small" onClick={() => onOpenSnapshot(item.source, e)}>
                          定位原文
                        </Button>
                      </Stack>
                    ))}
                  </Box>
                ))}
              </Stack>
            </Collapse>
          )}
          <TableContainer
            tabIndex={0}
            aria-label="横向滚动核对比较结果"
            sx={{
              maxHeight: compact ? "62dvh" : "58dvh",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
              overscrollBehavior: "contain",
            }}
          >
            <Table
              stickyHeader
              size="small"
              aria-label="候选资料对比表"
              sx={{
                minWidth: 150 + w.results.length * 240,
                "& .MuiTableCell-root": {
                  verticalAlign: "top",
                  overflowWrap: "anywhere",
                  py: 1.5,
                  px: 2,
                },
                "& .MuiTableCell-root:not(:last-of-type)": {
                  borderRight: 1,
                  borderColor: "divider",
                },
                "& .compare-dim": {
                  position: "sticky",
                  left: 0,
                  bgcolor: "background.paper",
                  zIndex: 1,
                  minWidth: 148,
                  maxWidth: 200,
                },
                "& thead .compare-dim": { bgcolor: "background.default", zIndex: 3 },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell className="compare-dim" scope="col">
                    筛选条件
                  </TableCell>
                  {w.results.map((r) => {
                    const warnCount =
                      (r.comparison?.warnings.length ?? 0) +
                      (r.comparison?.modelStatus === "unavailable" ? 1 : 0);
                    return (
                      <TableCell
                        key={r.source.versionId}
                        scope="col"
                        sx={{ minWidth: 230, maxWidth: 320, bgcolor: "background.default" }}
                      >
                        <Stack spacing={0.5}>
                          <Typography
                            variant="subtitle2"
                            className="clamp-two"
                            title={r.source.title}
                          >
                            {r.source.title}
                          </Typography>
                          <Stack
                            direction="row"
                            useFlexGap
                            sx={{ alignItems: "center", flexWrap: "wrap", gap: "4px 10px" }}
                          >
                            <Typography
                              component="a"
                              href={r.source.url}
                              title={r.source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              variant="caption"
                              sx={{ color: "primary.main" }}
                            >
                              {new URL(r.source.url).hostname}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              className="meta-date"
                            >
                              {r.source.acquiredAt.slice(0, 10)}
                            </Typography>
                          </Stack>
                          <Stack
                            direction="row"
                            useFlexGap
                            sx={{
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: "4px 10px",
                              pt: 0.25,
                            }}
                          >
                            {warnCount > 0 && (
                              <Button
                                size="small"
                                color="inherit"
                                onClick={() => setWarningsOpen(true)}
                                sx={{
                                  color: "text.secondary",
                                  minHeight: 24,
                                  minWidth: 0,
                                  px: 0,
                                  py: 0,
                                  fontSize: "0.8125rem",
                                  fontWeight: 500,
                                  gap: 0.4,
                                }}
                              >
                                <WarningAmberRounded sx={{ fontSize: 14, color: "warning.main" }} />
                                {warnCount + " 项提示"}
                              </Button>
                            )}
                            {r.comparison?.textCoverage === "partial" && (
                              <Typography variant="caption" color="text.secondary">
                                仅部分正文
                              </Typography>
                            )}
                            <Box component="details" sx={{ display: "inline-block" }}>
                              <Typography
                                component="summary"
                                variant="caption"
                                color="text.secondary"
                              >
                                版本
                              </Typography>
                              <Typography
                                variant="caption"
                                sx={{
                                  display: "block",
                                  overflowWrap: "anywhere",
                                  maxWidth: 240,
                                  fontFamily: "monospace",
                                }}
                              >
                                {r.source.versionId.slice(0, 16)}…
                              </Typography>
                            </Box>
                          </Stack>
                        </Stack>
                      </TableCell>
                    );
                  })}
                </TableRow>
              </TableHead>
              <TableBody>
                {w.evaluatedRequirements.map((req) => (
                  <TableRow key={req.id} hover>
                    <TableCell className="compare-dim" component="th" scope="row">
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {req.description}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mt: 0.25 }}
                      >
                        {importanceLabels[req.importance]}
                      </Typography>
                    </TableCell>
                    {w.results.map((r) => {
                      const row = r.comparison?.assessments.find(
                        (a) => a.requirement.id === req.id,
                      );
                      const cellWarnings =
                        r.comparison?.warnings.filter((warn) => warn.requirementId === req.id) ??
                        [];
                      return (
                        <TableCell key={r.source.versionId}>
                          {row ? (
                            <Stack spacing={0.75}>
                              <Stack
                                direction="row"
                                useFlexGap
                                sx={{ alignItems: "baseline", flexWrap: "wrap", gap: 1 }}
                              >
                                <Typography
                                  variant="subtitle2"
                                  sx={{ color: statusColors[row.status] }}
                                >
                                  {statusLabels[row.status]}
                                </Typography>
                                {cellWarnings.length > 0 && (
                                  <Button
                                    size="small"
                                    color="inherit"
                                    onClick={() => setWarningsOpen(true)}
                                    sx={{
                                      color: "text.secondary",
                                      minHeight: 24,
                                      minWidth: 0,
                                      px: 0,
                                      py: 0,
                                      fontSize: "0.8125rem",
                                      fontWeight: 400,
                                      "&:hover": {
                                        color: "warning.main",
                                        textDecoration: "underline",
                                        bgcolor: "transparent",
                                      },
                                    }}
                                  >
                                    · 含提示
                                  </Button>
                                )}
                              </Stack>
                              <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
                                {row.reason}
                              </Typography>
                              {row.evidence.length > 0 && (
                                <Box sx={{ mt: 0.25 }}>
                                  <Box>
                                    <Typography
                                      component="blockquote"
                                      className="excerpt"
                                      sx={{
                                        fontSize: "0.85rem !important",
                                        lineHeight: "1.6 !important",
                                        my: "4px !important",
                                      }}
                                    >
                                      {row.evidence[0]!.quote}
                                    </Typography>
                                    <Stack
                                      direction="row"
                                      spacing={1}
                                      sx={{ alignItems: "center", flexWrap: "wrap" }}
                                    >
                                      <Button
                                        size="small"
                                        sx={{
                                          minHeight: 26,
                                          py: 0.25,
                                          px: 0.75,
                                          fontSize: "0.8125rem",
                                        }}
                                        onClick={() => onOpenSnapshot(r.source, row.evidence[0]!)}
                                      >
                                        定位原文
                                      </Button>
                                    </Stack>
                                  </Box>
                                  {row.evidence.length > 1 && (
                                    <Box component="details" sx={{ mt: 0.5 }}>
                                      <Typography
                                        component="summary"
                                        variant="caption"
                                        sx={{ color: "primary.main", fontWeight: 500 }}
                                      >
                                        展开其余 {row.evidence.length - 1} 处依据
                                      </Typography>
                                      <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                                        {row.evidence.slice(1).map((e) => (
                                          <Box key={e.start + ":" + e.end}>
                                            <Typography
                                              component="blockquote"
                                              className="excerpt"
                                              sx={{
                                                fontSize: "0.85rem !important",
                                                lineHeight: "1.6 !important",
                                                my: "4px !important",
                                              }}
                                            >
                                              {e.quote}
                                            </Typography>
                                            <Stack
                                              direction="row"
                                              spacing={1}
                                              sx={{ alignItems: "center", flexWrap: "wrap" }}
                                            >
                                              <Button
                                                size="small"
                                                sx={{
                                                  minHeight: 26,
                                                  py: 0.25,
                                                  px: 0.75,
                                                  fontSize: "0.8125rem",
                                                }}
                                                onClick={() => onOpenSnapshot(r.source, e)}
                                              >
                                                定位原文
                                              </Button>
                                            </Stack>
                                          </Box>
                                        ))}
                                      </Stack>
                                    </Box>
                                  )}
                                </Box>
                              )}
                            </Stack>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              {r.state === "pending"
                                ? "评估中…"
                                : r.state === "cancelled"
                                  ? "已取消 · 未评估"
                                  : "评估失败 · 可重试"}
                            </Typography>
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="caption" color="text.secondary">
            导出的文件包含本次条件、引文位置和未完成项。
          </Typography>
        </Stack>
      </DialogContent>
      {briefError && <Alert severity="warning">{briefError}</Alert>}
      <DialogActions sx={{ flexWrap: "wrap" }}>
        <Button color="inherit" onClick={() => w.setOpen(false)}>
          关闭
        </Button>
        {w.loading && <Button onClick={w.cancel}>取消比较</Button>}
        {!w.loading && !stale && w.results.some(shouldRetry) && (
          <Button onClick={() => w.resume(requirements)}>
            仅重试未完成的 {w.results.filter(shouldRetry).length} 份
          </Button>
        )}
        <Button
          variant="outlined"
          color="inherit"
          disabled={w.loading || !w.results.some((r) => r.state === "done")}
          onClick={w.exportResult}
        >
          导出对比 JSON
        </Button>
        {onBrief && (
          <Button variant="contained" onClick={onBrief}>
            生成研究简报
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
