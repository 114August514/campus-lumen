import { expect, test } from "bun:test";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import { numberedReading } from "../../src/ai/research";
import { Brief, briefSources, briefTitle } from "../../src/domain/brief";
import { workflowExample } from "../../src/domain/workflows";
import { loadBriefs, saveBrief, briefMarkdown } from "../../src/domain/brief-file";
import { createApp } from "../../src/server/app";
import { researchSources } from "../../src/server/services/research";
import { ReadingRequest, type Researcher } from "../../src/domain/research";

const a = createSourceVersionFromText(
  { url: "https://example.org/a", title: "档案馆", kind: "notice" },
  "来访者可在一楼查阅。原件复制须事先申请。",
);
const b = createSourceVersionFromText(
  { url: "https://example.org/b", title: "展览馆", kind: "notice" },
  "展厅二楼仅周五开放。请带证件。请带证件。",
);
const request = ReadingRequest.parse({
  question: "如何准备参观和复制？",
  versionIds: [a.version.id, b.version.id],
  format: "checklist",
});
const draft = {
  passages: [
    {
      text: "复制原件之前先申请。",
      citations: [{ document: "D1", quote: "原件复制须事先申请。" }],
    },
    {
      text: "要去展厅二楼，安排周五到访。",
      citations: [{ document: "D2", quote: "展厅二楼仅周五开放。" }],
    },
  ],
  unanswered: ["如何预约？"],
};
function reader(researcher: Researcher) {
  const app = createApp({
    researcher,
    localSources: {
      list: async () => [a, b],
      get: async (id) => [a, b].find((c) => c.version.id === id) ?? null,
    },
  });
  return (body: unknown) =>
    app.request("/api/brief/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
}

test("single request produces a portable, cited checklist without requirements or opportunities", async () => {
  let count = 0;
  const response = await reader(async (input) => {
    count++;
    expect(input).toEqual({
      question: request.question,
      format: "checklist",
      documents: [a, b].map((c, i) => ({
        id: "D" + (i + 1),
        title: c.source.title,
        text: c.version.content,
        acquiredAt: c.version.acquiredAt,
      })),
    });
    return draft;
  })(request);
  expect(count).toBe(1);
  expect(response.status).toBe(200);
  const result = Brief.parse(await response.json());
  expect(result.requirements).toEqual([]);
  expect(result.reading?.answer.passages.map((p) => p.references)).toEqual([["1.1"], ["2.1"]]);
  expect(briefSources(result)[1]!.quotes[0]!.evidence.sourceVersionId).toBe(b.version.id);
  result.completed = [1];
  result.note = "<b>备忘</b>";
  const text = briefMarkdown(result);
  for (const item of [
    "# 操作清单",
    "- [x] 要去展厅",
    "[1.1]",
    "[2.1]",
    "如何预约？",
    a.source.url,
    b.source.url,
  ])
    expect(text).toContain(item);
  for (const item of ["逐项比较", "我的决定", "申请清单", "<b>", a.version.id, b.version.id])
    expect(text).not.toContain(item);
  let raw = "";
  const storage = {
    getItem: () => raw || null,
    setItem: (_: string, data: string) => {
      raw = data;
    },
  };
  saveBrief(result, storage);
  expect(loadBriefs(storage)).toEqual([result]);
  raw = raw.replace('"2.1"', '"8.9"');
  expect(() => loadBriefs(storage)).toThrow();
});

test("unauthorized fields, duplicates and missing or mismatched versions do not reach the model", async () => {
  let calls = 0;
  const send = reader(async () => {
    calls++;
    return draft;
  });
  for (const body of [
    { ...request, note: "private" },
    { ...request, versionIds: [a.version.id, a.version.id] },
    { ...request, versionIds: [] },
    { ...request, format: "rank" },
  ])
    expect((await send(body)).status).toBe(400);
  expect((await send({ ...request, versionIds: ["f".repeat(64)] })).status).toBe(422);
  await expect(
    researchSources(
      request,
      async (id) => (id === a.version.id ? b : a),
      async () => {
        calls++;
        return draft;
      },
    ),
  ).rejects.toThrow();
  expect(calls).toBe(0);
});

test("an absent source is disclosed and valid reference numbers survive a gap", async () => {
  const result = await researchSources(
    request,
    async (id) => (id === a.version.id ? null : b),
    async (input) => {
      expect(input.documents.map((d) => d.id)).toEqual(["D2"]);
      return { ...draft, passages: draft.passages.slice(1) };
    },
  );
  expect(result.openQuestions[0]).toContain(a.version.id.slice(0, 12));
  expect(result.reading!.answer.passages[0]!.references).toEqual(["1.1"]);
  expect(briefSources(result)[0]!.quotes[0]!.evidence.quote).toBe("展厅二楼仅周五开放。");
});

test("unknowns can stand alone, invented, ambiguous and cross-source quotations cannot", async () => {
  const unknown = await reader(async () => ({ passages: [], unanswered: ["是否需要提前预约？"] }))(
    request,
  );
  expect(unknown.status).toBe(200);
  expect(briefMarkdown(Brief.parse(await unknown.json()))).toContain("是否需要提前预约？");
  for (const [document, quote] of [
    ["D1", "展厅二楼仅周五开放。"],
    ["D3", "原件复制须事先申请。"],
    ["D1", "免费"],
    ["D2", "请带证件。"],
  ]) {
    const res = await reader(async () => ({
      ...draft,
      passages: [{ text: "错误", citations: [{ document, quote }] }],
    }))(request);
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ code: "uncited" });
  }
});

