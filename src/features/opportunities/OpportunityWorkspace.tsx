import { confirmedConditions } from "../../domain/opportunity-assessment";
import { useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  deriveOpportunityCandidates,
  mentionKey,
  resolutionMentions,
  type OpportunityMention,
  type OpportunityResolution,
} from "../../domain/opportunities";
import { Field, fieldLabels } from "../../domain/opportunity-evidence";
import type { OpportunityWorkspace } from "./useOpportunityResolution";
import type { CandidateSource } from "../../domain/comparison";
import { OpportunityAssessmentPanel, SelectOpportunity } from "./OpportunityAssessmentPanel";
import type { Evidence, Requirement } from "../../domain/evidence";

type OpenSnapshot = (source: CandidateSource, evidence: Evidence) => void;
const labels = {
  program: "项目",
  position: "岗位",
  "standing-opportunity": "长期机会",
  competition: "竞赛",
  other: "其他",
} as const;

function CoverageLine({
  row,
  workspace: w,
}: {
  row: OpportunityResolution["sources"][number];
  workspace: OpportunityWorkspace;
}) {
  const coverage = row.coverage;
  return (
    <Box>
      <Typography variant="body2">{row.source.title}</Typography>
      <Typography variant="caption" color="text.secondary" component="div">
        {row.failure === "model-unconfigured"
          ? "模型不可用，未分析正文"
          : row.state === "failed"
            ? "识别失败"
            : row.state === "no-mentions"
              ? "未识别到明确机会"
              : row.mentionCount + " 条机会提及"}
        {coverage ? (
          <>
            {" "}
            ·{" "}
            {coverage.unit === "rows"
              ? "仅检查表格"
              : coverage.skipped
                ? "正文位置"
                : "已处理正文"}{" "}
            {coverage.through} / {coverage.total} {coverage.unit === "rows" ? "行" : "字符"}
            {coverage.skipped > 0 &&
              coverage.unit === "rows" &&
              " · " + coverage.skipped + " 行不完整或无法解析，已跳过"}
            {coverage.skipped > 0 &&
              coverage.unit === "characters" &&
              " · 其中 " + coverage.skipped + " 个字符因提取达到上限未能定位，仍需核对"}
          </>
        ) : row.textCoverage === "partial" ? (
          " · 仅分析部分正文"
        ) : (
          ""
        )}
        {row.unanchoredCount > 0 && " · " + row.unanchoredCount + " 条未能定位原文"}
        {row.limitReached && " · 达到本轮上限"}
      </Typography>
      {row.state === "failed" && (
        <Button size="small" disabled={w.busy} onClick={() => w.retry(row.source.versionId)}>
          仅重试此来源
        </Button>
      )}
      {coverage?.possiblyTruncated && (
        <Typography variant="caption" component="div" color="warning.main">
          这份资料可能不完整，请到原站核对其余岗位。
        </Typography>
      )}
      {coverage && coverage.through < coverage.total && (
        <Button
          size="small"
          disabled={w.busy}
          onClick={() => w.run([row.source.versionId], coverage.through)}
        >
          继续提取
        </Button>
      )}
    </Box>
  );
}

