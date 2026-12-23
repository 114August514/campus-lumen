import { SOURCE_BATCH_LIMIT, MAX_LOCAL_PASSAGES } from "./source-batch";
import { fileOrigin } from "./project-files";
import { CampusProvenance } from "./campus";
import { ReadingFormat, readingTitles } from "./reading-format";
import { z } from "zod";
import { COMPARISON_TEXT_LIMIT } from "../ai/comparison";
import { CandidateSource, type CandidateComparison } from "./comparison";
import { Evidence, Requirement } from "./evidence";
import {
  aggregateStatus,
  AssessmentTarget,
  candidatesFor,
  Citation,
  evidenceOf,
  MatchStatus,
  type AssessmentRun,
} from "./opportunity-assessment";
import { mentionKey, type OpportunityCheckpoint } from "./opportunities";

export { ReadingFormat, readingTitles };

const confirmed = Requirement.refine((r) => r.origin === "user");
const Finding = z.object({
  status: MatchStatus,
  reason: z.string(),
  evidence: z.array(Evidence).max(5),
});
const Member = z.object({
  excerpts: z.array(Evidence).max(36).optional(),
  source: CandidateSource.refine(
    (s) => new URL(s.url).protocol === "https:" || s.url === fileOrigin(s.versionId),
  ),
  target: AssessmentTarget.optional(),
  findings: z.array(Finding).max(12),
  incomplete: z.boolean(),
});
export type BriefMember = z.infer<typeof Member>;
const Choice = z.object({ name: z.string(), members: z.array(Member).min(1).max(4) });
export type Choice = z.infer<typeof Choice>;
export const PassageKind = z.enum([
  "conclusion",
  "evidence",
  "recommendation",
  "action",
  "context",
]);
// Older saved checklists treated every passage as a step. Preserve their indices.
export function isChecklistStep(
  format: ReadingFormat,
  kind: z.infer<typeof PassageKind> | undefined,
) {
  return format === "checklist" && kind !== "context";
}
const answerSchema = (maxPassages: number, exact = false) =>
  z
    .object({
      passages: z
        .array(
          z
            .object({
              kind: PassageKind.optional(),
              text: exact
                ? z
                    .string()
                    .max(1000)
                    .refine((t) => !!t.trim())
                : z.string().trim().min(1).max(1000),
              references: z.array(z.string().min(1).max(24)).min(1).max(8),
            })
            .strict(),
        )
        .max(maxPassages),
      unanswered: z.array(z.string().trim().min(1).max(500)).max(5),
    })
    .strict()
    .refine((a) => a.passages.length + a.unanswered.length > 0, "Empty answer");
const MODEL_PASSAGES = 8;
export const Answer = answerSchema(MODEL_PASSAGES);
export type Answer = z.infer<typeof Answer>;

export function startsAdvice(passages: Answer["passages"], i: number) {
  return passages[i]?.kind === "recommendation" && passages[i - 1]?.kind !== "recommendation";
}

const Statement = z
  .object({
    text: z.string().trim().min(1).max(650),
    refs: z.array(z.string().min(1).max(24)).min(1).max(12),
  })
  .strict();

export const Synthesis = z
  .object({
    summary: Statement,
    table: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(64),
            cells: z.array(Statement.nullable()).min(1).max(4),
          })
          .strict(),
      )
      .min(1)
      .max(6),
    actions: z.array(Statement).min(1).max(4),
    searches: z
      .array(
        z
          .object({
            question: z.string().trim().min(1).max(200),
            query: z.string().trim().min(2).max(300),
          })
          .strict(),
      )
      .max(3),
  })
  .strict();
export type Synthesis = z.infer<typeof Synthesis>;

// Subjects and sources have different identities. A document may describe
// several subjects, and a subject can draw evidence from several documents.
const ReadingTable = z
  .object({
    columns: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(100),
            sources: z.array(z.int().positive()).max(6),
          })
          .strict(),
      )
      .min(2)
      .max(4),
    table: Synthesis.shape.table,
  })
  .strict();
export const ReadingProcessing = z.enum([
  "local-only",
  "model-assisted",
  "model-fallback-local",
  "model-timeout-fallback-local",
]);
export type ReadingProcessing = z.infer<typeof ReadingProcessing>;