test("a truncated read cannot cite undisclosed text and cancellation discards late work", async () => {
  const long = createSourceVersionFromText(
    { url: "https://example.org/guide", title: "馆藏", kind: "notice" },
    "开馆时间" + "甲".repeat(16100) + "预约入口",
  );
  const r = { ...request, format: "digest" as const, versionIds: [long.version.id] };
  const result = await researchSources(
    r,
    async () => long,
    async (input) => {
      expect(input.documents[0]!.text).toHaveLength(16000);
      return { passages: [], unanswered: ["预约入口在哪里？"] };
    },
  );
  expect(briefMarkdown(result)).toContain("16,000");
  await expect(
    researchSources(
      r,
      async () => long,
      async () => ({
        passages: [{ text: "请预约", citations: [{ document: "D1", quote: "预约入口" }] }],
        unanswered: [],
      }),
    ),
  ).rejects.toThrow();
  const stop = new AbortController();
  await expect(
    researchSources(
      r,
      async () => long,
      async (_input, signal) => {
        expect(signal).toBe(stop.signal);
        stop.abort();
        return { passages: [], unanswered: ["问题"] };
      },
      stop.signal,
    ),
  ).rejects.toThrow();
});

test("selected line numbers distinguish identical lines and preserve exact bounds", async () => {
  const c = createSourceVersionFromText(
    { url: "https://example.org/calendar", title: "校历", kind: "notice" },
    "周一\n需登记\n\n周三\n需登记\n" + "a".repeat(399) + "🗓" + "尾",
  );
  const input = {
    question: "周三怎么进门？",
    format: "answer" as const,
    versionIds: [c.version.id],
  };
  const b = await researchSources(
    input,
    async () => c,
    async (request) => {
      const read = numberedReading(request);
      expect(read.prompt.documents[0]!.lines[4]!.text).toHaveLength(399);
      expect(read.prompt.documents[0]!.lines[5]!.text).toBe("🗓尾");
      const from = (first: number, last: number) =>
        read.resolve({
          passages: [{ text: "周三需登记。", citations: [{ document: "D1", first, last }] }],
          unanswered: [],
        });
      expect(() => from(3, 2)).toThrow();
      expect(() => from(3, 30)).toThrow();
      expect(from(2, 3).passages[0]!.citations[0]!.quote).toBe("需登记\n\n周三");
      return from(4, 4);
    },
  );
  const e = briefSources(b)[0]!.quotes[0]!.evidence;
  expect(e.start).toBe(c.version.content.lastIndexOf("需登记"));
  expect(e.quote).toBe(c.version.content.slice(e.start, e.end));
  const bad = reader(async () => ({
    passages: [{ text: "错误", citations: [{ document: "D2", quote: "请带证件。", start: 0 }] }],
    unanswered: [],
  }));
  expect((await bad(request)).status).toBe(502);
});

test("comparison columns describe subjects, independent of documents or personal criteria", async () => {
  const question = "对照两种服务的办理地点和时间";
  const req = { ...request, question, format: "comparison" as const };
  const c1 = { document: "D1", quote: "来访者可在一楼查阅。" };
  const c2 = { document: "D2", quote: "展厅二楼仅周五开放。" };
  const comparison = {
    columns: [
      { name: "现场查阅", documents: ["D1"] },
      { name: "参观展厅", documents: ["D2"] },
    ],
    rows: [
      {
        label: "地点",
        cells: [
          { text: "一楼", citations: [c1] },
          { text: "二楼", citations: [c2] },
        ],
      },
      { label: "时间", cells: [null, { text: "周五", citations: [c2] }] },
    ],
  };
  const read = (table: unknown) => reader(async () => ({ ...draft, comparison: table }))(req);
  const saved = Brief.parse(await (await read(comparison)).json());
  expect(saved.requirements).toEqual([]);
  expect(saved.reading?.comparison?.table[1]?.cells[1]?.refs).toEqual(["E2.1"]);
  expect(briefMarkdown(saved)).toContain("| 时间 | 待核验 | 周五 [2.1] |");
  const altered = structuredClone(saved);
  altered.reading!.comparison!.table[1]!.cells[1]!.refs = ["E1.1"];
  expect(Brief.safeParse(altered).success).toBe(false);
  const swapped = { ...comparison, columns: [...comparison.columns].reverse() };
  expect((await read(swapped)).status).toBe(502);
  expect((await read({ ...comparison, rows: [{ label: "地点", cells: [null] }] })).status).toBe(
    502,
  );
});

