import { expect, test } from "bun:test";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import {
  followUpSelection,
  contextScope,
  scopedHistoryTurns,
  synthesisInputs,
  validSynthesis,
  type Synthesis,
  briefSources,
  choiceStatus,
  nextSteps,
  opportunityBrief,
  sourceBrief,
  type Brief,
} from "../../src/domain/brief";
import { briefMarkdown, loadBriefs, removeBrief, saveBrief } from "../../src/domain/brief-file";
import { mentionKey, resolutionMentions } from "../../src/domain/opportunities";
import { targetFor } from "../../src/domain/opportunity-assessment";
import { createApp } from "../../src/server/app";
import { candidateSource } from "../../src/server/services/comparison";
import { resolveOpportunities } from "../../src/server/services/opportunities";
import { assessOpportunity } from "../../src/server/services/opportunity-assessment";
import { entails } from "../domain/semantic-fixture";
import type { BriefResponder } from "../../src/ai/brief";

const c = createSourceVersionFromText(
  { url: "https://example.org/projects", title: "研究机会", kind: "notice" },
  "| 岗位 | 申请条件 | 导师 |\n| --- | --- | --- |\n| 视觉研究 | 本科在读 | 甲 |\n| 声学 | 其他岗位的要求 | 乙 |",
);
const source = candidateSource(c);
const requirements = [
  {
    id: "student",
    importance: "hard" as const,
    origin: "user" as const,
    description: "本科可申请",
  },
];
const answer = {
  passages: [{ text: "原文限定本科在读。", references: ["1.3"] }],
  unanswered: ["是否还有年级要求？"],
};

