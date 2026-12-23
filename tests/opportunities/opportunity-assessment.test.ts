import {
  entails,
  contradicts,
  both,
  insufficient,
  outside,
  wrongPeriod,
} from "../domain/semantic-fixture";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scopeReceipts } from "../../src/server/scope-receipts";
import { test, expect } from "bun:test";
import { createSourceVersionFromText, type Capture } from "../../src/domain/acquisition";
import {
  mentionKey,
  resolutionMentions,
  type OpportunityCheckpoint,
} from "../../src/domain/opportunities";
import {
  aggregateStatus,
  candidatesFor,
  evidenceOf,
  matchesRequest,
  mergeRetry,
  needsRetry,
  reconcileWorkspace,
  retryConditions,
  OpportunityAssessmentRequest,
  targetFor,
  validCitations,
  validWorkspace,
  type AssessmentWorkspace,
} from "../../src/domain/opportunity-assessment";
import {
  assessOpportunity,
  verifiesTarget,
} from "../../src/server/services/opportunity-assessment";
import { createApp } from "../../src/server/app";
import { resolveOpportunities } from "../../src/server/services/opportunities";
import { restoreCheckpoint } from "../../src/domain/workspace-checkpoint";
import type { Requirement } from "../../src/domain/evidence";
import type { OpportunityAssessor } from "../../src/ai/opportunity-assessment";

const save = (id: string, text: string) =>
  createSourceVersionFromText(
    { url: "https://example.org/" + id, title: id, kind: "notice" },
    text,
  );
const header = "| Position | Supervisor | Requirements | Period |\n| --- | --- | --- | --- |";
const roles = save(
  "notice",
  [
    "ALL applicants need a passport and visa.",
    header,
    "| Imaging | Lin | Physics only | Summer 2026 |",
    "| Networks | Yu | | |",
  ].join("\n"),
);
const req = (id: string, description: string): Requirement => ({
  id,
  description,
  importance: "hard",
  origin: "user",
});
const advisor = req("a", "有明确导师");
const summer = req("s", "2027 年暑期参加");
const local = req("l", "中国大陆在读本科生可参加");
const draft = (requirementId: string, status: string, ...citations: string[]) => ({
  requirementId,
  status,
  reason: "模型提议",
  citations,
  interpretation:
    status === "met"
      ? entails
      : status === "violated"
        ? contradicts
        : status === "conflicting"
          ? both
          : insufficient,
});
const unsubstantiated = (id: string, status: string, key: string) => ({
  ...draft(id, status, key),
  interpretation: insufficient,
});
const savedSummer = (target: OpportunityAssessmentRequest["target"]) =>
  assessOpportunity(roles, { target, requirements: [summer] }, async () => ({
    assessments: [
      {
        ...draft("s", "violated", "timing"),
        interpretation: wrongPeriod(summer.description, "Summer 2026"),
      },
    ],
  }));
const valid: OpportunityAssessor = async () => ({ assessments: [draft("a", "met", "supervisor")] });

async function targets(c: Capture = roles) {
  const resolution = await resolveOpportunities([c]);
  const value = { resolution, reviews: {} };
  return resolutionMentions(resolution).map((m) => targetFor(m, value)!);
}
function endpoint(c: Capture, opportunityAssessor?: OpportunityAssessor) {
  const app = createApp({
    comparisonSources: { get: async () => c, list: async () => [c] },
    ...(opportunityAssessor ? { opportunityAssessor } : {}),
  });
  return (body: unknown) =>
    app.request("/api/opportunities/assess", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    });
}

test("model input contains only confirmed conditions and this row's evidence", async () => {
  const target = (await targets())[1]!;
  const prior = await assessOpportunity(roles, { target, requirements: [summer] }, async () => ({
    assessments: [
      { ...draft("s", "unknown"), interpretation: { ...insufficient, concern: "time" } },
    ],
  }));
  const result = await assessOpportunity(
    roles,
    { target, requirements: [advisor, local, summer] },
    async (input) => {
      expect(input).toEqual({
        requirements: [advisor, local],
        evidence: { title: "Networks", supervisor: "Yu" },
      });
      return {
        assessments: [
          draft("a", "met", "supervisor"),
          draft("l", "met", "eligibility"),
          draft("s", "met", "title"),
        ],
      };
    },
    undefined,
    undefined,
    prior,
  );
  expect(result.rows.map((r) => r.status)).toEqual(["met", "unknown", "unknown"]);
  expect(result.rows[1]?.citations).toEqual([]);
  expect(result.rows[2]?.basis).toBe("guardrail");
  expect(evidenceOf(target, "supervisor")?.start).toBe(roles.version.content.indexOf("Yu"));
});

