import { expect, test } from "bun:test";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import { groundAssessments, recoverComparison } from "../../src/domain/comparison";
import { createApp } from "../../src/server/app";
import { assessOpportunity } from "../../src/server/services/opportunity-assessment";
import { compareSnapshot } from "../../src/server/services/comparison";
import { resolveOpportunities } from "../../src/server/services/opportunities";
import { resolutionMentions } from "../../src/domain/opportunities";
import { targetFor, retryConditions } from "../../src/domain/opportunity-assessment";
import { supportedStatus, type Interpretation } from "../../src/domain/semantic-assessment";
import { entails, insufficient, both, contradicts, denial, outside } from "./semantic-fixture";

const capture = createSourceVersionFromText(
  { url: "https://example.org/test", kind: "notice", title: "Example" },
  "| Position | Conditions | Requirements |\n| --- | --- | --- |\n| Example | A | Evidence A |\n| Other | B | Evidence B |",
);
const requirement = {
  id: "a",
  description: "条件 A",
  origin: "user" as const,
  importance: "hard" as const,
};
const requirements = [requirement];
const versionId = capture.version.id;
const item = {
  requirementId: "a",
  status: "met" as const,
  reason: "Evidence is relevant.",
  interpretation: entails,
};
const proposed = { assessments: [{ ...item, citations: ["eligibility"] }] };
const sourceDraft = { assessments: [{ ...item, quotes: ["Evidence A"] }] };

async function targets() {
  const resolution = await resolveOpportunities([capture]);
  return resolutionMentions(resolution).map((m) => targetFor(m, { resolution, reviews: {} })!);
}

test("only consistent, applicable interpretations can support a definite status", () => {
  const interpretations: Interpretation[] = [
    entails,
    denial("A", "B"),
    both,
    insufficient,
    outside,
  ];
  for (const status of ["met", "violated", "conflicting", "unknown"] as const) {
    const accepted = interpretations.map((i) => supportedStatus(status, i, "A", ["B"]));
    expect(accepted.filter((v) => v !== "unknown")).toEqual(status === "unknown" ? [] : [status]);
    expect(supportedStatus(status, { ...entails, applicability: "different" }, "A", ["B"])).toBe(
      "unknown",
    );
  }
});

test("model drafts lacking a contract, conflicting with it or naming absent fields cannot confer support", async () => {
  const target = (await targets())[0]!;
  const sibling = { ...requirement, id: "b" };
  for (const broken of [
    { ...item, interpretation: undefined, citations: ["eligibility"] },
    { ...item, interpretation: insufficient, citations: ["eligibility"] },
    { ...item, interpretation: contradicts, citations: ["eligibility"] },
    {
      ...item,
      interpretation: { ...entails, applicability: "different" },
      citations: ["eligibility"],
    },
    { ...item, citations: ["deadline"] },
  ]) {
    const result = await assessOpportunity(
      capture,
      { target, requirements: [requirement, sibling] },
      async () => ({
        assessments: [broken, { ...item, requirementId: "b", citations: ["eligibility"] }],
      }),
    );
    expect(result.rows.map((r) => r.status)).toEqual(["unknown", "met"]);
  }
  for (const interpretation of [outside, insufficient, contradicts]) {
    const result = groundAssessments(
      capture.version,
      requirements,
      { assessments: [{ ...item, interpretation, quotes: ["Evidence A"] }] },
      capture.version.content.length,
    );
    expect(result[0]?.status).toBe("unknown");
  }
});

test("neither path reads semantic decisions from the words of the explanation or from the client", async () => {
  const target = (await targets())[0]!;
  for (const reason of [
    "明确符合。未说明例外。",
    "No exceptions stated.",
    "記載なし。",
    "Sin detalles adicionales.",
  ]) {
    const result = await assessOpportunity(capture, { target, requirements }, async () => ({
      assessments: [{ ...item, reason, citations: ["eligibility"] }],
    }));
    expect(result.rows[0]).toMatchObject({ basis: "model", status: "met", reason });
  }
  const app = createApp({
    comparisonSources: { list: async () => [capture], get: async () => capture },
  });
  const send = (url: string, body: unknown) =>
    app.request("/api/" + url + "/assess", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const old = [{ ...requirement, description: "2027年暑期参加" }];
  for (const [route, body] of [
    ["comparison", { versionId, requirements: old }],
    ["opportunities", { target, requirements: old }],
  ] as const) {
    expect((await send(route, body)).status).toBe(503);
    expect((await send(route, { ...body, previous: proposed })).status).toBe(400);
  }
});

test("replay never applies an old assessment to a changed requirement or role", async () => {
  const [first, second] = await targets();
  const prior = await assessOpportunity(
    capture,
    { target: first!, requirements },
    async () => proposed,
  );
  let calls = 0;
  const run = async () => {
    calls++;
    return { assessments: [] };
  };
  for (const request of [
    { target: second!, requirements },
    { target: first!, requirements: [{ ...requirement, description: "条件 B" }] },
  ]) {
    const fresh = await assessOpportunity(capture, request, run, undefined, undefined, prior);
    expect(fresh.rows[0]?.status).toBe("unknown");
  }
  const comparison = await compareSnapshot(
    capture,
    { versionId, requirements },
    async () => sourceDraft,
  );
  const fresh = await compareSnapshot(
    capture,
    { versionId, requirements: [{ ...requirement, importance: "soft" }] },
    run,
    undefined,
    comparison,
  );
  expect(fresh.assessments[0]?.status).toBe("unknown");
  expect(calls).toBe(3);
});

test("a negative claim cannot borrow its counterevidence from a different field or condition", () => {
  expect(supportedStatus("violated", contradicts, "A", ["B"])).toBe("unknown");
  expect(supportedStatus("violated", denial("C", "B"), "A", ["B"])).toBe("unknown");
  expect(supportedStatus("violated", denial("A", "C"), "A", ["B"])).toBe("unknown");
  expect(supportedStatus("violated", denial("A", "B"), "A", ["B"])).toBe("violated");
});

test("invalid counterevidence can be retried without retrying genuine uncertainty", async () => {
  const target = (await targets())[0]!;
  const sibling = { ...requirement, id: "b" };
  const checked = await assessOpportunity(
    capture,
    { target, requirements: [requirement, sibling] },
    async () => ({
      assessments: [
        {
          ...item,
          status: "violated",
          interpretation: denial("A", "Evidence B"),
          citations: ["eligibility"],
        },
        {
          ...item,
          requirementId: "b",
          status: "unknown",
          interpretation: insufficient,
          citations: [],
        },
      ],
    }),
  );
  expect(checked.modelStatus).toBe("partial");
  expect(retryConditions(checked)).toEqual(requirements);
});

test("a comparison refresh failure retains only the previous, unchanged condition", async () => {
  const prior = await compareSnapshot(
    capture,
    { versionId, requirements },
    async () => sourceDraft,
  );
  const added = { ...requirement, id: "new" };
  const saved = recoverComparison(prior, prior.source, [...requirements, added]);
  expect(saved?.assessments.map((a) => a.status)).toEqual(["met", "unknown"]);
  expect(saved?.modelStatus).toBe("unavailable");
  expect(
    recoverComparison(prior, prior.source, [{ ...requirement, description: "changed" }]),
  ).toBeUndefined();
  expect(
    recoverComparison(prior, { ...prior.source, versionId: "f".repeat(64) }, requirements),
  ).toBeUndefined();
});
