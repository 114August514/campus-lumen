import { addToSelection } from "../../src/domain/source-batch";
import {
  entails,
  denial,
  both,
  insufficient,
  outside,
  wrongPeriod,
} from "../domain/semantic-fixture";
import { compareSnapshot } from "../../src/server/services/comparison";
import { expect, test } from "bun:test";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import {
  AssessmentDrafts,
  ComparisonRequest,
  detectComparisonWarnings,
  groundAssessments,
} from "../../src/domain/comparison";
import { createApp } from "../../src/server/app";
import { assessCandidate } from "../../src/ai/comparison";
import { createLanguageModel } from "../../src/ai/provider";
import type { Requirement } from "../../src/domain/evidence";

const capture = createSourceVersionFromText(
  { url: "https://example.org/research", title: "Research fixture", kind: "research" },
  "Undergraduates may apply. Applications close in June. Work is on campus.",
);
const requirements: Requirement[] = [
  { id: "eligibility", description: "本科生可以申请", importance: "hard", origin: "user" },
  { id: "remote", description: "必须线上", importance: "hard", origin: "user" },
  { id: "finish", description: "七月结束", importance: "soft", origin: "user" },
  { id: "duration", description: "投入时长", importance: "unresolved", origin: "user" },
];
const drafts = {
  assessments: [
    {
      requirementId: "eligibility",
      status: "met",
      interpretation: entails,
      reason: "本科生可申请",
      quotes: ["Undergraduates may apply."],
    },
    {
      requirementId: "remote",
      status: "violated",
      interpretation: denial("必须线上", "Work is on campus."),
      reason: "要求现场",
      quotes: ["Work is on campus."],
    },
    {
      requirementId: "finish",
      status: "met",
      interpretation: entails,
      reason: "七月结束",
      quotes: ["Ends in July."],
    },
    {
      requirementId: "duration",
      status: "met",
      interpretation: entails,
      reason: "不应判断未确定条件",
      quotes: ["Work is on campus."],
    },
  ],
};
const req = { versionId: capture.version.id, requirements };
const localSources = {
  list: async () => [capture],
  get: async (id: string) => (id === capture.version.id ? capture : null),
};
const request = (body: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

test("retains all user conditions and grounds only exact quotes", () => {
  const rows = groundAssessments(
    capture.version,
    requirements,
    drafts,
    capture.version.content.length,
  );
  expect(rows.map((r) => r.status)).toEqual(["met", "violated", "unknown", "unknown"]);
  expect(rows[0]?.evidence[0]).toMatchObject({
    sourceVersionId: capture.version.id,
    start: 0,
    end: 25,
    quote: "Undergraduates may apply.",
  });
  expect(rows[2]?.evidence).toEqual([]);
});
test("missing, duplicate, conflicting without two distinct quotes, and out-of-window evidence remain unknown", () => {
  const rows = groundAssessments(
    capture.version,
    requirements,
    {
      assessments: [
        drafts.assessments[0],
        drafts.assessments[0],
        {
          requirementId: "remote",
          status: "conflicting",
          interpretation: both,
          reason: "conflict",
          quotes: ["Work is on campus.", "Work is on campus."],
        },
        {
          requirementId: "finish",
          status: "met",
          interpretation: entails,
          reason: "out of scope",
          quotes: ["Work is on campus."],
        },
      ],
    },
    24,
  );
  expect(rows.every((r) => r.status === "unknown")).toBe(true);
});
test("rejects inferred or duplicate requirements and arbitrary version paths", () => {
  expect(
    ComparisonRequest.safeParse({
      ...req,
      requirements: [{ ...requirements[0], origin: "inferred" }],
    }).success,
  ).toBe(false);
  expect(
    ComparisonRequest.safeParse({ ...req, requirements: [requirements[0], requirements[0]] })
      .success,
  ).toBe(false);
  expect(ComparisonRequest.safeParse({ ...req, versionId: "../secret" }).success).toBe(false);
});
test("API compares stored public sources only; model absence and errors remain explicit", async () => {
  const app = createApp({ localSources, candidateAnalyzer: async () => drafts });
  expect(await (await app.request("/api/comparison/sources")).json()).toMatchObject({
    sources: [{ versionId: capture.version.id }],
  });
  const result = await app.request("/api/comparison/assess", request(req));
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({
    source: { versionId: capture.version.id },
    assessments: [
      { status: "met" },
      { status: "violated" },
      { status: "unknown" },
      { status: "unknown" },
    ],
  });
  expect(
    (await app.request("/api/comparison/assess", request({ ...req, versionId: "a".repeat(64) })))
      .status,
  ).toBe(404);
  expect(
    (await createApp({ localSources }).request("/api/comparison/assess", request(req))).status,
  ).toBe(503);
  const failed = await createApp({
    localSources,
    candidateAnalyzer: async () => {
      throw new Error("private key");
    },
  }).request("/api/comparison/assess", request(req));
  expect(failed.status).toBe(502);
  expect(await failed.text()).not.toContain("private key");
});
test("grounded historical warnings survive a transient model failure for unchanged inputs", async () => {
  const historical = createSourceVersionFromText(
    { url: "https://example.org/2026", title: "2026 notice", kind: "notice" },
    "关于2026年暑期大学生研究计划申报的通知。面向本科生开放。",
  );
  const year: Requirement = {
    id: "year",
    description: "项目时间必须是2027年暑期",
    importance: "hard",
    origin: "user",
  };
  const extra: Requirement = {
    id: "mentor",
    description: "需要导师指导",
    importance: "hard",
    origin: "user",
  };
  const saved = await compareSnapshot(
    historical,
    { versionId: historical.version.id, requirements: [year] },
    async () => ({
      assessments: [
        {
          requirementId: year.id,
          status: "violated",
          interpretation: wrongPeriod("2027年暑期", "2026年暑期"),
          reason: "往期信息",
          quotes: ["2026年暑期"],
        },
      ],
    }),
  );
  const app = createApp({
    previous: { source: saved },
    localSources: {
      list: async () => [historical],
      get: async (id: string) => (id === historical.version.id ? historical : null),
    },
    candidateAnalyzer: async () => {
      throw new Error("temporary provider outage");
    },
  });
  const response = await app.request(
    "/api/comparison/assess",
    request({ versionId: historical.version.id, requirements: [year, extra] }),
  );
  expect(response.status).toBe(200);
  const result = (await response.json()) as {
    modelStatus: string;
    warnings: Array<{ code: string }>;
    assessments: Array<{ status: string }>;
  };
  expect(result.modelStatus).toBe("unavailable");
  expect(result.warnings.map((w) => w.code)).toEqual(["historical-period"]);
  expect(result.assessments.map((a) => a.status)).toEqual(["violated", "unknown"]);
  const noModel = await createApp({
    previous: { source: saved },
    localSources: {
      list: async () => [historical],
      get: async (id: string) => (id === historical.version.id ? historical : null),
    },
  }).request(
    "/api/comparison/assess",
    request({ versionId: historical.version.id, requirements: [year, extra] }),
  );
  expect(noModel.status).toBe(200);
  expect(await noModel.json()).toMatchObject({
    modelStatus: "unavailable",
    warnings: [{ code: "historical-period" }],
  });
});

test("AI SDK assessment passes exact snapshot and confirmed conditions through a real loopback protocol fixture", async () => {
  let called = false;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (r) => {
      const body = (await r.json()) as { messages: unknown[] };
      expect(JSON.stringify(body.messages)).toContain("Undergraduates may apply.");
      expect(JSON.stringify(body.messages)).toContain("本科生可以申请");
      called = true;
      return Response.json({
        id: "fixture",
        object: "chat.completion",
        created: 1,
        model: "fixture-model",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: { role: "assistant", content: JSON.stringify(drafts) },
          },
        ],
        usage: { prompt_tokens: 100, completion_tokens: 80, total_tokens: 180 },
      });
    },
  });
  try {
    const model = createLanguageModel({
      baseURL: server.url.href + "v1",
      apiKey: "test-only",
      modelId: "fixture-model",
    });
    const result = await assessCandidate(model, capture.version, requirements);
    expect(called).toBe(true);
    expect(result).toEqual(AssessmentDrafts.parse(drafts));
  } finally {
    server.stop(true);
  }
});