test("reopening the snapshot prevents forged row, field label, version, and prose substitutions", async () => {
  const [first, second] = await targets();
  let calls = 0;
  const request = endpoint(roles, async (input) => {
    calls++;
    return valid(input);
  });
  const send = (target: unknown) => request({ target, requirements: [advisor] });
  const swapped = structuredClone(second!);
  swapped.scope.fields.eligibility = first!.scope.fields.eligibility!;
  expect((await send(swapped)).status).toBe(400);
  swapped.scope.start = first!.scope.start;
  expect((await send(swapped)).status).toBe(422);
  const spoofed = structuredClone(first!);
  spoofed.scope.fields.supervisor = first!.scope.fields.eligibility!;
  expect((await send(spoofed)).status).toBe(422);
  expect(
    (await send({ ...first, scope: { ...first!.scope, origin: "prose" }, proseReviewed: true }))
      .status,
  ).toBe(422);
  expect((await send({ ...second, title: { ...second!.title, quote: "Invented" } })).status).toBe(
    422,
  );
  const other = (await targets(save("other", roles.version.content)))[0]!;
  expect((await send(other)).status).toBe(404);
  const corrupt = structuredClone(roles);
  corrupt.version.content += "changed";
  expect((await endpoint(corrupt, valid)({ target: first, requirements: [advisor] })).status).toBe(
    404,
  );
  expect(calls).toBe(0);
  expect((await send(first)).status).toBe(200);
  expect(calls).toBe(1);
});

test("unsupported, unresolved, duplicate and excessive conditions are rejected before model calls", async () => {
  const target = (await targets())[0]!;
  const request = endpoint(roles);
  expect((await request({ target, requirements: [advisor] })).status).toBe(503);
  for (const requirements of [
    [],
    [advisor, advisor],
    [{ ...advisor, origin: "inferred" }],
    [{ ...advisor, importance: "unresolved" }],
    Array.from({ length: 13 }, (_, i) => req(String(i), "condition")),
  ]) {
    expect((await request({ target, requirements })).status).toBe(400);
  }
  expect(
    OpportunityAssessmentRequest.safeParse({
      target,
      requirements: [advisor],
      sourceText: "whole page",
    }).success,
  ).toBe(false);
});

test("prose needs explicit confirmation, and positions cannot take a field from another line", async () => {
  const c = save("prose", "Research assistant (mentor A)\nProgrammer (mentor B)");
  const resolution = await resolveOpportunities([c], async () => ({
    opportunities: ["Research assistant", "Programmer"].map((titleQuote, i) => ({
      titleQuote,
      kind: "position",
      organizerQuote: null,
      periodQuote: null,
      fields: { supervisor: i ? "mentor B" : "mentor A" },
    })),
  }));
  const [a, b] = resolutionMentions(resolution);
  expect(targetFor(a!, { resolution, reviews: {} })).toBeNull();
  const target = targetFor(a!, { resolution, reviews: {}, accepted: [mentionKey(a!)] })!;
  expect(verifiesTarget(c, target)).toBe(true);
  expect(
    (
      await endpoint(
        c,
        valid,
      )({ target: { ...target, proseReviewed: false }, requirements: [advisor] })
    ).status,
  ).toBe(400);
  const other = b!.scope!.fields.supervisor!;
  const bad = {
    ...target,
    scope: { ...target.scope, end: other.end, fields: { supervisor: other } },
  };
  expect((await endpoint(c, valid)({ target: bad, requirements: [advisor] })).status).toBe(422);
});

