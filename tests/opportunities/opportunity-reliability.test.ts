import {
  entails,
  denial,
  contradicts,
  wrongPeriod,
  insufficient,
} from "../domain/semantic-fixture";
import { expect, test } from "bun:test";
import { createSourceVersionFromText, type Capture } from "../../src/domain/acquisition";
import { compatiblePeriods } from "../../src/domain/participation";
import { detectComparisonWarnings, groundAssessments } from "../../src/domain/comparison";
import { verifiesEvidence, type Requirement } from "../../src/domain/evidence";
import {
  retryFailedSource,
  appendOpportunityPage,
  canGroupAliases,
  mentionKey,
  OpportunityCheckpoint,
  OpportunityResolution,
  reconcileStoredOpportunity,
  resolutionMentions,
} from "../../src/domain/opportunities";
import { targetFor } from "../../src/domain/opportunity-assessment";
import { assessOpportunity } from "../../src/server/services/opportunity-assessment";
import { resolveOpportunities } from "../../src/server/services/opportunities";
import { createApp } from "../../src/server/app";

const save = (id: string, text: string) =>
  createSourceVersionFromText(
    { url: "https://example.org/" + id, title: id, kind: "notice" },
    text,
  );
const table = (name: string, period: string, eligibility = "") =>
  save(
    "table",
    [
      "| 岗位 | 参与时间 | 申请条件 |",
      "| --- | --- | --- |",
      "| " + name + " | " + period + " | " + eligibility + " |",
    ].join("\n"),
  );
const requirement = (description: string): Requirement => ({
  id: "r",
  description,
  origin: "user",
  importance: "hard",
});
async function request(c: Capture, description: string) {
  const resolution = await resolveOpportunities([c]);
  const target = targetFor(resolutionMentions(resolution)[0]!, { resolution, reviews: {} })!;
  return { target, requirements: [requirement(description)] };
}
const draft = (titleQuote: string, fields = {}) => ({
  kind: "position",
  titleQuote,
  organizerQuote: null,
  periodQuote: null,
  fields,
});

test("the model receives the entire time relation and no year is reinterpreted by the app", async () => {
  const c = table("实验室助理", "2027年暑期");
  const conditions = [
    "避开2026年暑期",
    "2026年暑期之后参加",
    "2026年暑期或次年暑期都可以",
    "2026年暑期及之后每年暑期都可以",
    "summer 2026 or later",
    "2026年暑期或2027年暑期",
  ];
  for (const description of conditions) {
    const grounded = groundAssessments(
      c.version,
      [requirement(description)],
      {
        assessments: [
          {
            requirementId: "r",
            status: "met",
            interpretation: entails,
            reason: "符合时间安排",
            quotes: ["2027年暑期"],
          },
        ],
      },
      c.version.content.length,
    );
    expect(detectComparisonWarnings(grounded)).toEqual([]);
    const input = await request(c, description);
    let sent = "";
    const result = await assessOpportunity(c, input, async ({ requirements }) => {
      sent = requirements[0]!.description;
      return {
        assessments: [
          {
            requirementId: "r",
            status: "met",
            interpretation: entails,
            reason: "符合时间安排",
            citations: ["timing"],
          },
        ],
      };
    });
    expect(sent).toBe(description);
    expect(result.rows[0]).toMatchObject({ status: "met", basis: "model" });
  }
});

test("graduation does not erase a historical warning or change the attendance target", async () => {
  const old = table("暑研", "Summer 2026");
  for (const description of [
    "2027年暑期参加，2028年毕业",
    "2028年毕业，2027年暑期参加",
    "参加2027年暑期研究",
    "2027 年暑期",
    "Summer 2027",
  ]) {
    const grounded = groundAssessments(
      old.version,
      [requirement(description)],
      {
        assessments: [
          {
            requirementId: "r",
            status: "violated",
            interpretation: wrongPeriod(description, "Summer 2026"),
            reason: "往期信息",
            quotes: ["Summer 2026"],
          },
        ],
      },
      old.version.content.length,
    );
    const warnings = detectComparisonWarnings(grounded);
    expect(warnings[0]?.code).toBe("historical-period");
    expect(verifiesEvidence(warnings[0]!.evidence[0]!, old.version)).toBe(true);
    const result = await assessOpportunity(old, await request(old, description), async () => ({
      assessments: [
        {
          requirementId: "r",
          status: "violated",
          interpretation: wrongPeriod(description, "Summer 2026"),
          reason: "往期信息",
          citations: ["timing"],
        },
      ],
    }));
    expect(result.rows[0]).toMatchObject({
      status: "violated",
      basis: "guardrail",
      citations: ["timing"],
    });
  }
});

test("long identifiers cannot introduce dates into source or opportunity judgments", async () => {
  const c = table("项目编号202601", "2027年暑期");
  const answer = await assessOpportunity(c, await request(c, "2027年暑期参加"), async () => ({
    assessments: [
      {
        requirementId: "r",
        status: "met",
        interpretation: entails,
        reason: "参与时间明确",
        citations: ["timing"],
      },
    ],
  }));
  expect(answer.rows[0]).toMatchObject({ basis: "model", status: "met" });
  const id = table("项目编号202701", "");
  const missing = await assessOpportunity(id, await request(id, "2027年暑期参加"), async () => ({
    assessments: [
      {
        requirementId: "r",
        status: "unknown",
        interpretation: insufficient,
        reason: "缺少时间",
        citations: [],
      },
    ],
  }));
  expect(missing.rows[0]?.status).toBe("unknown");
});