const SourceScope = z.array(z.string().min(1).max(128)).max(16);
export const BriefTurn = z.object({
  question: z.string().max(1200),
  answer: Answer,
  sourceScope: SourceScope.optional(),
});

export const ReadingTitle = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine((s) => !/[\r\n]/.test(s));

export const Brief = z
  .object({
    id: z.uuid(),
    createdAt: z.iso.datetime(),
    mode: z.enum(["source", "opportunity", "reading"]),
    investigation: z
      .object({
        queries: z.array(z.string().max(300)).min(1).max(3),
        startUrl: z.string().url().optional(),
        literature: z.boolean().optional(),
        gaps: z.array(z.string()).max(5),
      })
      .strict()
      .optional(),
    reading: z
      .object({
        title: ReadingTitle.optional(),
        format: ReadingFormat,
        comparison: ReadingTable.optional(),
        answer: answerSchema(MAX_LOCAL_PASSAGES, true),
        files: z.literal(true).optional(),
        campus: CampusProvenance.optional(),
        processing: ReadingProcessing.optional(),
      })
      .refine(
        (r) =>
          r.answer.passages.length <= MODEL_PASSAGES ||
          ((r.files || r.campus) && r.processing !== "model-assisted" && r.format === "digest"),
      )
      .optional(),
    synthesis: Synthesis.optional(),
    goal: z.string().max(8000),
    requirements: z.array(confirmed).max(12),
    choices: z.array(Choice).min(1).max(6),
    openQuestions: z.array(z.string()).default([]),
    completed: z.array(z.int().nonnegative()).default([]),
    followUpScope: SourceScope.optional(),
    note: z.string().max(4000),
    turns: z.array(BriefTurn).max(30),
  })
  .refine(
    (b) =>
      b.choices.length <= SOURCE_BATCH_LIMIT ||
      (b.mode === "reading" && !!b.investigation && !b.reading?.campus && !b.reading?.files),
  )
  .refine(
    (b) =>
      (b.mode === "reading"
        ? !!b.reading &&
          (!b.reading.campus || b.reading.campus.documents.length === b.choices.length) &&
          !b.requirements.length &&
          !b.synthesis &&
          b.choices.every((c) => c.members.length === 1) &&
          new Set(b.choices.map((c) => c.members[0]!.source.versionId)).size === b.choices.length
        : !b.reading && b.requirements.length > 0) &&
      b.choices.every((choice) =>
        choice.members.every(
          (m) =>
            !!b.reading?.files === (m.source.url === fileOrigin(m.source.versionId)) &&
            !(b.reading?.files && (b.reading.campus || b.investigation)) &&
            (b.mode === "reading"
              ? !!m.excerpts?.every(
                  (e) =>
                    e.sourceVersionId === m.source.versionId && e.end - e.start === e.quote.length,
                )
              : !m.excerpts ||
                (b.mode === "source" &&
                  m.excerpts.every(
                    (e) =>
                      e.sourceVersionId === m.source.versionId &&
                      e.end - e.start === e.quote.length,
                  ))) &&
            (!m.target ||
              (b.mode === "opportunity" &&
                m.target.title.sourceVersionId === m.source.versionId)) &&
            (m.findings.length === b.requirements.length || (!m.findings.length && m.incomplete)) &&
            m.findings.every((f) =>
              f.evidence.every(
                (e) =>
                  e.sourceVersionId === m.source.versionId && e.end - e.start === e.quote.length,
              ),
            ),
        ),
      ),
    "Mismatched result or citation",
  )
  .refine((b) => {
    const comparison = b.reading?.comparison;
    if (!comparison) return true;
    if (b.reading?.format !== "comparison" || b.reading.files) return false;
    if (b.reading.campus && (b.investigation || b.reading.processing !== "model-assisted"))
      return false;
    const groups = comparison.columns.map((c) => c.sources);
    if (
      !groups.some((g) => g.length) ||
      new Set(comparison.columns.map((c) => c.name)).size !== groups.length ||
      groups.some((g) => new Set(g).size !== g.length || g.some((i) => i > b.choices.length))
    )
      return false;
    const ids = new Map<string, number>();
    b.choices.forEach((c, i) =>
      c.members[0]!.excerpts?.forEach((_, j) => ids.set("E" + (i + 1) + "." + (j + 1), i + 1)),
    );
    return validTable(comparison.table, groups, ids);
  }, "Mismatched comparison cell");
