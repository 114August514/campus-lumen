import { expect, test } from "bun:test";
import { z } from "zod";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import { configuredModel } from "../../src/ai/provider";
import { assessCandidate } from "../../src/ai/comparison";
import { proposeOpportunities } from "../../src/ai/opportunities";
import { proposeScopedMatches } from "../../src/ai/opportunity-assessment";
import { generation, SEMANTIC_VERSION } from "../../src/ai/semantic-assessment";
import { verifiesEvidence, type Requirement } from "../../src/domain/evidence";
import { groundOpportunityMentions } from "../../src/domain/opportunities";
import {
  Citation,
  evidenceOf,
  MatchStatus,
  OpportunityAssessmentRequest,
  ScopedDraft,
  DraftEnvelope,
} from "../../src/domain/opportunity-assessment";
import { candidateSource, compareSnapshot } from "../../src/server/services/comparison";
import { assessOpportunity } from "../../src/server/services/opportunity-assessment";
import { scopeReceipts } from "../../src/server/scope-receipts";

const Case = z.object({
  id: z.string().min(1),
  evidence: z
    .partialRecord(Citation, z.string().min(1))
    .and(z.object({ title: z.string().min(1) })),
  checks: z
    .array(z.tuple([z.string(), MatchStatus]).rest(Citation))
    .min(1)
    .max(12),
});
const request = (description: string, i: number): Requirement => ({
  id: "q" + i,
  origin: "user",
  importance: "hard",
  description,
});
const source = (id: string, text: string) =>
  createSourceVersionFromText(
    { url: "https://example.org/" + id, title: "Synthetic fixture", kind: "notice" },
    text,
  );
const suite = process.env.CAMPUS_LUMEN_SEMANTICS;
if (suite === "regression" || suite === "holdout") {
  const { model, modelId } = configuredModel();
  const cases = z
    .array(Case)
    .min(1)
    .parse(await Bun.file(new URL("./" + suite + ".json", import.meta.url)).json());
  console.log({
    suite,
    modelId,
    version: SEMANTIC_VERSION,
    generation,
    temperature: "provider-default",
  });
  for (const c of cases)
    test(
      suite + " / " + c.id,
      async () => {
        const { title, ...fields } = c.evidence;
        const capture = source(c.id, [title, ...Object.values(fields)].join("\n"));
        const { mentions } = groundOpportunityMentions(capture.version, candidateSource(capture), {
          opportunities: [
            { kind: "other", titleQuote: title, organizerQuote: null, periodQuote: null, fields },
          ],
        });
        const mention = mentions[0]!;
        expect(mention.scope?.rejectedCount).toBe(0);
        const target = {
          title: mention.title,
          kind: mention.kind,
          scope: mention.scope,
          proseReviewed: true,
        };
        const input = OpportunityAssessmentRequest.parse({
          target,
          requirements: c.checks.map(([text], i) => request(text, i)),
        });
        const receipts = scopeReceipts();
        await receipts.issue(input.target);
        let raw: unknown;
        const response = await assessOpportunity(
          capture,
          input,
          async (given, signal) => {
            // No case ID, expected status or allowed fields enter the prompt.
            raw = await proposeScopedMatches(model, given, signal);
            return raw;
          },
          undefined,
          receipts,
        );
        const proposals = DraftEnvelope.parse(raw).assessments.map((a) => ScopedDraft.parse(a));
        const outcomes = response.rows.map((row, i) => {
          const proposal = proposals.find((r) => r.requirementId === row.requirementId);
          const [, expected, ...fields] = c.checks[i]!;
          const anchored = row.citations.every((k) =>
            verifiesEvidence(evidenceOf(input.target, k)!, capture.version),
          );
          return {
            id: row.requirementId,
            expected,
            raw: proposal?.status,
            actual: row.status,
            anchored,
            field: !fields.length || fields.some((key) => row.citations.includes(key)),
          };
        });
        console.log(JSON.stringify({ id: c.id, outcomes }));
        expect(response.modelStatus).toBe("complete");
        expect(
          outcomes.filter(
            (o) => !o.anchored || !o.field || o.actual !== o.expected || o.raw !== o.expected,
          ),
        ).toEqual([]);
      },
      45_000,
    );

  if (suite === "regression") {
    test("source comparison / dates retain their roles", async () => {
      const c = source("historical", "关于2026年暑期大学生研究计划申报的通知。面向在读本科生。");
      const requirements = [
        "2027年暑期参加，2028年毕业",
        "避开2025年暑期",
        "2026年暑期或次年暑期",
      ].map(request);
      const answer = await compareSnapshot(
        c,
        { versionId: c.version.id, requirements },
        (v, r, signal) => assessCandidate(model, v, r, signal),
      );
      expect(answer.assessments.map((r) => r.status)).toEqual(["violated", "met", "met"]);
      expect(answer.warnings.map((w) => [w.requirementId, w.code])).toEqual([
        ["q0", "historical-period"],
      ]);
    }, 45_000);
    for (const [id, body, required] of [
      [
        "complete",
        "申请材料：\n- 成绩单\n- 推荐信\n- 护照复印件",
        ["成绩单", "推荐信", "护照复印件"],
      ],
      [
        "mixed",
        "请提交以下申请材料：\n- 成绩单\n- 护照复印件\n- 乙项目要求推荐信",
        ["成绩单", "护照复印件"],
      ],
      ["waiver", "无需提交的申请材料：\n- 成绩单\n- 护照", []],
    ] as const)
      test(
        "attribution / " + id,
        async () => {
          const c = source(id, "甲项目\n本年度甲项目开放申请。\n" + body);
          const output = await proposeOpportunities(model, c.version);
          const { mentions } = groundOpportunityMentions(c.version, candidateSource(c), output);
          const m = mentions.find((m) => m.title.quote.includes("甲项目"));
          expect(m).toBeDefined();
          const e = m!.scope?.fields.documents;
          if (e) expect(verifiesEvidence(e, c.version)).toBe(true);
          const quote = e?.quote ?? "";
          console.log(
            JSON.stringify({
              extraction: id,
              recognized: !!e,
              containsOther: quote.includes("乙项目"),
            }),
          );
          if (!required.length) expect(quote).toBe("");
          for (const item of required) expect(quote).toContain(item);
          expect(quote).not.toContain("乙项目");
        },
        45_000,
      );
  }
}