test("flags an explicitly historical summer notice against a hard target year", () => {
  const old = createSourceVersionFromText(
    {
      url: "https://example.org/2026",
      title: "关于2026年暑期大学生研究计划申报的通知",
      kind: "notice",
    },
    "关于2026年暑期大学生研究计划申报的通知。申报对象为二、三年级本科生。",
  );
  const target: Requirement = {
    id: "year",
    description: "项目时间必须是2027年暑期",
    importance: "hard",
    origin: "user",
  };
  const rows = groundAssessments(
    old.version,
    [target],
    {
      assessments: [
        {
          requirementId: "year",
          status: "violated",
          interpretation: wrongPeriod("2027年暑期", "2026年暑期"),
          reason: "往期信息",
          quotes: ["2026年暑期"],
        },
      ],
    },
    old.version.content.length,
  );
  const warnings = detectComparisonWarnings(rows);
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toMatchObject({ code: "historical-period", requirementId: "year" });
  expect(
    old.version.content.slice(warnings[0]!.evidence[0]!.start, warnings[0]!.evidence[0]!.end),
  ).toBe("2026年暑期");
  expect(rows[0]?.status).toBe("violated");
  expect(rows[0]?.reason).toContain("往期信息");
  expect(rows[0]!.evidence).toEqual(warnings[0]!.evidence);
});