test("precise attendance labels survive a shared cohort in suggestions, aliases and old checkpoints", async () => {
  const dates = ["2027年7月1日至15日", "2027年8月1日至15日"];
  const captures = dates.map((date, i) =>
    save("event" + i, "研究计划\n大学甲\n2027年暑期\n参与时间 " + date),
  );
  const resolution = await resolveOpportunities(captures, async (source) => ({
    opportunities: [
      {
        kind: "program",
        titleQuote: "研究计划",
        organizerQuote: "大学甲",
        periodQuote: "2027年暑期",
        fields: { timing: dates[captures.findIndex((c) => c.version.id === source.id)] },
      },
    ],
  }));
  const members = resolutionMentions(resolution);
  expect(members).toHaveLength(2);
  expect(canGroupAliases(members)).toBe(false);
  expect(resolution.proposals.map((p) => p.status)).toEqual(["single-source", "single-source"]);
  const saved = { resolution, reviews: {}, aliases: [members.map(mentionKey)] };
  expect(OpportunityCheckpoint.safeParse(saved).success).toBe(false);
  expect(reconcileStoredOpportunity(saved).aliases).toEqual([]);
  const old = {
    ...resolution,
    proposals: [
      { ...resolution.proposals[0]!, status: "possible-match" as const, mentions: members },
    ],
  };
  const restored = reconcileStoredOpportunity({
    resolution: old,
    reviews: { [old.proposals[0]!.id]: "same-opportunity" },
  });
  expect(restored.reviews).toEqual({});
  expect(restored.resolution.proposals).toHaveLength(2);
});

test("a claim needs a direct predicate and its own subject within a cited clause", async () => {
  for (const [description, quote, reason, proposed, expected, interpretation] of [
    [
      "计算机专业优先",
      "计算机专业可申请，物理专业优先",
      "计算机优先",
      "met",
      "unknown",
      insufficient,
    ],
    ["化学专业优先", "化学专业可申请，生物专业优先", "化学优先", "met", "unknown", insufficient],
    ["计算机专业优先", "物理专业可申请，计算机专业优先", "计算机优先", "met", "met", entails],
    [
      "允许远程参加",
      "本科生均可申请",
      "原文未对远程参加作出限制，故可以远程参加",
      "met",
      "unknown",
      insufficient,
    ],
    ["允许远程参加", "远程说明会，允许线下参加", "可远程参加", "met", "unknown", insufficient],
    ["允许远程参加", "允许远程参加", "明文允许", "met", "met", entails],
    [
      "允许远程参加",
      "禁止远程参加",
      "必须线下",
      "violated",
      "violated",
      denial("远程参加", "禁止远程参加"),
    ],
    ["允许二年级学生申请", "本次开题申报面向二、三年级学生", "可申请", "met", "met", entails],
    [
      "允许四年级学生申请",
      "本次开题申报面向二、三年级学生",
      "可申请",
      "met",
      "unknown",
      insufficient,
    ],
    ["允许个人报名", "可个人报名，鼓励组队", "个人可报名", "met", "met", entails],
    ["允许个人报名", "仅限团队报名", "原文没有提到个人报名", "met", "unknown", contradicts],
  ] as const) {
    const c = table("任务", "", quote);
    const answer = await assessOpportunity(c, await request(c, description), async () => ({
      assessments: [
        {
          requirementId: "r",
          status: proposed,
          interpretation,
          reason,
          citations: ["eligibility"],
        },
      ],
    }));
    expect(answer.rows[0]?.status).toBe(expected);
  }
});

test("title prefixes cannot discard the fields of longer numbered roles", async () => {
  const names = ["岗位1", "岗位10", "岗位11"];
  const mentors = ["导师甲", "导师乙", "导师丙"];
  const c = save("roles", names.map((name, i) => name + " " + mentors[i]).join("\n"));
  const page = await resolveOpportunities([c], async () => ({
    opportunities: names.map((name, i) => draft(name, { supervisor: mentors[i] })),
  }));
  expect(resolutionMentions(page).map((m) => m.scope?.fields.supervisor?.quote)).toEqual(mentors);
  const plain = await resolveOpportunities([c], async () => ({
    opportunities: names.map((name) => draft(name)),
  }));
  expect(resolutionMentions(plain).map((m) => m.title.quote)).toEqual(names);
});