test("one source can support multiple subjects, using line references in each cell", async () => {
  const body = "租用：只在工作日开放。\n归还：每天开放。";
  const cap = createSourceVersionFromText(
    { url: "https://example.org/desk", title: "服务时间", kind: "guide" },
    body,
  );
  const req = {
    question: "比较租用与归还",
    versionIds: [cap.version.id],
    format: "comparison" as const,
  };
  const brief = await researchSources(
    req,
    async () => cap,
    async (input) => {
      const range = (first: number) => ({ document: "D1", first, last: first });
      return numberedReading(input).resolve({
        passages: [{ text: "开放时间不同", citations: [range(1), range(2)] }],
        unanswered: [],
        comparison: {
          columns: ["租用", "归还"].map((name) => ({ name, documents: ["D1"] })),
          rows: [
            {
              label: "可用时间",
              cells: [
                { text: "工作日", citations: [range(1)] },
                { text: "每天", citations: [range(2)] },
              ],
            },
          ],
        },
      });
    },
  );
  expect(brief.choices.length).toBe(1);
  expect(brief.reading?.comparison?.table[0]?.cells.map((c) => c?.refs)).toEqual([
    ["E1.1"],
    ["E1.2"],
  ]);
  expect(briefSources(brief)[0]?.quotes[1]?.evidence.quote).toBe("归还：每天开放。");
});

test("checklist keeps other parties' actions as cited context, not user checkboxes", async () => {
  const capture = createSourceVersionFromText(
    { url: "https://example.org/studio", title: "借用", kind: "notice" },
    "值班员核对登记。\n借用人归还钥匙。\n备注另附。",
  );
  const result = await researchSources(
    { ...request, question: "借用人还有哪些事要做？", versionIds: [capture.version.id] },
    async () => capture,
    async (input) =>
      numberedReading(input).resolve({
        passages: [
          { kind: "context", text: "值班员核对登记。" },
          { kind: "action", text: "归还钥匙。" },
          { text: "备注另附。" },
        ].map((p, i) => ({ ...p, citations: [{ document: "D1", first: i + 1, last: i + 1 }] })),
        unanswered: [],
      }),
  );
  result.completed = [1];
  const md = briefMarkdown(result);
  expect(md).toContain("- [x] 归还钥匙。 [1.2]");
  expect(md).toContain("值班员核对登记。 [1.1]");
  expect(md).not.toContain("- [ ]");
});

test("research titles, grouped advice and the latest cited answer survive a round trip", async () => {
  const goal = "想了解参观方式\n如何复制原件？\n个人背景：不能自动转发";
  const title = "档案复制与场馆开放安排";
  const brief = await researchSources(
    { ...request, question: goal, format: "digest" },
    async (id) => [a, b].find((c) => c.version.id === id),
    async () => ({
      ...draft,
      title,
      passages: draft.passages.map((p) => ({ ...p, kind: "recommendation" })),
    }),
    undefined,
    { queries: ["档案馆复制办法", "二楼开放时间"], gaps: ["未核查的推测"] },
  );
  brief.note = "私有笔记";
  brief.turns.push({
    question: "改在周四呢？",
    answer: { passages: [{ text: "二楼只在周五开放。", references: ["2.1"] }], unanswered: [] },
  });
  let raw = "";
  const store = {
    getItem: () => raw || null,
    setItem: (_: string, value: string) => {
      raw = value;
    },
  };
  saveBrief(brief, store);
  const saved = loadBriefs(store)[0]!;
  expect(briefTitle(saved)).toBe(title);
  expect(saved.goal).toBe(goal);
  const text = briefMarkdown(saved);
  expect(text.startsWith("# " + title)).toBe(true);
  expect(text.split("**下一步**")).toHaveLength(2);
  expect(text).toContain("二楼只在周五开放。 [2.1]");
  expect(text.indexOf("最新追问")).toBeLessThan(text.indexOf("原始分析"));
  expect(text.indexOf("原始分析")).toBeLessThan(text.indexOf(draft.passages[0]!.text));
  expect(text.split("改在周四呢？")).toHaveLength(2);
  const preview = workflowExample(saved);
  expect(preview).toContain(title);
  expect(preview).toContain("第 2 轮检索：二楼开放时间");
  for (const sensitive of [
    brief.note,
    "个人背景",
    "未核查的推测",
    "改在周四呢？",
    a.version.content,
  ])
    expect(preview).not.toContain(sensitive);
});

test("a malformed optional model title cannot discard a correctly anchored reading", () => {
  const io = numberedReading({
    format: "answer",
    question: "怎么查阅？",
    documents: [{ id: "D1", title: "档案馆", text: "馆内查阅", acquiredAt: a.version.acquiredAt }],
  });
  const raw = {
    passages: [{ text: "馆内查阅", citations: [{ document: "D1", first: 1, last: 1 }] }],
    unanswered: [],
  };
  expect(io.resolve({ ...raw, title: "馆内查阅方式" }).title).toBe("馆内查阅方式");
  expect(io.resolve({ ...raw, title: "两行\n标题" })).toEqual(io.resolve(raw));
  expect(() =>
    io.resolve({
      ...raw,
      title: "可用",
      passages: [{ text: "错误", citations: [{ document: "D2", first: 1, last: 1 }] }],
    }),
  ).toThrow();
});