function MentionEvidence({
  mention: m,
  workspace: w,
  onOpenSnapshot,
  allowAlias,
}: {
  mention: OpportunityMention;
  workspace: OpportunityWorkspace;
  onOpenSnapshot: OpenSnapshot;
  allowAlias: boolean;
}) {
  const [expanded, setExpanded] = useState(!m.scope);
  const key = mentionKey(m);
  const scope = m.scope;
  const alias = w.value?.aliases?.find((keys) => keys.includes(key));
  const aliasNames =
    alias &&
    w.result &&
    resolutionMentions(w.result)
      .filter((other) => alias.includes(mentionKey(other)) && other !== m)
      .map((other) => other.title.quote);
  const quoted = (label: string, e?: Evidence | null) => (
    <Box key={label}>
      <Typography variant="body2" component="span">
        {label}：{e?.quote ?? "未知"}
      </Typography>
      {e && (
        <Button size="small" onClick={() => onOpenSnapshot(m.source, e)}>
          定位原文
        </Button>
      )}
    </Box>
  );
  return (
    <Stack spacing={0.5}>
      <Typography
        component="a"
        variant="body2"
        href={m.source.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {m.source.title}
      </Typography>
      {scope && (
        <Typography variant="caption" color="text.secondary">
          {scope.origin === "table-row" ? "同一表格行" : "正文引文，需核对归属"}
          {scope.fields.supervisor && " · 导师 " + scope.fields.supervisor.quote}
        </Typography>
      )}
      <Stack direction="row" useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
        {scope && (
          <Button size="small" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "收起证据" : "查看岗位证据"}
          </Button>
        )}
        {allowAlias && !alias && (
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                size="small"
                checked={w.aliasKeys.includes(key)}
                disabled={w.busy}
                onChange={() => w.selectAlias(key)}
              />
            }
            label="选中合并"
          />
        )}
      </Stack>
      {alias && (
        <Typography variant="body2">
          已确认同一机会：{aliasNames?.join("、")}
          <Button size="small" disabled={w.busy} onClick={() => w.unlink(key)}>
            取消合并
          </Button>
        </Typography>
      )}
      {expanded && (
        <>
          <Box component="details">
            <Typography component="summary" variant="caption" sx={{ color: "text.secondary" }}>
              {m.source.acquiredAt.slice(0, 10)} 获取 · 快照版本
            </Typography>
            <Typography variant="caption">{m.source.versionId}</Typography>
          </Box>
          {quoted("名称", m.title)}
          {quoted("组织", m.organizer)}
          {m.period && !scope?.fields.timing && quoted("期次", m.period)}
          {scope && (
            <>
              {Field.options.map((field) => quoted(fieldLabels[field], scope.fields[field]))}
              {scope.origin === "prose" && scope.rejectedCount > 0 && (
                <Alert severity="warning">
                  {scope.rejectedCount} 条提议无法确认位置或适用范围，保留未知。
                </Alert>
              )}
              {scope.origin === "prose" && (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={w.value?.accepted?.includes(key) ?? false}
                      disabled={w.busy}
                      onChange={() => w.accept(key)}
                    />
                  }
                  label="我已核对名称和字段引文属于这个机会，可用于评估"
                />
              )}
            </>
          )}
        </>
      )}
    </Stack>
  );
}

