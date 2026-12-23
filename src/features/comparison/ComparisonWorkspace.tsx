import { useEffect, useState } from "react";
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
import { type CandidateSource } from "../../domain/comparison";
import type { Requirement } from "../../domain/evidence";
import { shouldRetry, type ComparisonWorkspace } from "./useComparison";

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