test("unsupported, duplicate and incomplete verdicts never become a match or a conflict", async () => {
  const target = (await targets())[0]!;
  for (const assessments of [
    [draft("a", "met")],
    [draft("a", "met", "topic")],
    [draft("a", "violated", "title", "topic")],
    [draft("a", "met", "title"), draft("a", "met", "title")],
    [draft("a", "conflicting", "title", "title")],
    [draft("a", "conflicting", "title")],
    [draft("other", "met", "eligibility")],
  ]) {
    const r = await assessOpportunity(roles, { target, requirements: [advisor] }, async () => ({
      assessments,
    }));
    expect(r.rows[0]).toMatchObject({ status: "unknown", citations: [] });
  }
  const c = await assessOpportunity(roles, { target, requirements: [advisor] }, async () => ({
    assessments: [draft("a", "conflicting", "title", "eligibility")],
  }));
  expect(c.rows[0]?.status).toBe("conflicting");
});

test("scoped year and visitor risks survive model outage, cancellation propagates", async () => {
  const target = (await targets())[0]!;
  const request = { target, requirements: [advisor, summer] };
  const fallback = await assessOpportunity(
    roles,
    request,
    async () => {
      throw new Error("provider unavailable");
    },
    undefined,
    undefined,
    await savedSummer(target),
  );
  expect(fallback.modelStatus).toBe("unavailable");
  expect(fallback.rows.map((r) => r.status)).toEqual(["unknown", "violated"]);
  expect(fallback.rows[1]?.citations).toEqual(["timing"]);
  const controller = new AbortController();
  await expect(
    assessOpportunity(
      roles,
      request,
      async (input) => {
        controller.abort();
        return valid(input);
      },
      controller.signal,
    ),
  ).rejects.toThrow();
  const c = save("visitor", header + "\n| Visitor | Li | Passport Data Page | Summer 2027 |");
  const visitorRequest = { target: (await targets(c))[0]!, requirements: [local] };
  const previous = await assessOpportunity(c, visitorRequest, async () => ({
    assessments: [{ ...draft("l", "unknown", "eligibility"), interpretation: outside }],
  }));
  const visitor = await assessOpportunity(
    c,
    visitorRequest,
    undefined,
    undefined,
    undefined,
    previous,
  );
  expect(visitor.rows[0]).toMatchObject({
    status: "unknown",
    basis: "guardrail",
    citations: ["eligibility"],
  });
  expect(visitor.modelStatus).toBe("not-needed");
});

test("conflicts remain distinct from missing data for a reviewed group", () => {
  expect(aggregateStatus(["met", "violated", undefined])).toBe("conflicting");
  expect(aggregateStatus(["unknown", "conflicting"])).toBe("conflicting");
  expect(aggregateStatus(["met", undefined])).toBe("unknown");
  expect(aggregateStatus(["violated", "unknown"])).toBe("unknown");
  expect(aggregateStatus(["met", "met"])).toBe("met");
  expect(aggregateStatus(["violated"])).toBe("violated");
});

test("restored runs retain finished members, mark pending interrupted and reject changed evidence or groups", async () => {
  const other = save("other", header + "\n| Vision | Jun | Physics only | Summer 2026 |");
  const resolution = await resolveOpportunities([roles, other]);
  const group = resolutionMentions(resolution).filter((m) => m.title.quote !== "Networks");
  const selected = [group.map(mentionKey).join("|")];
  const value: OpportunityCheckpoint = {
    resolution,
    reviews: {},
    aliases: [group.map(mentionKey)],
  };
  expect(candidatesFor(value, selected)).toHaveLength(1);
  const member = group.find((m) => m.source.versionId === roles.version.id)!;
  const request = { target: targetFor(member, value)!, requirements: [advisor] };
  const assessment = await assessOpportunity(roles, request, valid);
  expect(matchesRequest(assessment, { ...request, requirements: [summer] })).toBe(false);
  const state: AssessmentWorkspace = {
    selected,
    run: {
      selected,
      requirements: [advisor],
      results: group.map((m) =>
        m === member
          ? { key: mentionKey(m), state: "completed", assessment }
          : { key: mentionKey(m), state: "pending" },
      ),
    },
  };
  expect(validWorkspace(value, state)).toBe(true);
  expect(validWorkspace({ ...value, aliases: [] }, state)).toBe(false);
  const checkpoint = {
    format: "campus-lumen-workspace-v1",
    savedAt: new Date().toISOString(),
    requirement: { text: "", proposal: null, confirmed: [advisor], manual: "", answers: {} },
    comparison: {
      sources: [],
      selected: [],
      results: [],
      evaluatedRequirements: [],
      opportunity: value,
      opportunityAssessment: state,
    },
  };
  const saved = restoreCheckpoint(checkpoint).comparison.opportunityAssessment!;
  expect(saved.run?.results.map((r) => r.state).sort()).toEqual(["completed", "interrupted"]);
  expect(saved.run?.results.filter(needsRetry)).toHaveLength(1);
  const forged = structuredClone(checkpoint);
  forged.comparison.opportunityAssessment.run!.results.find(
    (r) => r.assessment,
  )!.assessment!.request.target.title.quote = "Spoofed";
  expect(() => restoreCheckpoint(forged)).toThrow();
});

