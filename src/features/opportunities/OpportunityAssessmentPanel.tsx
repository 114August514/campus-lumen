import { heldTableRow } from "../../domain/opportunity-table";
import { Alert, Box, Button, Checkbox, FormControlLabel, Stack, Typography } from "@mui/material";
import {
  aggregateStatus,
  candidatesFor,
  confirmedConditions,
  evidenceOf,
  needsRetry,
  targetFor,
  type AssessmentRun,
  type MemberResult,
} from "../../domain/opportunity-assessment";
import {
  mentionKey,
  type OpportunityCandidate,
  type OpportunityMention,
} from "../../domain/opportunities";
import { sameInputs } from "./useOpportunityAssessment";
import type { OpportunityWorkspace } from "./useOpportunityResolution";
import type { CandidateSource } from "../../domain/comparison";
import { statusColors, statusLabels } from "../../domain/brief";
import type { Evidence, Requirement } from "../../domain/evidence";

type OpenSnapshot = (source: CandidateSource, evidence: Evidence) => void;

export function SelectOpportunity({
  workspace: w,
  candidate,
}: {
  workspace: OpportunityWorkspace;
  candidate: OpportunityCandidate;
}) {
  const selected = w.assessment.state.selected;
  const checked = selected.includes(candidate.id);
  if (!candidate.mentions.every((m) => m.scope))
    return <Typography variant="caption">此前保存的结果缺少证据范围，请重新识别。</Typography>;
  if (candidate.mentions.some(heldTableRow))
    return (
      <Alert severity="warning">
        名额列可能错位，已暂停该行评估。请核对原件或使用更完整的快照。
      </Alert>
    );
  if (!w.value || !candidate.mentions.every((m) => targetFor(m, w.value!)))
    return <Typography variant="caption">确认引文后可评估。</Typography>;
  return (
    <FormControlLabel
      sx={{ m: 0 }}
      control={
        <Checkbox
          size="small"
          checked={checked}
          disabled={w.busy || (!checked && selected.length >= 4)}
          onChange={() => w.assessment.toggle(candidate.id)}
        />
      }
      label={candidate.identityStatus === "user-grouped" ? "选择已归组机会" : "选择此机会"}
    />
  );
}

function SourceReason({
  mention,
  result,
  index,
  onOpenSnapshot,
}: {
  mention: OpportunityMention;
  result: MemberResult;
  index: number;
  onOpenSnapshot: OpenSnapshot;
}) {
  const answer = result.assessment;
  const row = answer?.rows[index];
  return (
    <Stack spacing={0.5} sx={{ py: 0.5 }}>
      <Typography
        variant="caption"
        component="a"
        href={mention.source.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {mention.source.title} · {mention.source.acquiredAt.slice(0, 10)} 获取
      </Typography>
      {row && answer ? (
        <>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            <Box component="span" sx={{ color: statusColors[row.status], fontWeight: 600 }}>
              {statusLabels[row.status]}
            </Box>{" "}
            ·{" "}
            {row.basis === "guardrail"
              ? row.interpretation
                ? "模型提示，待核对"
                : "旧版风险提示"
              : row.basis === "model"
                ? "模型提议"
                : "未能判断"}
          </Typography>
          <Typography variant="body2">{row.reason}</Typography>
          {row.citations.map((key) => {
            const e = evidenceOf(answer.request.target, key)!;
            return (
              <Box key={key}>
                <Typography component="blockquote" className="excerpt">
                  {e.quote}
                </Typography>
                <Button size="small" onClick={() => onOpenSnapshot(mention.source, e)}>
                  定位原文
                </Button>
              </Box>
            );
          })}
        </>
      ) : (
        <Typography variant="body2">
          {result.state === "pending"
            ? "评估中…"
            : result.state === "failed"
              ? "评估失败，可重试"
              : "已中断，待继续"}
        </Typography>
      )}
    </Stack>
  );
}

function CandidateResults({
  candidate,
  run,
  onOpenSnapshot,
}: {
  candidate: OpportunityCandidate;
  run: AssessmentRun;
  onOpenSnapshot: OpenSnapshot;
}) {
  const members = candidate.mentions.map((mention) => ({
    mention,
    result: run.results.find((r) => r.key === mentionKey(mention))!,
  }));
  return (
    <Stack spacing={1.5} sx={{ borderTop: 1, borderColor: "divider", pt: 2 }}>
      <Typography variant="h4" component="h3">
        {candidate.title} · {members.length} 份来源
      </Typography>
      {members.map(
        ({ mention, result }) =>
          result.assessment?.modelStatus === "unavailable" && (
            <Alert key={result.key} severity="warning">
              {mention.source.title} 的模型暂不可用，保留已有结果，其余条件待核验。
            </Alert>
          ),
      )}
      {members.map(
        ({ mention, result }) =>
          result.assessment?.modelStatus === "partial" && (
            <Alert key={result.key} severity="warning">
              {mention.source.title} 的部分回答缺失或无法定位，可重试未完成项。
            </Alert>
          ),
      )}
      {run.requirements.map((condition, index) => {
        const status = aggregateStatus(
          members.map(({ result }) => result.assessment?.rows[index]?.status),
        );
        return (
          <Stack key={condition.id} spacing={0.7}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {condition.description} · {condition.importance === "hard" ? "硬性条件" : "偏好"} ·{" "}
              <Box component="span" sx={{ color: statusColors[status] }}>
                {statusLabels[status]}
              </Box>
            </Typography>
            {members.map(({ mention, result }) => (
              <SourceReason
                key={result.key}
                mention={mention}
                index={index}
                result={result}
                onOpenSnapshot={onOpenSnapshot}
              />
            ))}
          </Stack>
        );
      })}
    </Stack>
  );
}

export function OpportunityAssessmentPanel({
  workspace: w,
  requirements,
  onOpenSnapshot,
}: {
  workspace: OpportunityWorkspace;
  requirements: Requirement[];
  onOpenSnapshot: OpenSnapshot;
}) {
  const assessment = w.assessment;
  const { run, selected } = assessment.state;
  const confirmed = confirmedConditions(requirements);
  const stale = run && !sameInputs(run, selected, confirmed);
  return (
    <Stack spacing={1} aria-label="机会级评估">
      <Typography variant="subtitle2">
        机会评估 · 已选 {selected.length} / 4 · 已确认 {confirmed.length} 项条件
      </Typography>
      <Typography variant="body2">模型仅接收所选名称、引文和已确认条件。</Typography>
      {!confirmed.length && (
        <Typography variant="caption">请先在「需求」确认条件或偏好。</Typography>
      )}
      {confirmed.length > 12 && <Alert severity="info">每次最多评估 12 项已确认条件。</Alert>}
      {assessment.error && <Alert severity="warning">{assessment.error}</Alert>}
      {run && w.value && (
        <>
          {stale && (
            <Alert severity="warning">条件或所选机会已变化。下方保留上次评估，请重新评估。</Alert>
          )}
          {assessment.loading && (
            <Typography role="status" variant="body2">
              正在逐来源评估，已完成 {run.results.filter((r) => !needsRetry(r)).length} /{" "}
              {run.results.length}
            </Typography>
          )}
          {!assessment.loading && !stale && run.results.some(needsRetry) && (
            <Button disabled={w.loading} onClick={() => assessment.start(requirements, true)}>
              继续未完成的机会评估
            </Button>
          )}
          {candidatesFor(w.value, run.selected).map((c) => (
            <CandidateResults key={c.id} candidate={c} run={run} onOpenSnapshot={onOpenSnapshot} />
          ))}
        </>
      )}
    </Stack>
  );
}
