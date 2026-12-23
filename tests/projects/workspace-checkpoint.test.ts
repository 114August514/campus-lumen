import { targetFor } from "../../src/domain/opportunity-assessment";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import { mentionKey, resolutionMentions } from "../../src/domain/opportunities";
import { resolveOpportunities } from "../../src/server/services/opportunities";
import { expect, test } from "bun:test";
import { createCheckpoint, restoreCheckpoint } from "../../src/domain/workspace-checkpoint";
import type { Requirement } from "../../src/domain/evidence";

const condition: Requirement = {
  id: "r",
  description: "允许个人参加",
  importance: "hard",
  origin: "user",
};
const source = {
  versionId: "a".repeat(64),
  title: "公开来源",
  url: "https://example.org/notice",
  acquiredAt: "2026-12-17T00:00:00Z",
};
const second = { ...source, versionId: "b".repeat(64) };
const requirement = {
  text: "找活动",
  proposal: null,
  confirmed: [condition],
  manual: "",
  answers: {},
};
const comparison = {
  sources: [source, second],
  selected: [source.versionId, second.versionId],
  evaluatedRequirements: [condition],
  results: [
    {
      source,
      state: "done" as const,
      comparison: {
        source,
        textCoverage: "full" as const,
        warnings: [],
        modelStatus: "complete" as const,
        assessments: [
          { requirement: condition, status: "unknown" as const, reason: "待查证", evidence: [] },
        ],
      },
    },
    { source: second, state: "pending" as const },
  ],
};
test("checkpoint preserves completed assessments and treats outstanding requests as interrupted", () => {
  const saved = createCheckpoint(requirement, comparison, "2026-12-17T00:00:00Z");
  expect(saved.comparison.results.map((r) => r.state)).toEqual(["done", "cancelled"]);
  expect(saved.comparison.results[0]?.comparison).toEqual(comparison.results[0]?.comparison);
  expect(restoreCheckpoint(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  expect(comparison.results[1]?.state).toBe("pending");
});
test("checkpoint rejects unsupported formats, inferred confirmed conditions, and mismatched assessment criteria", () => {
  const saved = createCheckpoint(requirement, comparison);
  expect(() => restoreCheckpoint({ ...saved, format: "future-version" })).toThrow();
  expect(() =>
    createCheckpoint(
      {
        ...requirement,
        confirmed: [{ ...condition, origin: "inferred", importance: "unresolved" }],
      },
      comparison,
    ),
  ).toThrow();
  expect(() =>
    createCheckpoint(requirement, {
      ...comparison,
      evaluatedRequirements: [{ ...condition, description: "different" }],
    }),
  ).toThrow();
  expect(() =>
    restoreCheckpoint({
      ...saved,
      comparison: { ...saved.comparison, results: [{ source, state: "done" }] },
    }),
  ).toThrow();
});

test("restoring formerly valid aliases separates conflicting editions without losing unrelated work", async () => {
  const captures = ["2026年暑期", "2027年暑期", "另一个项目"].map((title, i) =>
    createSourceVersionFromText(
      { url: "https://example.org/groups/" + i, title, kind: "notice" },
      "| 岗位 | 导师 |\n| --- | --- |\n| " + title + " | Mentor |",
    ),
  );
  const resolution = await resolveOpportunities(captures);
  const keys = captures.map((c) =>
    mentionKey(resolutionMentions(resolution).find((m) => m.source.versionId === c.version.id)!),
  );
  const aliases = [keys.slice(0, 2)];
  const selected = [aliases[0]!.join("|"), keys[2]!];
  const raw = {
    ...createCheckpoint(requirement, comparison),
    comparison: {
      ...comparison,
      opportunity: { resolution, reviews: {}, aliases },
      opportunityAssessment: {
        selected,
        run: {
          selected,
          requirements: [condition],
          results: keys.map((key) => ({ key, state: "pending" })),
        },
      },
    },
  };
  const saved = restoreCheckpoint(raw);
  expect(saved.requirement.text).toBe(requirement.text);
  expect(saved.opportunityReviewChanged).toBe(true);
  expect(saved.comparison.opportunity?.aliases).toEqual([]);
  expect(saved.comparison.opportunityAssessment?.selected).toEqual([keys[2]!]);
  expect(saved.comparison.opportunityAssessment?.run?.results).toEqual([
    { key: keys[2]!, state: "interrupted" },
  ]);
  expect(raw.comparison.opportunity.aliases[0]).toHaveLength(2);
  const invalid = structuredClone(raw);
  invalid.comparison.opportunity.aliases[0]![1] = "missing";
  expect(() => restoreCheckpoint(invalid)).toThrow();
});

test("old saved count cells are rechecked without dropping independent positions or changing the original", async () => {
  const capture = createSourceVersionFromText(
    { url: "https://example.org/old", title: "Old table", kind: "notice" },
    "| Position | Vacancies |\n| --- | --- |\n| A | 2D materials Two |\n| B | Two |",
  );
  const resolution = await resolveOpportunities([capture]);
  const members = resolutionMentions(resolution);
  const scope = members[0]!.scope!;
  const quote = "2D materials Two";
  const start = capture.version.content.indexOf(quote);
  scope.fields.capacity = {
    quote,
    start,
    end: start + quote.length,
    sourceVersionId: capture.version.id,
  };
  scope.rejectedCount = 0;
  const selected = members.map(mentionKey);
  const raw = {
    ...createCheckpoint(requirement, comparison),
    comparison: {
      ...comparison,
      opportunity: { resolution, reviews: {} },
      opportunityAssessment: {
        selected,
        run: {
          selected,
          requirements: [condition],
          results: selected.map((key) => ({ key, state: "pending" })),
        },
      },
    },
  };
  const saved = restoreCheckpoint(raw);
  expect(saved.opportunityReviewChanged).toBe(true);
  expect(saved.comparison.opportunityAssessment?.selected).toEqual([selected[1]!]);
  const updated = saved.comparison.opportunity!;
  expect(targetFor(resolutionMentions(updated.resolution)[0]!, updated)).toBeNull();
  expect(scope.fields.capacity.quote).toBe(quote);
  expect(restoreCheckpoint(saved).opportunityReviewChanged).toBeUndefined();
});

test("legacy duplicate labels on one exact excerpt restore once, never accepting a missing field", async () => {
  const c = createSourceVersionFromText(
    { url: "https://example.org/notice", title: "Example", kind: "notice" },
    "Program\nStudents",
  );
  const resolution = await resolveOpportunities([c], async () => ({
    opportunities: [
      {
        kind: "program",
        titleQuote: "Program",
        organizerQuote: null,
        periodQuote: null,
        fields: { eligibility: "Students", prerequisites: "Students" },
      },
    ],
  }));
  const m = resolutionMentions(resolution)[0]!;
  const key = mentionKey(m);
  const opportunity = { resolution, reviews: {}, accepted: [key] };
  const target = targetFor(m, opportunity)!;
  const row = {
    requirementId: condition.id,
    status: "unknown",
    basis: "model",
    reason: "未说明",
    citations: ["eligibility", "prerequisites"],
  };
  const assessment = {
    request: { target, requirements: [condition] },
    modelStatus: "complete",
    rows: [row],
  };
  const run = {
    selected: [key],
    requirements: [condition],
    results: [{ key, state: "completed", assessment }],
  };
  const raw = {
    ...createCheckpoint(requirement, comparison),
    comparison: { ...comparison, opportunity, opportunityAssessment: { selected: [key], run } },
  };
  const saved = restoreCheckpoint(raw);
  expect(
    saved.comparison.opportunityAssessment?.run?.results[0]?.assessment?.rows[0]?.citations,
  ).toEqual(["eligibility"]);
  row.citations = ["eligibility", "supervisor"];
  expect(() => restoreCheckpoint(raw)).toThrow();
  row.citations = ["eligibility", "eligibility"];
  expect(() => restoreCheckpoint(raw)).toThrow();
});