export type Brief = z.infer<typeof Brief>;
export function briefTitle(b: Brief) {
  return b.reading?.title || b.goal.trim().split("\n")[0] || b.choices[0]!.name;
}
export function briefType(b: Brief) {
  if (b.reading?.campus)
    return b.reading.processing === "model-assisted"
      ? "校内" + readingTitles[b.reading.format]
      : "校内资料摘录";
  return b.reading?.files
    ? "项目文件摘录"
    : b.investigation
      ? "深度研究简报"
      : b.reading
        ? readingTitles[b.reading.format]
        : "研究简报";
}

export function readingProcessingLabel(brief: Brief, sourceCount: number) {
  const reading = brief.reading;
  if (!reading) return "";
  const summary =
    brief.createdAt.slice(0, 10) +
    " · " +
    sourceCount +
    " 份" +
    (reading.files ? "项目文件" : reading.campus ? "校内资料" : "资料");
  switch (reading.processing) {
    case "local-only":
      return summary + " · 原文摘录，未发送给模型";
    case "model-assisted":
      return summary + " · 模型整理";
    case "model-fallback-local":
      return summary + " · 模型分析失败，以下为原文摘录";
    case "model-timeout-fallback-local":
      return summary + " · 分析超时，无法确认模型是否收到资料。以下为原文摘录。";
    default:
      return summary + " · 无法确认是否曾发送给模型";
  }
}

export const statusLabels = {
  met: "可能符合",
  violated: "可能不符合",
  unknown: "待核验",
  conflicting: "存在冲突",
} as const;
export const statusColors = {
  met: "success.main",
  violated: "error.main",
  conflicting: "warning.main",
  unknown: "text.secondary",
} as const;
export const importanceLabels = { hard: "硬性条件", soft: "偏好", unresolved: "尚未确定" } as const;

function makeBrief(
  mode: Brief["mode"],
  goal: string,
  requirements: Brief["requirements"],
  choices: Choice[],
) {
  if (!choices.some((c) => c.members.some((m) => m.findings.length)))
    throw new Error("No assessed candidates");
  return Brief.parse({
    mode,
    goal,
    requirements,
    choices,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    note: "",
    turns: [],
  });
}

export function sourceBrief(
  goal: string,
  requirements: Brief["requirements"],
  results: {
    source: CandidateSource;
    comparison?: CandidateComparison | undefined;
  }[],
  extraEvidence?: Map<string, Evidence[]>,
) {
  return makeBrief(
    "source",
    goal,
    requirements,
    results.map(({ source, comparison }) => {
      const extras = [
        ...(comparison?.warnings.flatMap((w) => w.evidence) ?? []),
        ...(extraEvidence?.get(source.versionId) ?? []),
      ].filter(
        (e) =>
          e.sourceVersionId === source.versionId &&
          e.end - e.start === e.quote.length &&
          e.quote.length <= 800 &&
          e.end <= COMPARISON_TEXT_LIMIT,
      );
      const deduped = [...new Map(extras.map((e) => [e.start + "-" + e.end, e])).values()].slice(
        0,
        16,
      );
      return {
        name: source.title || source.url,
        members: [
          {
            source,
            findings: comparison?.assessments ?? [],
            ...(deduped.length ? { excerpts: deduped } : {}),
            incomplete:
              !comparison ||
              comparison.modelStatus === "unavailable" ||
              comparison.textCoverage === "partial",
          },
        ],
      };
    }),
  );
}

export function opportunityBrief(goal: string, value: OpportunityCheckpoint, run: AssessmentRun) {
  const choices = candidatesFor(value, run.selected).map((c) => ({
    name: c.title,
    members: c.mentions.map((m) => {
      const result = run.results.find((r) => r.key === mentionKey(m))?.assessment;
      return {
        source: m.source,
        target: result?.request.target,
        incomplete:
          !result || result.modelStatus === "unavailable" || result.modelStatus === "partial",
        findings:
          result?.rows.map((row) => ({
            status: row.status,
            reason: row.reason,
            evidence: row.citations.map((key) => evidenceOf(result.request.target, key)!),
          })) ?? [],
      };
    }),
  }));
  return makeBrief("opportunity", goal, run.requirements, choices);
}