test("a reviewed program cannot borrow exact excerpts from the next program, even across a restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "scope-receipts-"));
  try {
    const c = save("prose", "Project One: A. Mentor A\nProject Two: B. Mentor B");
    const app = () =>
      createApp({
        scopeReceipts: scopeReceipts(directory),
        comparisonSources: { get: async () => c, list: async () => [c] },
        opportunityAnalyzer: async () => ({
          opportunities: ["One", "Two"].map((name, i) => ({
            titleQuote: "Project " + name,
            kind: "program",
            organizerQuote: null,
            periodQuote: null,
            fields: { supervisor: i ? "Mentor B" : "Mentor A" },
          })),
        }),
        opportunityAssessor: valid,
      });
    const post = (path: string, body: unknown) =>
      app().request("/api/opportunities/" + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const initial = await post("resolve", { versionIds: [c.version.id] });
    const resolution = (await initial.json()) as OpportunityCheckpoint["resolution"];
    const [first, next] = resolutionMentions(resolution);
    const target = targetFor(first!, { resolution, reviews: {}, accepted: [mentionKey(first!)] })!;
    expect((await post("assess", { target, requirements: [advisor] })).status).toBe(200);
    const other = next!.scope!.fields.supervisor!;
    const mixed = {
      ...target,
      scope: { ...target.scope, end: other.end, fields: { supervisor: other } },
    };
    expect((await post("assess", { target: mixed, requirements: [advisor] })).status).toBe(422);
    expect((await readdir(directory)).every((f) => /^[a-f0-9]{64}$/u.test(f))).toBe(true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("time disagreement is visible, and an institution name alone cannot settle local eligibility", async () => {
  const c = save("time", header + "\n| Summer 2026 USTC | A | Students | 2027 年 7 月 |");
  const target = (await targets(c))[0]!;
  const answer = await assessOpportunity(
    c,
    { target, requirements: [summer, local] },
    async () => ({
      assessments: [
        draft("s", "conflicting", "title", "timing"),
        { ...draft("l", "met", "title"), interpretation: outside },
      ],
    }),
  );
  expect(answer.rows[0]).toMatchObject({ status: "conflicting", citations: ["title", "timing"] });
  expect(answer.rows[1]).toMatchObject({ status: "unknown", basis: "guardrail" });
});

test("model-side abort is an outage, distinct from a user abort", async () => {
  const target = (await targets())[0]!;
  const response = await assessOpportunity(
    roles,
    { target, requirements: [summer, advisor] },
    async () => {
      throw new DOMException("upstream stopped", "AbortError");
    },
    new AbortController().signal,
    undefined,
    await savedSummer(target),
  );
  expect(response.modelStatus).toBe("unavailable");
  expect(response.rows[0]?.status).toBe("violated");
  expect(retryConditions(response)).toEqual([advisor]);
});

test("partial drafts preserve valid siblings, retry only gaps and distinguish genuine unknown", async () => {
  const target = (await targets())[0]!;
  const fees = req("f", "无收费"),
    language = req("k", "法语授课"),
    core = req("e", "物理背景");
  const requirements = [advisor, fees, language, core];
  const result = await assessOpportunity(roles, { target, requirements }, async () => ({
    assessments: [
      draft("a", "met", "supervisor"),
      draft("f", "met", "nonexistent"),
      draft("k", "unknown"),
    ],
  }));
  expect(result.modelStatus).toBe("partial");
  expect(result.rows.map((r) => r.status)).toEqual(["met", "unknown", "unknown", "unknown"]);
  expect(retryConditions(result)).toEqual([fees, core]);
  const fresh = await assessOpportunity(
    roles,
    { target, requirements: [fees, core] },
    async () => ({
      assessments: [draft("f", "unknown"), draft("e", "met", "eligibility")],
    }),
  );
  const merged = mergeRetry(result, fresh);
  expect(merged.modelStatus).toBe("complete");
  expect(merged.rows.map((r) => r.status)).toEqual(["met", "unknown", "unknown", "met"]);
  expect(merged.rows[0]).toEqual(result.rows[0]!);
  expect(() => mergeRetry(result, result)).toThrow();
  const empty = await assessOpportunity(roles, { target, requirements }, async () => ({
    assessments: [],
  }));
  expect(retryConditions(empty)).toEqual(requirements);
});

test("revoking one prose attribution keeps other independent results", async () => {
  const c = save("review", "A1\nB2");
  const resolution = await resolveOpportunities([c], async () => ({
    opportunities: ["A1", "B2"].map((titleQuote) => ({
      titleQuote,
      kind: "position",
      organizerQuote: null,
      periodQuote: null,
    })),
  }));
  const selected = resolutionMentions(resolution).map(mentionKey);
  const state: AssessmentWorkspace = {
    selected,
    run: {
      selected,
      requirements: [advisor],
      results: selected.map((key) => ({ key, state: "failed" })),
    },
  };
  const value = { resolution, reviews: {}, accepted: [selected[1]!] };
  const remaining = reconcileWorkspace(value, state);
  expect(remaining.selected).toEqual([selected[1]!]);
  expect(remaining.run?.results).toHaveLength(1);
  expect(validWorkspace(value, remaining)).toBe(true);
});

test("omission in an actual requirements cell cannot establish a negative preference or prohibition", async () => {
  const c = save("omission", header + "\n| Imaging | A | Physics/Optics | |");
  const target = (await targets(c))[0]!;
  const request = {
    target,
    requirements: [req("pref", "明确写明计算机背景优先"), req("remote", "允许远程参加")],
  };
  const r = await assessOpportunity(c, request, async () => ({
    assessments: [
      { ...unsubstantiated("pref", "violated", "eligibility"), reason: "列举物理和光学" },
      {
        ...unsubstantiated("remote", "violated", "eligibility"),
        reason: "申请条件未明确写明远程安排。",
      },
    ],
  }));
  expect(r.rows.map((v) => v.status)).toEqual(["unknown", "unknown"]);
  expect(r.rows.every((v) => v.basis === "guardrail" && v.citations.includes("eligibility"))).toBe(
    true,
  );
  expect(retryConditions(r)).toHaveLength(0);
});

test("omission and unrelated obligations cannot prove or disprove an advertised preference", async () => {
  for (const quote of [
    "Physics/Optics",
    "Must be a student. Physics and optics.",
    "Only enrolled students. Physics preferred.",
  ]) {
    const c = save("ambiguous", header + "\n| Imaging | A | " + quote + " | |");
    const target = (await targets(c))[0]!;
    const requirements = [
      req("yes", "计算机背景优先"),
      req("no", "计算机背景优先"),
      req("remote", "允许远程参加"),
    ];
    const result = await assessOpportunity(c, { target, requirements }, async () => ({
      assessments: [
        unsubstantiated("yes", "met", "eligibility"),
        unsubstantiated("no", "violated", "eligibility"),
        { ...unsubstantiated("remote", "violated", "eligibility"), reason: "未规定远程参加事宜" },
      ],
    }));
    expect(result.rows.map((r) => r.status)).toEqual(["unknown", "unknown", "unknown"]);
    expect(result.rows.every((r) => r.basis === "guardrail")).toBe(true);
  }
  const c = save(
    "clear",
    header +
      "\n| Networks | B | Computer science background is preferred. Remote work available. | |",
  );
  const target = (await targets(c))[0]!;
  const requirements = [
    req("pref", "计算机背景优先"),
    { ...req("remote", "个人偏好远程工作"), importance: "soft" as const },
  ];
  const result = await assessOpportunity(c, { target, requirements }, async () => ({
    assessments: [draft("pref", "met", "eligibility"), draft("remote", "met", "eligibility")],
  }));
  expect(result.rows.map((r) => r.status)).toEqual(["met", "met"]);
});

test("several target summers never trigger a single-year exclusion", async () => {
  const choice = req("years", "2026年暑期或2027年暑期参加");
  const c = save("choice", header + "\n| Lab | Alice | | Summer 2027 |");
  const target = (await targets(c))[0]!;
  const answer = await assessOpportunity(c, { target, requirements: [choice] }, async () => ({
    assessments: [draft("years", "met", "timing")],
  }));
  expect(answer.rows[0]).toMatchObject({ status: "met", basis: "model", citations: ["timing"] });
});

test("unsupported preferences and permission inferred from silence stay unknown", async () => {
  const c = save("subjects", header + "\n| Lab | Alice | Physics preferred. 生物专业优先。 | |");
  const target = (await targets(c))[0]!;
  const requirements = [
    req("a", "明确写明化学背景优先"),
    req("b", "明确写明生物专业优先"),
    req("c", "允许远程参加"),
    req("d", "允许远程参加"),
  ];
  const answer = await assessOpportunity(c, { target, requirements }, async () => ({
    assessments: [
      unsubstantiated("a", "met", "eligibility"),
      draft("b", "met", "eligibility"),
      { ...unsubstantiated("c", "violated", "eligibility"), reason: "未明确要求远程安排" },
      { ...unsubstantiated("d", "met", "title"), reason: "未提到禁止远程，所以允许。" },
    ],
  }));
  expect(answer.rows.map((row) => row.status)).toEqual(["unknown", "met", "unknown", "unknown"]);
  expect(answer.rows.map((row) => row.basis)).toEqual([
    "guardrail",
    "model",
    "guardrail",
    "guardrail",
  ]);
});

test("two field keys pointing to the same source span are a single piece of evidence", async () => {
  const target = structuredClone((await targets())[0]!);
  target.scope.fields.prerequisites = target.scope.fields.eligibility!;
  const row = {
    requirementId: "same",
    status: "met" as const,
    reason: "two labels",
    citations: ["eligibility", "prerequisites"] as ("eligibility" | "prerequisites")[],
  };
  expect(validCitations(target, row)).toBe(false);
  const capture = save("passport", "Research program\nPassport copy");
  const app = createApp({
    comparisonSources: { list: async () => [capture], get: async () => capture },
    opportunityAssessor: async () => ({
      assessments: [{ ...draft("l", "unknown", "eligibility"), interpretation: outside }],
    }),
    opportunityAnalyzer: async () => ({
      opportunities: [
        {
          kind: "program",
          titleQuote: "Research program",
          organizerQuote: null,
          periodQuote: null,
          fields: { eligibility: "Passport copy", documents: "Passport copy" },
        },
      ],
    }),
  });
  const post = (path: string, body: unknown) =>
    app.request("/api/opportunities/" + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const resolution = (await (
    await post("resolve", { versionIds: [capture.version.id] })
  ).json()) as OpportunityCheckpoint["resolution"];
  const m = resolutionMentions(resolution)[0]!;
  const t = targetFor(m, { resolution, reviews: {}, accepted: [mentionKey(m)] });
  const result = await post("assess", { target: t, requirements: [local] });
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({
    rows: [{ status: "unknown", basis: "guardrail", citations: ["eligibility"] }],
  });
});

test("a shared verb cannot support another preference, and explicit waivers differ from silence", async () => {
  const c = save(
    "waiver",
    header + "\n| Lab | Alice | Physics is preferred. IELTS not required. | |",
  );
  const target = (await targets(c))[0]!;
  const requirements = [
    req("pref", "Biology is preferred"),
    req("test", "无需提供雅思成绩"),
    req("remote", "允许远程参加"),
  ];
  const result = await assessOpportunity(c, { target, requirements }, async () => ({
    assessments: [
      unsubstantiated("pref", "met", "eligibility"),
      { ...draft("test", "met", "eligibility"), reason: "原文明示 IELTS not required." },
      { ...unsubstantiated("remote", "violated", "eligibility"), reason: "未明确允许远程参加" },
    ],
  }));
  expect(result.rows.map((r) => r.status)).toEqual(["unknown", "met", "unknown"]);
});