async function example() {
  const value = { resolution: await resolveOpportunities([c]), reviews: {} };
  const m = resolutionMentions(value.resolution)[0]!;
  const selected = [mentionKey(m)];
  const target = targetFor(m, value)!;
  const assessment = await assessOpportunity(c, { target, requirements }, async () => ({
    assessments: [
      {
        requirementId: "student",
        status: "met",
        interpretation: entails,
        reason: "允许本科在读学生",
        citations: ["eligibility"],
      },
    ],
  }));
  const brief = opportunityBrief("寻找暑研", value, {
    selected,
    requirements,
    results: [{ key: selected[0]!, state: "completed", assessment }],
  });
  brief.note = "个人备忘，不发模型";
  return { brief, target, contexts: briefSources(brief).map((s) => s.context!) };
}
function ask(respond: BriefResponder) {
  const app = createApp({
    comparisonSources: {
      get: async (id) => (id === c.version.id ? c : null),
      list: async () => [c],
    },
    briefResponder: respond,
  });
  return (body: unknown) =>
    app.request("/api/brief/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
}

test("an opportunity brief can be saved, reopened and downloaded with exact provenance", async () => {
  const { brief } = await example();
  expect(choiceStatus(brief.choices[0]!, 0)).toBe("met");
  expect(nextSteps(brief)).toHaveLength(1);
  brief.completed = [0];
  brief.turns = [{ question: "条件是什么？", answer }];
  let raw = "";
  const store = {
    getItem: () => raw || null,
    setItem: (_: string, v: string) => {
      raw = v;
    },
  };
  saveBrief(brief, store);
  const saved = loadBriefs(store)[0]!;
  expect(saved).toEqual(brief);
  const content = briefMarkdown(saved);
  expect(briefSources(saved)[0]?.member.source.versionId).toBe(c.version.id);
  expect(content).not.toContain(c.version.id);
  for (const text of [
    source.url,
    "[1.3]",
    "本科在读",
    "个人备忘",
    "[x]",
    "是否还有年级要求？",
    "追问",
  ])
    expect(content).toContain(text);
  expect(content).not.toContain("其他岗位的要求");
  expect(removeBrief(brief.id, store)).toHaveLength(0);
  expect(loadBriefs(store)).toEqual([]);
});

test("a question sends only the selected verified scope and this question, rejecting new references", async () => {
  const { contexts, brief } = await example();
  const question = "这份资料列了哪些条件？";
  let sent = "";
  const send = ask(async (input) => {
    sent = JSON.stringify(input);
    return answer;
  });
  expect((await send({ question, contexts, note: brief.note })).status).toBe(400);
  expect((await send({ question, contexts })).status).toBe(200);
  expect(sent).toContain("本科在读");
  for (const secret of [brief.note, "其他岗位的要求", "本科可申请", "寻找暑研"])
    expect(sent).not.toContain(secret);
  const invented = ask(async () => ({
    passages: [{ text: "无依据", references: ["99.1"] }],
    unanswered: [],
  }));
  expect((await invented({ question, contexts })).status).toBe(502);
});

test("a changed quote or an unissued prose scope never reaches the model", async () => {
  const { target } = await example();
  let calls = 0;
  const send = ask(async () => {
    calls++;
    return answer;
  });
  const check = (data: unknown) => send({ question: "核对", contexts: [{ number: 1, data }] });
  const altered = structuredClone(target);
  altered.scope.fields.eligibility!.quote = "其他要求";
  expect((await check({ mode: "opportunity", target: altered })).status).toBe(422);
  expect(
    (
      await check({
        mode: "opportunity",
        target: { ...target, proseReviewed: true, scope: { ...target.scope, origin: "prose" } },
      })
    ).status,
  ).toBe(422);
  expect(
    (
      await check({
        mode: "source",
        versionId: c.version.id,
        excerpts: [altered.scope.fields.eligibility],
      })
    ).status,
  ).toBe(422);
  expect(calls).toBe(0);
});

test("source brief keeps incomplete choices and plans next actions without asserting eligibility", async () => {
  const { target } = await example();
  const second = candidateSource(
    createSourceVersionFromText(
      { url: "https://example.org/unavailable", title: "缺失", kind: "notice" },
      "Old snapshot",
    ),
  );
  const brief = sourceBrief("比较", requirements, [
    {
      source,
      comparison: {
        source,
        modelStatus: "complete",
        textCoverage: "full",
        assessments: [
          {
            requirement: requirements[0]!,
            status: "unknown",
            reason: "需要核对",
            evidence: [target.title],
          },
        ],
        warnings: [],
      },
    },
    { source: second },
  ]);
  expect(nextSteps(brief).some((s) => s.includes("补全"))).toBe(true);
  expect(briefSources(brief)[1]?.context).toBeUndefined();
  expect(briefMarkdown(brief)).toContain("待核验");
  const good = briefSources(brief)[0]!.context!;
  const send = ask(async (input) => {
    expect(input.sources[0]!.passages[0]!.quote).toBe("视觉研究");
    return { passages: [], unanswered: ["另需哪些材料？"] };
  });
  expect((await send({ contexts: [good], question: "后续材料" })).status).toBe(200);
});

test("malformed local content cannot be overwritten on read failure or stored as a script link", async () => {
  const { brief } = await example();
  let wrote = false;
  const store = {
    getItem: () => "not valid",
    setItem: () => {
      wrote = true;
    },
  };
  expect(() => saveBrief(brief, store)).toThrow();
  expect(wrote).toBe(false);
  const broken: Brief = structuredClone(brief);
  broken.choices[0]!.members[0]!.source.url = "javascript:void(0)";
  expect(() =>
    loadBriefs({ getItem: () => JSON.stringify([broken]), setItem: () => {} }),
  ).toThrow();
});

test("one authorized synthesis excludes private content, validates references and survives export", async () => {
  const { brief } = await example();
  brief.openQuestions = ["不要发送这个问题"];
  brief.turns = [{ question: "不发送历史", answer }];
  const parsed = synthesisInputs(brief, "只授权这段背景");
  if (!parsed.success) throw new Error("invalid input");
  const data = parsed.data;
  const statement = { text: "查证后再选择", refs: ["E1.3"] };
  const report: Synthesis = {
    summary: statement,
    table: [{ label: "资格", cells: [statement] }],
    actions: [statement],
    searches: [{ question: "是否接受本科生？", query: "研究项目 申请资格 公告" }],
  };
  let calls = 0,
    sent = "";
  const app = createApp({
    comparisonSources: { get: async () => c, list: async () => [c] },
    briefAuthor: async (input) => {
      calls++;
      sent = JSON.stringify(input);
      return report;
    },
  });
  const post = (body: unknown) =>
    app.request("/api/brief/synthesize", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  expect((await post({ ...data, turns: brief.turns })).status).toBe(400);
  expect(
    (await post({ ...data, requirements: [{ ...requirements[0], importance: "unresolved" }] }))
      .status,
  ).toBe(400);
  expect((await post({ ...data, groups: [[1], [1]] })).status).toBe(400);
  expect(calls).toBe(0);
  expect((await post(data)).status).toBe(200);
  expect(calls).toBe(1);
  for (const text of ["只授权这段背景", "本科可申请", "E1.3", "本科在读"])
    expect(sent).toContain(text);
  for (const text of [brief.note, brief.goal, "不发送历史", "不要发送这个问题", "其他岗位的要求"])
    expect(sent).not.toContain(text);
  const md = briefMarkdown({ ...brief, synthesis: report });
  expect(md).toContain("## 决策摘要");
  expect(md).toContain("## 横向比较");
  expect(md).toContain("## 优先行动");
  expect(md).toContain("研究项目 申请资格 公告");
  const target = data.contexts[0]!;
  const extended = { ...data, groups: [[1], [2]], contexts: [target, { ...target, number: 2 }] };
  expect(validSynthesis(report, extended)).toBe(false);
  const row = { label: "资格", cells: [statement, { ...statement, refs: ["E2.3"] }] };
  expect(validSynthesis({ ...report, table: [row] }, extended)).toBe(true);
  expect(
    validSynthesis({ ...report, table: [{ ...row, cells: [statement, statement] }] }, extended),
  ).toBe(false);
  report.summary = { ...statement, refs: ["E8.1"] };
  expect((await post(data)).status).toBe(502);
});

test("brief follow-up forwards recent history while keeping strict evidence citation checks", async () => {
  const capture = createSourceVersionFromText(
    { url: "https://example.edu/summer", title: "暑研通知", kind: "public-discovery" },
    "本项目免学费，实习期为六星期，截止时间为5月10日。",
  );
  const excerpt = {
    sourceVersionId: capture.version.id,
    start: 0,
    end: 26,
    quote: capture.version.content,
  };
  let seenHistory: unknown;
  const app = createApp({
    sourceStore: {
      get: async (id) => (id === capture.version.id ? capture : null),
      save: async () => ({ created: false }),
    },
    briefResponder: async (input) => {
      seenHistory = input.history;
      return {
        passages: [{ text: "报名截止时间为5月10日。", references: ["1.1"] }],
        unanswered: [],
      };
    },
  });
  const response = await app.request("/api/brief/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question: "那刚才说的那个项目什么时候截止？",
      history: [{ question: "这个项目收学费吗？", answer: "该项目免学费，为期六周。" }],
      contexts: [
        { number: 1, data: { mode: "source", versionId: capture.version.id, excerpts: [excerpt] } },
      ],
    }),
  });
  expect(response.status).toBe(200);
  expect(seenHistory).toEqual([
    { question: "这个项目收学费吗？", answer: "该项目免学费，为期六周。" },
  ]);

  const brief = sourceBrief(
    "暑研比较",
    [{ id: "c1", description: "免学费", origin: "user", importance: "hard" }],
    [
      {
        source: {
          versionId: capture.version.id,
          url: capture.source.url,
          title: capture.source.title,
          acquiredAt: capture.version.acquiredAt,
        },
        comparison: {
          source: {
            versionId: capture.version.id,
            url: capture.source.url,
            title: capture.source.title,
            acquiredAt: capture.version.acquiredAt,
          },
          modelStatus: "complete",
          textCoverage: "full",
          warnings: [],
          assessments: [
            {
              requirement: { id: "c1", description: "免学费", origin: "user", importance: "hard" },
              status: "met",
              reason: "免学费",
              evidence: [
                { sourceVersionId: capture.version.id, start: 0, end: 6, quote: "本项目免学费" },
              ],
            },
          ],
        },
      },
    ],
    new Map([
      [
        capture.version.id,
        [{ sourceVersionId: capture.version.id, start: 7, end: 15, quote: "实习期为六星期，" }],
      ],
    ]),
  );
  const quotes = briefSources(brief)[0]!.quotes.map((q) => q.evidence.quote);
  expect(quotes).toContain("本项目免学费");
  expect(quotes).toContain("实习期为六星期，");

  // Extra evidence beyond COMPARISON_TEXT_LIMIT (16,000 chars) must be dropped so follow-up/synthesis never 422s.
  const briefWithLate = sourceBrief(
    "暑研比较",
    [{ id: "c1", description: "免学费", origin: "user", importance: "hard" }],
    [
      {
        source: {
          versionId: capture.version.id,
          url: capture.source.url,
          title: capture.source.title,
          acquiredAt: capture.version.acquiredAt,
        },
        comparison: {
          source: {
            versionId: capture.version.id,
            url: capture.source.url,
            title: capture.source.title,
            acquiredAt: capture.version.acquiredAt,
          },
          modelStatus: "complete",
          textCoverage: "partial",
          warnings: [],
          assessments: [
            {
              requirement: { id: "c1", description: "免学费", origin: "user", importance: "hard" },
              status: "met",
              reason: "免学费",
              evidence: [
                { sourceVersionId: capture.version.id, start: 0, end: 6, quote: "本项目免学费" },
              ],
            },
          ],
        },
      },
    ],
    new Map([
      [
        capture.version.id,
        [
          {
            sourceVersionId: capture.version.id,
            start: 16005,
            end: 16013,
            quote: "超界后的正文引文",
          },
        ],
      ],
    ]),
  );
  expect(briefSources(briefWithLate)[0]!.quotes.map((q) => q.evidence.quote)).toEqual([
    "本项目免学费",
  ]);

  // Legacy saved brief whose findings.evidence itself contains an out-of-16K span must also filter it out of model context
  // while preserving the raw finding evidence locally.
  const longText = "本项目免学费。".repeat(2400) + "超界后的正文引文";
  const longCapture = createSourceVersionFromText(
    { url: "https://example.edu/long", title: "长通知", kind: "public-discovery" },
    longText,
  );
  const lateStart = longText.indexOf("超界后的正文引文");
  const legacyFindingBrief: Brief = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    mode: "source",
    goal: "旧记录",
    requirements: [{ id: "c1", description: "免学费", origin: "user", importance: "hard" }],
    choices: [
      {
        name: "长通知",
        members: [
          {
            source: {
              versionId: longCapture.version.id,
              url: longCapture.source.url,
              title: longCapture.source.title,
              acquiredAt: longCapture.version.acquiredAt,
            },
            findings: [
              {
                status: "met",
                reason: "旧记录带超界引文",
                evidence: [
                  {
                    sourceVersionId: longCapture.version.id,
                    start: 0,
                    end: 6,
                    quote: "本项目免学费",
                  },
                  {
                    sourceVersionId: longCapture.version.id,
                    start: lateStart,
                    end: lateStart + 8,
                    quote: "超界后的正文引文",
                  },
                ],
              },
            ],
            incomplete: true,
          },
        ],
      },
    ],
    openQuestions: [],
    completed: [],
    note: "",
    turns: [],
  };
  const legacySource = briefSources(legacyFindingBrief)[0]!;
  expect(legacyFindingBrief.choices[0]!.members[0]!.findings[0]!.evidence).toHaveLength(2);
  expect(legacySource.context?.data.mode).toBe("source");
  if (legacySource.context?.data.mode === "source") {
    expect(legacySource.context.data.excerpts.map((e) => e.quote)).toEqual(["本项目免学费"]);
  }
  const askLongApp = createApp({
    sourceStore: {
      get: async (id) => (id === longCapture.version.id ? longCapture : null),
      save: async () => ({ created: false }),
    },
    briefResponder: async () => ({
      passages: [{ text: "免学费。", references: ["1.1"] }],
      unanswered: [],
    }),
  });
  const askLongRes = await askLongApp.request("/api/brief/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "收学费吗？", contexts: [legacySource.context] }),
  });
  expect(askLongRes.status).toBe(200);
});