test("warns on international visitor passport and visa prerequisites for local undergraduate requirements", () => {
  const international = createSourceVersionFromText(
    { url: "https://example.org/fusep", title: "FuSEP 2027", kind: "program" },
    "FuSEP 2027 welcomes international participants. Upload your Passport Data Page and Visa Application to the incoming office.",
  );
  const local: Requirement = {
    id: "local",
    description: "面向中国大陆/中科大本校大二本科生",
    importance: "hard",
    origin: "user",
  };
  const rows = groundAssessments(
    international.version,
    [local],
    {
      assessments: [
        {
          requirementId: "local",
          status: "unknown",
          interpretation: outside,
          reason: "不能据此认定本地学生可参加",
          quotes: ["international participants", "Passport Data Page", "Visa Application"],
        },
      ],
    },
    international.version.content.length,
  );
  const warnings = detectComparisonWarnings(rows);
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toMatchObject({ code: "eligibility-scope", requirementId: "local" });
  expect(rows[0]?.status).toBe("unknown");
  expect(rows[0]?.reason).toContain("不能据此认定");
  expect(rows[0]!.evidence.length).toBeGreaterThanOrEqual(2);
});

test("does not flag the target summer year or unresolved requirements", () => {
  const current = createSourceVersionFromText(
    { url: "https://example.org/2027", title: "2027 Summer Research", kind: "notice" },
    "2027年暑期科研项目面向本科生开放申请。",
  );
  const target: Requirement = {
    id: "year",
    description: "2027年暑期",
    importance: "hard",
    origin: "user",
  };
  const unresolved: Requirement = {
    id: "unknown",
    description: "中国大陆本校本科生",
    importance: "unresolved",
    origin: "user",
  };
  const rows = groundAssessments(
    current.version,
    [target, unresolved],
    {
      assessments: [
        {
          requirementId: "year",
          status: "met",
          interpretation: entails,
          reason: "同一时期",
          quotes: ["2027年暑期"],
        },
        {
          requirementId: "unknown",
          status: "unknown",
          interpretation: insufficient,
          reason: "未确定",
          quotes: [],
        },
      ],
    },
    current.version.content.length,
  );
  expect(detectComparisonWarnings(rows)).toEqual([]);
});

test("newly acquired versions fill only unoccupied selection slots", () => {
  const selected = ["manual-a", "manual-b", "manual-c"];
  const full = addToSelection(selected, ["manual-b", "new-1", "new-2"]);
  expect(full).toEqual([...selected, "new-1"]);
  expect(addToSelection(full, ["new-3"])).toEqual(full);
});
