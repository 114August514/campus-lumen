import assert from "node:assert/strict";
import { createApp } from "../../src/server/app";
import { verifiesEvidence, type Requirement } from "../../src/domain/evidence";
import {
  deriveOpportunityCandidates,
  mentionKey,
  OpportunityCheckpoint,
  OpportunityResolution,
  resolutionMentions,
  type OpportunityMention,
} from "../../src/domain/opportunities";
import {
  aggregateStatus,
  evidenceOf,
  matchesRequest,
  OpportunityAssessment,
  targetFor,
  type Citation,
  type MatchStatus,
} from "../../src/domain/opportunity-assessment";
import { createCheckpoint, restoreCheckpoint } from "../../src/domain/workspace-checkpoint";
import { checkTables } from "./tables";
import { provider, type RunMode } from "./provider";
import { snapshot, versions, type Scenario } from "./versions";

const condition = (id: string, description: string): Requirement => ({
  id,
  description,
  importance: "hard",
  origin: "user",
});
const deadline = condition("deadline", "报名及创意提交截止时间为2027年1月3日23:59");
const individual = condition("individual", "允许个人报名");
const summer = condition("summer", "参加2027年暑期研究");
const advisor = condition("advisor", "明确列出导师姓名");
const background = condition("background", "申请条件中明确写明计算机背景优先");
const checks = [
  {
    name: "research",
    title: /FuSEP|Future Scientist/iu,
    requirements: [
      condition("local", "中国大陆的中科大在读本科生可参加"),
      condition("fees", "免收学费"),
    ],
  },
  {
    name: "historical",
    title: /暑期大学生研究计划/u,
    requirements: [summer, condition("year", "允许二年级学生申请")],
  },
  {
    name: "internship",
    title: /Technical Student/iu,
    requirements: [condition("study", "选拔时须已完成至少18个月的学习")],
  },
  { name: "competition", title: /3D打印创新设计大赛/u, requirements: [individual, deadline] },
  { name: "announcement", title: /3D打印创新设计大赛/u, requirements: [individual, deadline] },
] satisfies { name: Scenario; title: RegExp; requirements: Requirement[] }[];