test("brief follow-up history is isolated by exact source scope and handles legacy turns conservatively", () => {
  const ctxA = {
    number: 1,
    data: {
      mode: "source" as const,
      versionId: "1".repeat(64),
      excerpts: [{ sourceVersionId: "1".repeat(64), start: 0, end: 4, quote: "来源甲文" }],
    },
  };
  const ctxB = {
    number: 2,
    data: {
      mode: "source" as const,
      versionId: "2".repeat(64),
      excerpts: [{ sourceVersionId: "2".repeat(64), start: 0, end: 4, quote: "来源乙文" }],
    },
  };
  const scopeAB = contextScope([ctxA, ctxB]);
  const scopeA = contextScope([ctxA]);
  const turns: Brief["turns"] = [
    {
      question: "来源B的津贴是多少？",
      answer: { passages: [], unanswered: ["来源B未写明津贴"] },
      sourceScope: scopeAB,
    },
    {
      question: "来源A免学费吗？",
      answer: { passages: [{ text: "来源A免学费。", references: ["1.1"] }], unanswered: [] },
      sourceScope: scopeA,
    },
    {
      question: "旧记录里的追问（无 sourceScope）",
      answer: { passages: [{ text: "旧记录回答。", references: ["1.1"] }], unanswered: [] },
    },
  ];

  // Shrinking selection from [A, B] to [A] must exclude the [A, B] unanswered turn and legacy unscoped turn,
  // while keeping normal multi-turn follow-up turns asked within the exact same [A] scope.
  expect(scopedHistoryTurns(turns, [ctxA]).map((t) => t.question)).toEqual(["来源A免学费吗？"]);
  expect(scopedHistoryTurns(turns, [ctxA, ctxB]).map((t) => t.question)).toEqual([
    "来源B的津贴是多少？",
  ]);
  // Order of selected sources does not break scope matching.
  expect(scopedHistoryTurns(turns, [ctxB, ctxA]).map((t) => t.question)).toEqual([
    "来源B的津贴是多少？",
  ]);
});

test("scope restoration preserves empty selection, falls back to the last recorded turn, and never adds a new source", async () => {
  const { brief, contexts } = await example();
  expect(followUpSelection(brief).contexts).toEqual(contexts);
  const scoped = {
    ...brief,
    turns: [{ question: "资格", answer, sourceScope: contextScope(contexts) }],
  };
  expect(followUpSelection(scoped).contexts).toEqual(contexts);
  expect(followUpSelection({ ...scoped, followUpScope: [] }).contexts).toEqual([]);
  expect(followUpSelection({ ...brief, turns: [{ question: "资格", answer }] })).toEqual({
    contexts: [],
    missing: true,
  });
  expect(followUpSelection({ ...scoped, followUpScope: ["1:unavailable"] })).toEqual({
    contexts: [],
    missing: true,
  });
});
