import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { verifiesEvidence } from "../../src/domain/evidence";
import {
  appendOpportunityPage,
  OpportunityCheckpoint,
  resolutionMentions,
} from "../../src/domain/opportunities";
import { targetFor } from "../../src/domain/opportunity-assessment";
import { resolveOpportunities } from "../../src/server/services/opportunities";
import { snapshot } from "./versions";

export async function checkTable(name: "original" | "complete") {
  const capture = await snapshot(name);
  const start = performance.now();
  let value: OpportunityCheckpoint = {
    resolution: await resolveOpportunities([capture]),
    reviews: {},
  };
  const firstMs = performance.now() - start;
  const pages: number[] = [];
  for (;;) {
    const { coverage } = value.resolution.sources[0]!;
    assert(coverage?.unit === "rows" && coverage.through > (pages.at(-1) ?? 0));
    pages.push(coverage.through);
    if (coverage.through === coverage.total) break;
    // Serialize every boundary. Each next request resumes only the saved version.
    const restored = OpportunityCheckpoint.parse(JSON.parse(JSON.stringify(value)));
    const next = await resolveOpportunities([capture], undefined, undefined, coverage.through);
    value = appendOpportunityPage(restored, next);
  }
  const members = resolutionMentions(value.resolution);
  const info = value.resolution.sources[0]!;
  const complete = name === "complete";
  assert.deepEqual(pages, [12, 24, 36, 48, complete ? 55 : 50]);
  assert.equal(info.coverage?.skipped, complete ? 0 : 1);
  assert.equal(info.coverage?.possiblyTruncated, !complete);
  assert.equal(members.length, complete ? 55 : 49);
  assert.equal(members.filter((m) => !m.scope?.fields.eligibility).length, complete ? 27 : 25);
  let spans = 0;
  const held: number[] = [];
  for (const [index, m] of members.entries()) {
    const scope = m.scope!;
    const row = capture.version.content.slice(scope.start, scope.end);
    assert(
      row.startsWith("| " + (index + 1) + " |") && !row.includes("\n"),
      "Position boundary mismatch",
    );
    const cells = row.split("|").map((s) => s.trim());
    const fields = scope.fields;
    assert.equal(m.title.quote, cells[5]);
    assert.equal(m.organizer?.quote, cells[2]);
    assert.equal(fields.supervisor?.quote, cells[3]);
    assert.equal(fields.topic?.quote, cells[4]);
    assert.equal(fields.location?.quote, cells[7]);
    assert.equal(fields.eligibility?.quote, cells[8] || undefined);
    if (!targetFor(m, value)) held.push(index + 1);
    else assert.equal(fields.capacity?.quote, cells[6]);
    for (const e of [m.title, m.organizer, ...Object.values(fields)]) {
      assert(
        e && verifiesEvidence(e, capture.version) && e.start >= scope.start && e.end <= scope.end,
        "Invalid quote",
      );
      spans++;
    }
  }
  assert.deepEqual(held, complete ? [] : [46]);
  assert.equal(spans, complete ? 358 : 317);
  console.log(
    JSON.stringify({
      name,
      version: capture.version.id,
      acquiredAt: capture.version.acquiredAt,
      pages,
      positions: members.length,
      held,
      spans,
      firstMs: Math.round(firstMs),
      totalMs: Math.round(performance.now() - start),
    }),
  );
  return value;
}

export async function checkTables() {
  const original = await checkTable("original");
  const complete = await checkTable("complete");
  const fresh = resolutionMentions(complete.resolution);
  const different: number[] = [];
  const normalized = (text: string) => text.replace(/[\s-]/gu, "").toLowerCase();
  for (const [i, m] of resolutionMentions(original.resolution).entries()) {
    const fields = (member: typeof m) =>
      [member.title, member.organizer, ...Object.values(member.scope!.fields)].map((e) =>
        normalized(e?.quote ?? ""),
      );
    if (JSON.stringify(fields(m)) !== JSON.stringify(fields(fresh[i]!))) different.push(i + 1);
  }
  assert.deepEqual(different, [46], "Investigate differences between the provider and PDF table");
  return complete;
}