export function choiceStatus(choice: Choice, index: number) {
  return aggregateStatus(choice.members.map((m) => m.findings[index]?.status));
}

// Without an authored plan, show open items verbatim, never invent advice.
export function nextSteps(brief: Brief) {
  if (brief.synthesis) return brief.synthesis.actions.map((a) => a.text);
  const pending = brief.requirements.filter((_, i) =>
    brief.choices.some((c) => choiceStatus(c, i) !== "met"),
  );
  const open = [...new Set([...brief.openQuestions, ...pending.map((r) => r.description)])];
  if (brief.choices.some((c) => c.members.some((m) => m.incomplete)))
    open.unshift("补全未完成的资料或评估");
  return open.length ? open : ["核对最新原文"];
}

const sourceContext = z
  .object({
    mode: z.literal("source"),
    versionId: CandidateSource.shape.versionId,
    excerpts: z.array(Evidence).min(1).max(36),
  })
  .strict();
const namedContext = z
  .object({ mode: z.literal("opportunity"), target: AssessmentTarget })
  .strict();
const Context = z
  .object({
    number: z.int().min(1).max(16),
    data: z.discriminatedUnion("mode", [sourceContext, namedContext]),
  })
  .strict();
export type Context = z.infer<typeof Context>;
export const BriefHistoryTurn = z
  .object({
    question: z.string().trim().min(1).max(1200),
    answer: z.string().trim().min(1).max(2000),
  })
  .strict();
export const BriefQuestion = z
  .object({
    question: z.string().trim().min(1).max(1200),
    contexts: z.array(Context).min(1).max(16),
    history: z.array(BriefHistoryTurn).max(6).optional(),
  })
  .strict()
  .refine(
    (q) =>
      new Set(q.contexts.map((c) => c.number)).size === q.contexts.length &&
      new Set(q.contexts.map((c) => c.data.mode)).size === 1,
    "Mixed or repeated context",
  );
export type BriefQuestion = z.infer<typeof BriefQuestion>;

// References are stable within this brief, including after filtering for a question.
export function passages({ number, data }: Context) {
  const entries =
    data.mode === "source"
      ? data.excerpts.map((e) => ({ field: "excerpt", evidence: e }))
      : Citation.options.flatMap((key) => {
          const e = evidenceOf(data.target, key);
          return e ? [{ field: key, evidence: e }] : [];
        });
  return entries.map((entry, i) => ({ ...entry, id: number + "." + (i + 1) }));
}
export function briefSources(brief: Brief) {
  const isLocalOnlyMode = Boolean(brief.reading?.campus || brief.reading?.files);
  return brief.choices
    .flatMap((choice) => choice.members.map((member) => ({ member, name: choice.name })))
    .map(({ member, name }, i) => {
      const number = i + 1;
      const combined = [...member.findings.flatMap((f) => f.evidence), ...(member.excerpts ?? [])];
      const deduped = [...new Map(combined.map((e) => [e.start + "-" + e.end, e])).values()];
      const excerpts = (
        isLocalOnlyMode
          ? deduped
          : deduped.filter((e) => e.quote.length <= 800 && e.end <= COMPARISON_TEXT_LIMIT)
      ).slice(0, 36);
      const context: Context | undefined = member.target
        ? { number, data: { mode: "opportunity", target: member.target } }
        : brief.mode !== "opportunity" && excerpts.length
          ? { number, data: { mode: "source", versionId: member.source.versionId, excerpts } }
          : undefined;
      return { member, name, number, context, quotes: context ? passages(context) : [] };
    });
}
export type BriefSource = ReturnType<typeof briefSources>[number];

export function contextScope(contexts: Context[]) {
  return [
    ...new Set(
      contexts.map((c) =>
        c.data.mode === "source"
          ? `${c.number}:${c.data.versionId}`
          : `${c.number}:${c.data.target.title.sourceVersionId}:${c.data.target.title.start}-${c.data.target.title.end}`,
      ),
    ),
  ].sort();
}