test("a saturated, unanchored prose window exposes an unresolved range and resumes past it", async () => {
  const c = save(
    "many",
    [...Array.from({ length: 12 }, (_, i) => "实验室" + (i + 1) + " 实习助理"), "专职研究员"].join(
      "\n",
    ),
  );
  const first = await resolveOpportunities([c], async () => ({
    opportunities: Array.from({ length: 12 }, () => draft("实习助理")),
  }));
  const s = first.sources[0]!;
  expect(s).toMatchObject({ limitReached: true, textCoverage: "partial", unanchoredCount: 12 });
  const cursor = s.coverage!.through;
  expect(cursor).toBeGreaterThan(0);
  expect(cursor).toBeLessThan(c.version.content.indexOf("专职研究员"));
  const saved = OpportunityCheckpoint.parse(
    JSON.parse(JSON.stringify({ resolution: first, reviews: {} })),
  );
  const next = await resolveOpportunities(
    [c],
    async (input) => ({
      opportunities: input.content.includes("专职研究员") ? [draft("专职研究员")] : [],
    }),
    undefined,
    cursor,
  );
  const done = appendOpportunityPage(saved, next).resolution;
  expect(resolutionMentions(done)[0]!.title.start).toBe(c.version.content.indexOf("专职研究员"));
  expect(done.sources[0]).toMatchObject({
    textCoverage: "partial",
    unanchoredCount: 12,
    coverage: { through: c.version.content.length },
  });
});

test("a missing or unreadable snapshot does not suppress valid pages or acquire invented metadata", async () => {
  const c = save(
    "saved",
    [
      "| 岗位 | 导师 |",
      "| --- | --- |",
      ...Array.from({ length: 13 }, (_, i) => "| 岗位" + i + " | 甲 |"),
    ].join("\n"),
  );
  const gone = "f".repeat(64),
    corrupt = "e".repeat(64);
  const app = createApp({
    comparisonSources: {
      list: async () => [c],
      get: async (id) => {
        if (id === corrupt) throw new Error("sensitive storage path");
        return id === c.version.id ? c : null;
      },
    },
  });
  const send = (versionIds: string[]) =>
    app.request("/api/opportunities/resolve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ versionIds }),
    });
  const versionIds = [gone, c.version.id, corrupt];
  const response = await send(versionIds);
  expect(response.status).toBe(200);
  const raw = await response.json();
  expect(JSON.stringify(raw)).not.toContain("sensitive storage path");
  const resolution = OpportunityResolution.parse(raw);
  expect(resolution.versionIds).toEqual(versionIds);
  expect(resolution.sources.map((s) => s.source.versionId)).toEqual([c.version.id]);
  expect(resolution).toMatchObject({ unavailableVersionIds: [gone, corrupt] });
  const next = await resolveOpportunities([c], undefined, undefined, 12);
  const restored = OpportunityCheckpoint.parse(
    appendOpportunityPage({ resolution, reviews: {} }, next),
  );
  expect(restored.resolution).toMatchObject({ unavailableVersionIds: [gone, corrupt] });
  expect(resolutionMentions(restored.resolution)).toHaveLength(13);
  expect((await send([gone])).status).toBe(404);
  expect(
    OpportunityResolution.safeParse({
      ...resolution,
      unavailableVersionIds: [c.version.id, gone, corrupt],
    }).success,
  ).toBe(false);
});

test("a separate caveat about exceptions does not erase an explicitly supported study requirement", async () => {
  const c = table("实习", "", "At least 18 months of study at selection.");
  const input = await request(c, "选拔时须已完成至少18个月的学习");
  for (const [reason, status, interpretation] of [
    ["选拔时明确要求至少18个月的学习；未提及例外或折算方式。", "met", entails],
    ["材料未提及学习时长，推测可以。", "unknown", insufficient],
  ] as const) {
    const result = await assessOpportunity(c, input, async () => ({
      assessments: [
        { requirementId: "r", status: "met", interpretation, reason, citations: ["eligibility"] },
      ],
    }));
    expect(result.rows[0]?.status).toBe(status);
  }
});

test("identity respects precise titles and does not treat embedded cohort codes as periods", () => {
  expect(
    compatiblePeriods([
      { title: "交流 2027年7月1日", period: "2027" },
      { title: "交流 2027年8月1日", period: "2027" },
    ]),
  ).toBe(false);
  expect(
    compatiblePeriods([
      { title: "面向2028届毕业生", timing: "2027年暑期" },
      { title: "面向2028届毕业生", timing: "2027年暑期" },
    ]),
  ).toBe(true);
});

test("retrying one failed source preserves the other selected evidence and confirmed attribution", async () => {
  const sources = [save("a", "视觉研究"), save("b", "计算项目")];
  const first = await resolveOpportunities(sources, async (v) => {
    if (v.id === sources[1]!.version.id) throw new Error("provider timeout");
    return { opportunities: [draft(v.content)] };
  });
  const accepted = [mentionKey(resolutionMentions(first)[0]!)];
  const saved = { resolution: first, accepted, reviews: {} };
  const fixed = await resolveOpportunities([sources[1]!], async (v) => ({
    opportunities: [draft(v.content)],
  }));
  const result = retryFailedSource(saved, fixed);
  expect(result.accepted).toEqual(accepted);
  expect(resolutionMentions(result.resolution)).toHaveLength(2);
  expect(result.resolution.versionIds).toEqual(first.versionIds);
  expect(() => retryFailedSource(result, fixed)).toThrow();
});
