import {
  Brief,
  startsAdvice,
  isChecklistStep,
  briefType,
  briefSources,
  choiceStatus,
  importanceLabels,
  nextSteps,
  readingProcessingLabel,
  referenceId,
  statusLabels,
  synthesisInputs,
  validSynthesis,
  validAnswer,
} from "./brief";

const LIBRARY = "campus-lumen.saved-briefs.v1";
type StoragePort = Pick<Storage, "getItem" | "setItem">;

export function loadBriefs(storage: StoragePort) {
  const saved = Brief.array().parse(JSON.parse(storage.getItem(LIBRARY) ?? "[]"));
  for (const brief of saved) {
    const contexts = briefSources(brief).flatMap((s) => (s.context ? [s.context] : []));
    if (brief.synthesis) {
      const request = synthesisInputs(brief, brief.goal);
      if (!request.success || !validSynthesis(brief.synthesis, request.data))
        throw new Error("Invalid saved analysis");
    }
    if (brief.reading && !validAnswer(brief.reading.answer, contexts))
      throw new Error("Invalid saved answer");
    if (!brief.turns.every((t) => validAnswer(t.answer, contexts)))
      throw new Error("Invalid saved citations");
  }
  return saved;
}

export function saveBrief(brief: Brief, storage: StoragePort) {
  const data = Brief.parse(brief);
  const next = [data, ...loadBriefs(storage).filter((b) => b.id !== data.id)];
  storage.setItem(LIBRARY, JSON.stringify(next));
  return next;
}
export function removeBrief(id: string, storage: StoragePort) {
  const next = loadBriefs(storage).filter((b) => b.id !== id);
  storage.setItem(LIBRARY, JSON.stringify(next));
  return next;
}

