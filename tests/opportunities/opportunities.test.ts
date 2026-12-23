import { test, expect } from "bun:test";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import { candidateSource } from "../../src/server/services/comparison";
import {
  deriveOpportunityCandidates,
  OpportunityCheckpoint,
  OpportunityResolution,
  groundOpportunityMentions,
  groupOpportunityMentions,
} from "../../src/domain/opportunities";
import { createApp } from "../../src/server/app";
const fixture = (n: string, text: string) =>
  createSourceVersionFromText({ url: "https://example.org/" + n, title: n, kind: "notice" }, text);
const draft = (
  titleQuote: string,
  organizerQuote: string | null,
  periodQuote: string | null,
  kind = "program",
) => ({ kind, titleQuote, organizerQuote, periodQuote });
const ground = (capture: ReturnType<typeof fixture>, opportunities: unknown[]) =>
  groundOpportunityMentions(capture.version, candidateSource(capture), { opportunities });
test("multiple opportunities per source; unsupported identity is rejected", () => {
  const a = fixture("jobs", "AI internship, ML internship. University A. Summer 2027.");
  const r = ground(a, [
    draft("AI internship", "University A", "Summer 2027"),
    draft("ML internship", "University A", "Summer 2027"),
    draft("Invented project", null, null),
  ]);
  expect(r.mentions.map((m) => m.title.quote)).toEqual(["AI internship", "ML internship"]);
  expect(r.unanchoredCount).toBe(1);
  for (const m of r.mentions)
    expect(a.version.content.slice(m.title.start, m.title.end)).toBe(m.title.quote);
});
test("merge suggestions require matching name, organizer and explicit cycle, never mere institution", () => {
  const a = fixture("a", "Research Program. University A. Summer 2027.");
  const b = fixture("b", "Research Program, University A, Summer 2027.");
  const c = fixture("c", "Research Program, University A, Summer 2026.");
  const d = fixture("d", "Research Program, University B, Summer 2027.");
  const e = fixture("e", "Research Program, University A.");
  const list = [
    ...ground(a, [draft("Research Program", "University A", "Summer 2027")]).mentions,
    ...ground(b, [draft("Research Program", "University A", "Summer 2027")]).mentions,
    ...ground(c, [draft("Research Program", "University A", "Summer 2026")]).mentions,
    ...ground(d, [draft("Research Program", "University B", "Summer 2027")]).mentions,
    ...ground(e, [draft("Research Program", "University A", null)]).mentions,
  ];
  const groups = groupOpportunityMentions(list, (x) => x);
  expect(groups.length).toBe(4);
  expect(groups.filter((g) => g.status === "possible-match").map((g) => g.mentions.length)).toEqual(
    [2],
  );
  expect(groupOpportunityMentions([...list].reverse(), (x) => x)).toEqual(groups);
});
test("API uses only explicitly selected saved sources and preserves failures", async () => {
  const a = fixture("good", "Research Program. University A. Summer 2027.");
  const b = fixture("fail", "Other program.");
  const c = fixture("unselected", "Other program.");
  const calls: string[] = [];
  const app = createApp({
    localSources: {
      list: async () => [a, b, c],
      get: async (id) => [a, b, c].find((x) => x.version.id === id) ?? null,
    },
    opportunityAnalyzer: async (source) => {
      calls.push(source.id);
      if (source.id === b.version.id) throw new Error("failed");
      return { opportunities: [draft("Research Program", "University A", "Summer 2027")] };
    },
  });
  const req = (ids: string[]) =>
    app.request("/api/opportunities/resolve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ versionIds: ids }),
    });
  expect((await req([a.version.id, a.version.id])).status).toBe(400);
  expect((await req(["f".repeat(64)])).status).toBe(404);
  expect(calls).toEqual([]);
  const partial = await req([a.version.id, "f".repeat(64)]);
  expect(partial.status).toBe(200);
  expect(await partial.json()).toMatchObject({
    unavailableVersionIds: ["f".repeat(64)],
    sources: [{ state: "complete" }],
  });
  expect(calls).toEqual([a.version.id]);
  calls.length = 0;
  const r = await req([a.version.id, b.version.id]);
  expect(r.status).toBe(200);
  const body = (await r.json()) as any;
  expect(body.sources.map((s: any) => s.state)).toEqual(["complete", "failed"]);
  expect(body.proposals).toHaveLength(1);
  expect(calls.sort()).toEqual([a.version.id, b.version.id].sort());
});

test("user review controls the effective partition without transferring unconfirmed evidence", () => {
  const a = fixture("a", "Research Program. University A. Summer 2027.");
  const b = fixture("b", "Research Program. University A. Summer 2027.");
  const mentions = [
    ...ground(a, [draft("Research Program", "University A", "Summer 2027")]).mentions,
    ...ground(b, [draft("Research Program", "University A", "Summer 2027")]).mentions,
  ];
  const proposals = groupOpportunityMentions(mentions, (k) => k);
  const resolution = OpportunityResolution.parse({
    versionIds: [a.version.id, b.version.id],
    sources: [a, b].map((c) => ({
      source: candidateSource(c),
      state: "complete",
      textCoverage: "full",
      unanchoredCount: 0,
      mentionCount: 1,
    })),
    proposals,
  });
  expect(deriveOpportunityCandidates({ resolution, reviews: {} })).toHaveLength(2);
  const id = proposals[0]!.id;
  const merged = deriveOpportunityCandidates({ resolution, reviews: { [id]: "same-opportunity" } });
  expect(merged).toHaveLength(1);
  expect(merged[0]?.mentions.map((m) => m.source.versionId).sort()).toEqual(
    [a.version.id, b.version.id].sort(),
  );
  expect(merged[0]?.identityStatus).toBe("user-grouped");
  expect(
    deriveOpportunityCandidates({ resolution, reviews: { [id]: "keep-separate" } }),
  ).toHaveLength(2);
  expect(
    OpportunityCheckpoint.safeParse({ resolution, reviews: { invalid: "same-opportunity" } })
      .success,
  ).toBe(false);
});