// A legacy brief can only recover the last scope it actually used. An empty
// selection is intentional. Stale or missing keys must never widen the scope.
export function followUpSelection(brief: Brief, sources = briefSources(brief)) {
  const recorded = brief.followUpScope ?? brief.turns.at(-1)?.sourceScope;
  const available = sources.flatMap((s) => (s.context ? [s.context] : []));
  const contexts = recorded
    ? available.filter((c) => recorded.includes(contextScope([c])[0]!))
    : brief.turns.length
      ? []
      : available;
  const missing = recorded ? recorded.length !== contexts.length : brief.turns.length > 0;
  return { contexts, missing };
}

export function sameContextScope(
  recorded: readonly string[] | undefined,
  current: readonly string[],
) {
  if (!recorded || recorded.length !== current.length) return false;
  return recorded.every((value, index) => value === current[index]);
}

export function scopedHistoryTurns(turns: Brief["turns"], contexts: Context[]) {
  const current = contextScope(contexts);
  return turns.filter(
    (t) => sameContextScope(t.sourceScope, current) && validAnswer(t.answer, contexts),
  );
}

export function referenceId(source: BriefSource, e: Evidence) {
  return source.quotes.find(
    (q) => q.evidence.start === e.start && q.evidence.end === e.end && q.evidence.quote === e.quote,
  )?.id;
}
export function validAnswer(answer: Answer, contexts: Context[]) {
  const ids = new Set(contexts.flatMap(passages).map((p) => p.id));
  return answer.passages.every(
    (p) =>
      new Set(p.references).size === p.references.length && p.references.every((id) => ids.has(id)),
  );
}
export const MAX_QUESTION_CHARS = 24000;
export const briefSize = (contexts: Context[]) =>
  contexts.flatMap(passages).reduce((sum, p) => sum + p.evidence.quote.length, 0);

export const SynthesisRequest = z
  .object({
    background: z.string().trim().max(8000),
    requirements: z
      .array(confirmed.refine((r) => r.importance !== "unresolved" && r.description.length <= 500))
      .min(1)
      .max(12),
    contexts: z.array(Context).min(1).max(16),
    groups: z
      .array(z.array(z.int().min(1).max(16)).min(1).max(4))
      .min(1)
      .max(4),
  })
  .strict()
  .refine((v) => {
    const ids = v.groups.flat();
    return (
      ids.length === v.contexts.length &&
      new Set(ids).size === ids.length &&
      new Set(v.requirements.map((r) => r.id)).size === v.requirements.length &&
      v.contexts.every((c, i) => c.number === ids[i]) &&
      new Set(v.contexts.map((c) => c.data.mode)).size === 1
    );
  }, "Invalid candidate membership");
export type SynthesisRequest = z.infer<typeof SynthesisRequest>;

export function synthesisInputs(brief: Brief, background: string) {
  const sources = briefSources(brief);
  return SynthesisRequest.safeParse({
    background,
    requirements: brief.requirements.filter((r) => r.importance !== "unresolved"),
    contexts: sources.flatMap((s) => (s.context ? [s.context] : [])),
    groups: brief.choices.map((c) =>
      sources.filter((s) => s.context && c.members.includes(s.member)).map((s) => s.number),
    ),
  });
}

// Never allow a cell to cite a different candidate's passage, even when
// that other passage is valid elsewhere in this same report.
function validTable(table: Synthesis["table"], groups: number[][], ids: Map<string, number>) {
  return (
    table.every(
      (row) =>
        row.cells.length === groups.length &&
        row.cells.every(
          (cell, i) =>
            !cell ||
            (new Set(cell.refs).size === cell.refs.length &&
              cell.refs.every((id) => groups[i]!.includes(ids.get(id) ?? -1))),
        ),
    ) && groups.every((group, i) => !group.length || table.some((row) => row.cells[i]))
  );
}
export function validSynthesis(report: Synthesis, input: SynthesisRequest) {
  const ids = new Map(
    input.contexts.flatMap((c) => passages(c).map((p) => ["E" + p.id, c.number] as const)),
  );
  const supported = (s: z.infer<typeof Statement>) =>
    new Set(s.refs).size === s.refs.length && s.refs.every((id) => ids.has(id));
  return (
    supported(report.summary) &&
    report.actions.every((a) => supported(a)) &&
    validTable(report.table, input.groups, ids)
  );
}