// Model text and source content are plain text, never raw Markdown or HTML.
function plain(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/[<>[\]_*#~|`]/gu, "\\$&")
    .replace(/\s+/gu, " ")
    .trim();
}

export function briefMarkdown(brief: Brief) {
  const sources = briefSources(brief);
  const title = brief.reading?.title;
  const lines = [
    "# " + (title ? plain(title) : briefType(brief)),
    "",
    ...(title ? [briefType(brief), ""] : [plain(brief.goal) || "我的选择", ""]),
  ];
  const addTurn = (turn: Brief["turns"][number], heading: string) => {
    lines.push("## " + heading + " · " + plain(turn.question), "");
    for (const p of turn.answer.passages)
      lines.push("- " + plain(p.text) + " " + p.references.map((id) => "[" + id + "]").join(" "));
    for (const q of turn.answer.unanswered) lines.push("- 待核实 · " + plain(q));
    lines.push("");
  };
  const latest = brief.turns.at(-1);
  if (latest) {
    addTurn(latest, "最新追问");
    lines.push("## 原始分析", "");
  }
  if (brief.reading) {
    const { answer, format } = brief.reading;
    lines.push(readingProcessingLabel(brief, sources.length), "");
    if (brief.investigation) lines.push("## 综合结论", "");
    for (const [i, p] of answer.passages.entries()) {
      const prefix = isChecklistStep(format, p.kind)
        ? "- [" + (brief.completed.includes(i) ? "x" : " ") + "] "
        : format === "digest"
          ? "- "
          : "";
      lines.push(
        prefix +
          (startsAdvice(answer.passages, i) ? "**下一步**　" : "") +
          plain(p.text) +
          " " +
          p.references.map((id) => "[" + id + "]").join(" "),
        "",
      );
    }
    if (brief.openQuestions.length || answer.unanswered.length) {
      lines.push(
        "## 还需核实",
        "",
        ...[...brief.openQuestions, ...answer.unanswered].map((q) => "- " + plain(q)),
        "",
      );
    }
  } else {
    lines.push(
      (brief.mode === "source" ? "资料比较" : "机会比较") + " · " + brief.createdAt.slice(0, 10),
      "",
    );
  }
  const report = brief.synthesis;
  const comparison = brief.reading?.comparison;
  const refs = (values: string[]) => values.map((id) => "[" + id.slice(1) + "]").join(" ");
  if (report)
    lines.push("## 决策摘要", "", plain(report.summary.text) + " " + refs(report.summary.refs), "");
  const table = comparison?.table ?? report?.table;
  if (table) {
    const columns = comparison?.columns ?? brief.choices;
    lines.push(
      "## 横向比较",
      "",
      "| 比较维度 | " + columns.map((c) => plain(c.name)).join(" | ") + " |",
      "| --- | " + "--- | ".repeat(columns.length),
    );
    for (const row of table)
      lines.push(
        "| " +
          plain(row.label) +
          " | " +
          row.cells.map((c) => (c ? plain(c.text) + " " + refs(c.refs) : "待核验")).join(" | ") +
          " |",
      );
  }
  if (report) {
    lines.push("", "## 优先行动", "");
    report.actions.forEach((a, i) =>
      lines.push(
        "- [" +
          (brief.completed.includes(i) ? "x" : " ") +
          "] " +
          plain(a.text) +
          " " +
          refs(a.refs),
      ),
    );
    if (report.searches.length) lines.push("", "## 建议补查", "");
    for (const item of report.searches)
      lines.push("- " + plain(item.question) + "　可检索「" + plain(item.query) + "」");
  }
  if (brief.note.trim())
    lines.push("", brief.reading ? "## 我的笔记" : "## 我的决定与下一步", "", plain(brief.note));
  if (!brief.reading) lines.push("", "## 逐项比较");
  for (const [i, r] of brief.requirements.entries()) {
    lines.push(
      "",
      "### " + plain(r.description) + "（" + importanceLabels[r.importance] + "）",
      "",
    );
    for (const c of brief.choices) {
      lines.push("- **" + plain(c.name) + "** · " + statusLabels[choiceStatus(c, i)]);
      for (const m of c.members) {
        const s = sources.find((s) => s.member === m)!;
        const f = m.findings[i];
        const refs = f?.evidence.map((e) => "[" + referenceId(s, e) + "]").join(" ") ?? "";
        lines.push(
          "  - 来源 " + s.number + " · " + (f ? plain(f.reason) : "未完成，待重试") + " " + refs,
        );
      }
    }
  }
  if (!report && !brief.reading)
    lines.push(
      "",
      "## 核查与行动",
      "",
      ...nextSteps(brief).map(
        (step, i) => "- [" + (brief.completed.includes(i) ? "x" : " ") + "] " + plain(step),
      ),
    );
  for (const turn of brief.turns.slice(0, -1)) addTurn(turn, "此前追问");
  if (brief.investigation) {
    const plan = brief.investigation;
    lines.push("", "## 研究范围", "");
    if (plan.startUrl) lines.push("- 指定起点 " + plain(plan.startUrl));
    lines.push(
      ...plan.queries.map(
        (q, i) => "- " + (i === 2 && plan.literature ? "Crossref 题录" : "Exa") + " · " + plain(q),
      ),
      "",
    );
  }
  lines.push("", "## 资料和原文", "");
  for (const s of sources) {
    const source = s.member.source;
    const meta = brief.reading?.campus?.documents[s.number - 1];
    lines.push("### " + s.number + ". " + plain(source.title), "");
    if (!brief.reading?.files) lines.push("<" + new URL(source.url).href + ">", "");
    const date = source.acquiredAt.slice(0, 10);
    const publication = meta
      ? plain(meta.publisher) +
        " · " +
        (meta.publishedAt ? meta.publishedAt + " 发布" : "发布日期未知") +
        " · "
      : "";
    lines.push(publication + date + (brief.reading?.files ? " 导入" : " 获取"), "");
    if (s.member.incomplete)
      lines.push(
        brief.reading?.files
          ? "该文件仅解析部分内容。"
          : brief.reading
            ? "仅读取了这份资料的前 16,000 个字符。"
            : "这份资料的处理尚未完成。",
        "",
      );
    for (const q of s.quotes) lines.push("- [" + q.id + "] " + plain(q.evidence.quote));
    lines.push("");
  }
  return lines.join("\n");
}

export function downloadBrief(brief: Brief) {
  const url = URL.createObjectURL(
    new Blob([briefMarkdown(brief)], { type: "text/markdown;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "Campus-Lumen-" + briefType(brief) + "-" + brief.createdAt.slice(0, 10) + ".md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
