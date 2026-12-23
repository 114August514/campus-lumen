import { verifiesCapture, type Capture } from "../../domain/acquisition";
import { COMPARISON_TEXT_LIMIT } from "../../ai/comparison";
import { Brief, briefSources, validAnswer } from "../../domain/brief";
import { anchor } from "../../domain/opportunity-evidence";
import { ReadingDraft, type ReadingRequest, type Researcher } from "../../domain/research";
import { InvalidBriefEvidence, InvalidBriefReference } from "./brief";
import { candidateSource } from "./comparison";
import type { Evidence } from "../../domain/evidence";

export async function researchSources(
  request: ReadingRequest,
  read: (id: string) => Promise<Capture | null | undefined>,
  researcher: Researcher,
  signal?: AbortSignal,
  investigation?: Brief["investigation"],
) {
  signal?.throwIfAborted();
  const loaded = await Promise.allSettled(request.versionIds.map(read));
  const citations: Evidence[][] = loaded.map(() => []);
  const available = loaded.flatMap((result, i) => {
    if (
      result.status !== "fulfilled" ||
      !result.value ||
      !verifiesCapture(result.value) ||
      result.value.version.id !== request.versionIds[i]
    )
      return [];
    const c = result.value;
    return [
      {
        capture: c,
        document: {
          id: "D" + (i + 1),
          title: c.source.title,
          acquiredAt: c.version.acquiredAt,
          text: c.version.content.slice(0, COMPARISON_TEXT_LIMIT),
        },
        excerpts: citations[i]!,
      },
    ];
  });
  if (!available.length) throw new InvalidBriefEvidence();
  signal?.throwIfAborted();
  const draft = ReadingDraft.parse(
    await researcher(
      {
        question: request.question,
        format: request.format,
        ...(request.research ? { research: request.research } : {}),
        documents: available.map((a) => a.document),
      },
      signal,
    ),
  );
  signal?.throwIfAborted();
  function documentIndex(id: string) {
    const index = available.findIndex((a) => a.document.id === id);
    if (index < 0) throw new InvalidBriefReference();
    return index;
  }
  function references(citations: (typeof draft.passages)[number]["citations"]) {
    return [
      ...new Set(
        citations.map((ref) => {
          const i = documentIndex(ref.document);
          const d = available[i];
          if (!d) throw new InvalidBriefReference();
          const from = ref.start ?? 0;
          const end = ref.start === undefined ? d.document.text.length : from + ref.quote.length;
          if (end > d.document.text.length) throw new InvalidBriefReference();
          const span = anchor(d.capture.version, ref.quote, from, end, true);
          if (!span) throw new InvalidBriefReference();
          let j = d.excerpts.findIndex((e) => e.start === span.start && e.end === span.end);
          if (j < 0) j = d.excerpts.push(span) - 1;
          return i + 1 + "." + (j + 1);
        }),
      ),
    ];
  }
  const passages = draft.passages.map((p) => ({
    ...((investigation || request.format === "checklist") && p.kind ? { kind: p.kind } : {}),
    text: p.text,
    references: references(p.citations),
  }));
  if (draft.comparison && request.format !== "comparison") throw new InvalidBriefReference();
  const comparison = draft.comparison && {
    columns: draft.comparison.columns.map((c) => ({
      name: c.name,
      sources: c.documents.map((id) => documentIndex(id) + 1),
    })),
    table: draft.comparison.rows.map((row) => ({
      label: row.label,
      cells: row.cells.map(
        (cell) =>
          cell && { text: cell.text, refs: references(cell.citations).map((id) => "E" + id) },
      ),
    })),
  };
  const result = Brief.parse({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    mode: "reading",
    goal: request.question,
    ...(investigation ? { investigation } : {}),
    reading: {
      format: request.format,
      ...(draft.title ? { title: draft.title } : {}),
      ...(comparison ? { comparison } : {}),
      processing: "model-assisted",
      answer: { passages, unanswered: draft.unanswered },
    },
    requirements: [],
    choices: available.map(({ capture, document, excerpts }) => ({
      name: document.title,
      members: [
        {
          source: candidateSource(capture),
          excerpts,
          findings: [],
          incomplete: document.text.length < capture.version.content.length,
        },
      ],
    })),
    note: "",
    turns: [],
    openQuestions: request.versionIds
      .filter((id) => !available.some((a) => a.capture.version.id === id))
      .map((id) => "未能读取快照 " + id.slice(0, 12) + "，本次未纳入。"),
  });
  if (request.format === "comparison" && !comparison)
    result.openQuestions.push("未生成对照表，请核对比较对象和所选资料。");
  const contexts = briefSources(result).flatMap((s) => (s.context ? [s.context] : []));
  if (!validAnswer(result.reading!.answer, contexts)) throw new InvalidBriefReference();
  return result;
}