export function OpportunityDialog({
  workspace: w,
  selected,
  sources,
  requirements,
  onOpenSnapshot,
  onBrief,
  briefError,
}: {
  workspace: OpportunityWorkspace;
  selected: string[];
  sources: CandidateSource[];
  requirements: Requirement[];
  onOpenSnapshot: OpenSnapshot;
  onBrief: (() => void) | undefined;
  briefError: string;
}) {
  const content = useRef<HTMLDivElement>(null);
  const compact = useMediaQuery("(max-width:699px)");
  const value = w.value;
  const candidates = value ? deriveOpportunityCandidates(value) : [];
  const count = confirmedConditions(requirements).length;
  const result = value?.resolution;
  const stale = JSON.stringify(result?.versionIds) !== JSON.stringify(selected);
  return (
    <Dialog
      open={w.open}
      onClose={() => w.setOpen(false)}
      maxWidth="md"
      fullWidth
      fullScreen={compact}
    >
      <DialogTitle>识别实际机会</DialogTitle>
      <DialogContent dividers ref={content}>
        <Stack spacing={2} sx={{ overflowWrap: "anywhere" }}>
          <Box component="details" sx={{ color: "text.secondary" }}>
            <Typography component="summary" variant="body2">
              识别范围与限制
            </Typography>
            <Typography variant="body2">每份资料每次最多识别 12 条。</Typography>
          </Box>
          {w.loading && <Alert severity="info">正在识别已选资料…</Alert>}
          {w.error && <Alert severity="warning">{w.error}</Alert>}
          {value && result && (
            <>
              {stale && <Alert severity="info">以下结果来自上一次选择，当前选择已变更。</Alert>}
              <Typography variant="subtitle2">
                {result.sources.length} 份资料 · {candidates.length} 个候选
              </Typography>
              <OpportunityAssessmentPanel
                workspace={w}
                requirements={requirements}
                onOpenSnapshot={onOpenSnapshot}
              />
              {result.unavailableVersionIds?.map((id) => (
                <Alert severity="warning" key={id}>
                  {sources.find((s) => s.versionId === id)?.title ?? "快照"}（{id.slice(0, 12)}
                  ）暂不可用。请刷新资料库后重试。
                </Alert>
              ))}
              {result.sources.map((s) => (
                <CoverageLine key={s.source.versionId} row={s} workspace={w} />
              ))}
              {result.sources.length > 1 && (
                <Typography variant="caption">同一期的同一项目，可选中后合并。</Typography>
              )}
              {result.proposals.map((p) => {
                const decision = value.reviews[p.id];
                const hasAlias = p.mentions.some((m) => w.linked.has(mentionKey(m)));
                return (
                  <Box
                    component="article"
                    key={p.id}
                    sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}
                  >
                    <Stack spacing={1}>
                      <Typography variant="subtitle1" component="h3">
                        {p.title} · {labels[p.mentions[0]!.kind]}
                      </Typography>
                      {p.status === "possible-match" && !hasAlias && (
                        <>
                          <Typography variant="caption" color="text.secondary">
                            {decision === "same-opportunity"
                              ? "已确认是同一机会"
                              : decision === "keep-separate"
                                ? "已分开"
                                : "是否为同一机会？"}
                          </Typography>
                          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
                            <Button
                              size="small"
                              disabled={w.busy || decision === "same-opportunity"}
                              onClick={() => w.review(p.id, "same-opportunity")}
                            >
                              确认同一机会
                            </Button>
                            <Button
                              size="small"
                              disabled={w.busy || decision === "keep-separate"}
                              onClick={() => w.review(p.id, "keep-separate")}
                            >
                              保持分开
                            </Button>
                            {decision && (
                              <Button
                                size="small"
                                onClick={() => w.review(p.id, null)}
                                disabled={w.busy}
                              >
                                撤销确认
                              </Button>
                            )}
                          </Stack>
                        </>
                      )}
                      {p.mentions.map((m) => {
                        const candidate = candidates.find((c) => c.mentions.includes(m))!;
                        return (
                          <Box key={mentionKey(m)}>
                            <MentionEvidence
                              mention={m}
                              workspace={w}
                              onOpenSnapshot={onOpenSnapshot}
                              allowAlias={!decision && result.sources.length > 1}
                            />
                            <SelectOpportunity candidate={candidate} workspace={w} />
                          </Box>
                        );
                      })}
                    </Stack>
                  </Box>
                );
              })}
            </>
          )}
        </Stack>
      </DialogContent>
      {briefError && <Alert severity="warning">{briefError}</Alert>}
      <DialogActions sx={{ flexWrap: "wrap" }}>
        <Button color="inherit" onClick={() => w.setOpen(false)}>
          关闭
        </Button>
        {w.aliasKeys.length > 0 && (
          <>
            {!w.canLink && (
              <Typography variant="caption">
                请选择 2–4 个不同来源、类型相同且期次不冲突的机会
              </Typography>
            )}
            <Button disabled={w.busy || !w.canLink} onClick={w.link}>
              确认合并（{w.aliasKeys.length}）
            </Button>
          </>
        )}
        {w.assessment.loading ? (
          <Button onClick={w.assessment.cancel}>取消机会评估</Button>
        ) : (
          value && (
            <Button
              variant={onBrief ? "outlined" : "contained"}
              disabled={w.loading || !count || count > 12 || !w.assessment.state.selected.length}
              onClick={() => {
                content.current?.scrollTo(0, 0);
                void w.assessment.start(requirements);
              }}
            >
              评估所选机会
            </Button>
          )
        )}
        {w.loading && <Button onClick={w.cancel}>取消识别</Button>}
        {onBrief && (
          <Button variant="contained" onClick={onBrief}>
            生成研究简报
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