async function exercise(mode: RunMode, directory?: string) {
  const table = await checkTables();
  const captures = await Promise.all([
    snapshot("complete"),
    ...checks.map((c) => snapshot(c.name)),
  ]);
  const gateway = await provider(mode, directory);
  const app = createApp({
    comparisonSources: {
      list: async () => captures,
      get: async (id) => captures.find((c) => c.version.id === id) ?? null,
    },
    opportunityAnalyzer: gateway.opportunityAnalyzer,
    opportunityAssessor: gateway.opportunityAssessor,
  });
  const start = performance.now();
  const failed: string[] = [];
  async function post(operation: string, body: unknown) {
    const response = await app.request("/api/opportunities/" + operation, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 200, operation + " HTTP " + response.status);
    return response.json();
  }
  async function resolve(names: Scenario[]) {
    const versionIds = names.map((name) => versions[name]);
    const resolution = OpportunityResolution.parse(await post("resolve", { versionIds }));
    assert.deepEqual(resolution.versionIds, versionIds);
    for (const s of resolution.sources)
      console.log(
        JSON.stringify({
          phase: "resolve",
          version: s.source.versionId,
          acquiredAt: s.source.acquiredAt,
          state: s.state,
          mentions: s.mentionCount,
          unanchored: s.unanchoredCount,
        }),
      );
    return resolution;
  }
  // Explicit test-operator choices for pinned versions. No product auto-confirm.
  const prose = await resolve(["research", "historical", "internship"]);
  const competition = await resolve(["competition", "announcement"]);
  const tasks: {
    label: string;
    member: OpportunityMention;
    value: OpportunityCheckpoint;
    requirements: Requirement[];
  }[] = [];
  const answers = new Map<string, OpportunityAssessment>();
  for (const [index, requirements] of [
    [0, [advisor, background, summer]],
    [2, [advisor, background, summer]],
    [54, [advisor, condition("physics", "申请背景要求包括物理")]],
  ] as const) {
    tasks.push({
      label: "row" + (index + 1),
      member: resolutionMentions(table.resolution)[index]!,
      value: table,
      requirements: [...requirements],
    });
  }
  const contestants: OpportunityMention[] = [];
  for (const check of checks) {
    const resolution = check.requirements.includes(individual) ? competition : prose;
    const matches = resolutionMentions(resolution).filter(
      (m) => m.source.versionId === versions[check.name] && check.title.test(m.title.quote),
    );
    if (matches.length !== 1) {
      failed.push(check.name + ": missing or ambiguous title");
      continue;
    }
    const member = matches[0]!;
    const accepted = [mentionKey(member)];
    const value = OpportunityCheckpoint.parse({ resolution, reviews: {}, accepted });
    if (resolution === competition) contestants.push(member);
    tasks.push({ label: check.name, member, value, requirements: check.requirements });
  }
  let grouped: OpportunityCheckpoint | undefined;
  if (contestants.length === 2) {
    const keys = contestants.map(mentionKey);
    const state = OpportunityCheckpoint.safeParse({
      resolution: competition,
      reviews: {},
      accepted: keys,
      aliases: [keys],
    });
    if (state.success) {
      grouped = state.data;
      assert.equal(
        deriveOpportunityCandidates(grouped).find((c) => c.identityStatus === "user-grouped")
          ?.mentions.length,
        2,
      );
      assert.equal(
        deriveOpportunityCandidates({ ...grouped, aliases: [] }).length,
        deriveOpportunityCandidates(grouped).length + 1,
      );
    } else failed.push("competition: incompatible aliases");
  }
  let firstMs: number | undefined;
  async function worker() {
    while (tasks.length) {
      const { label, member, value, requirements } = tasks.shift()!;
      try {
        const target = targetFor(member, value);
        assert(target, "missing attribution");
        const capture = captures.find((c) => c.version.id === member.source.versionId)!;
        const request = { target, requirements };
        const answer = OpportunityAssessment.parse(await post("assess", request));
        assert(matchesRequest(answer, request), "different request");
        for (const e of [
          member.title,
          member.organizer,
          member.period,
          ...Object.values(target.scope.fields),
        ])
          if (e) assert(verifiesEvidence(e, capture.version), "unanchored extraction");
        for (const row of answer.rows)
          for (const key of row.citations)
            assert(
              verifiesEvidence(evidenceOf(target, key)!, capture.version),
              "unanchored assessment",
            );
        if (answer.modelStatus !== "complete" && answer.modelStatus !== "not-needed")
          failed.push(label + ": incomplete model answer");
        else firstMs ??= Math.round(performance.now() - start);
        answers.set(label, answer);
        console.log(
          JSON.stringify({
            label,
            status: answer.modelStatus,
            rows: answer.rows.map((r) => [r.requirementId, r.status, r.citations]),
          }),
        );
      } catch {
        failed.push(label + ": missing or mismatched scoped evidence");
      }
    }
  }
  await Promise.all([worker(), worker()]);
  // A correct status citing a different real cell is still a failed check.
  let checked = 0;
  const expectResult = (
    name: string,
    id: string,
    status: MatchStatus,
    keys: Citation[],
    pattern?: RegExp,
  ) => {
    const answer = answers.get(name);
    const row = answer?.rows.find((r) => r.requirementId === id);
    checked++;
    if (!answer || !row || row.status !== status)
      failed.push(name + "/" + id + " expected " + status);
    else if (
      keys.length &&
      !row.citations.some(
        (key) =>
          keys.includes(key) &&
          (!pattern || pattern.test(evidenceOf(answer.request.target, key)!.quote)),
      )
    )
      failed.push(name + "/" + id + " wrong evidence");
  };
  for (const name of ["row1", "row3", "row55"])
    expectResult(name, "advisor", "met", ["supervisor"]);
  for (const name of ["row1", "row3"]) expectResult(name, "summer", "unknown", []);
  expectResult("row1", "background", "met", ["eligibility"], /computer science.+preferred/iu);
  expectResult("row3", "background", "unknown", []);
  expectResult("row55", "physics", "met", ["eligibility"], /physics/iu);
  expectResult("historical", "summer", "violated", ["title", "timing"], /2026年暑期/u);
  expectResult("historical", "year", "met", ["eligibility", "prerequisites"], /二、三年级/u);
  expectResult(
    "research",
    "local",
    "unknown",
    ["documents", "eligibility", "prerequisites"],
    /passport|visa|international students?/iu,
  );
  expectResult("research", "fees", "met", ["cost"], /waived.+tuition/iu);
  expectResult(
    "internship",
    "study",
    "met",
    ["prerequisites", "eligibility"],
    /18 months.+selection/iu,
  );
  for (const name of ["competition", "announcement"]) {
    expectResult(name, "individual", "met", ["eligibility"], /个人报名/u);
    expectResult(name, "deadline", "met", ["deadline"], /2027年0?1月0?3日\s*23:59/u);
  }
  if (grouped && answers.has("competition") && answers.has("announcement")) {
    const selected = [
      deriveOpportunityCandidates(grouped).find((c) => c.identityStatus === "user-grouped")!.id,
    ];
    const requirements = [individual, deadline];
    const results = contestants.map((m) => ({
      key: mentionKey(m),
      state: "completed" as const,
      assessment: answers.get(
        m.source.versionId === versions.competition ? "competition" : "announcement",
      )!,
    }));
    const checkpoint = createCheckpoint(
      { text: "", proposal: null, confirmed: requirements, manual: "", answers: {} },
      {
        sources: competition.sources.map((s) => s.source),
        selected: competition.versionIds,
        results: [],
        evaluatedRequirements: [],
        opportunity: grouped,
        opportunityAssessment: { selected, run: { selected, requirements, results } },
      },
    );
    const saved = restoreCheckpoint(JSON.parse(JSON.stringify(checkpoint)));
    const restored = saved.comparison.opportunityAssessment!.run!;
    assert.equal(restored.results.length, 2);
    const afterRestore = requirements.map((_, i) =>
      aggregateStatus(restored.results.map((r) => r.assessment?.rows[i]?.status)),
    );
    if (afterRestore.some((status) => status !== "met"))
      failed.push("competition: restored status mismatch");
    console.log(JSON.stringify({ manualGroup: "competition", afterRestore }));
  }
  console.log(
    JSON.stringify({
      mode,
      elapsedMs: Math.round(performance.now() - start),
      firstMs,
      ...gateway.stats(),
      answers: answers.size,
      checked,
      failed,
    }),
  );
  if (failed.length || answers.size !== 8) process.exitCode = 1;
}

const [mode, directory] = process.argv.slice(2);
try {
  if (!mode || mode === "--tables") await checkTables();
  else if (mode === "--live" || mode === "--replay" || mode === "--live-missing")
    await exercise(mode, directory);
  else throw new Error("Expected --tables, --live, --live-missing or --replay");
} catch (error) {
  console.error(error instanceof Error ? error.message.slice(0, 180) : "Acceptance check failed");
  process.exitCode = 1;
}
