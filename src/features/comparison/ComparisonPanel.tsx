import { SOURCE_BATCH_LIMIT } from "../../domain/source-batch";
import { SourceRows } from "../sources/SourceAnalysis";
import { useState } from "react";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import type { Requirement } from "../../domain/evidence";
import { shouldRetry, type ComparisonWorkspace } from "./useComparison";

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
