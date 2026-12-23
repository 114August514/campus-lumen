import { describe, expect, test } from "bun:test";
import { extractClaimProposals, groundClaimDrafts, type ClaimDraft } from "../../src/ai/extraction";
import { createLanguageModel } from "../../src/ai/provider";
import { SourceVersion, verifiesEvidence } from "../../src/domain/evidence";

const source = SourceVersion.parse({
  id: "version-1",
  sourceId: "source-1",
  scope: { kind: "public" },
  origin: "https://example.org/programme",
  acquiredAt: "2026-01-01T00:00:00Z",
  publishedAt: null,
  content:
    "Open to undergraduate students.\nApplications close on 30 June.\nOpen to undergraduate students.",
});
const draft = (quote: string, statement = "A candidate statement"): ClaimDraft => ({
  statement,
  quote,
  category: "eligibility",
  temporalHint: "unknown",
});

describe("model claim proposal grounding", () => {
  test("attaches every exact occurrence with reproducible offsets", () => {
    const proposals = groundClaimDrafts("opportunity-1", source, [
      draft("Open to undergraduate students."),
    ]);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]!.grounding).toBe("quote-attached");
    expect(proposals[0]!.evidence).toHaveLength(2);
    expect(proposals[0]!.evidence.every((e) => verifiesEvidence(e, source))).toBe(true);
  });
  test("does not fabricate evidence for an inexact model quotation", () => {
    const proposals = groundClaimDrafts("opportunity-1", source, [
      draft("Open to all undergraduate students."),
    ]);
    expect(proposals[0]!.grounding).toBe("unanchored");
    expect(proposals[0]!.evidence).toHaveLength(0);
  });
  test("does not silently promote a quote-attached proposal to a supported claim", () => {
    const proposals = groundClaimDrafts("opportunity-1", source, [
      draft(
        "Open to undergraduate students.",
        "All undergraduate students are guaranteed admission.",
      ),
    ]);
    expect(proposals[0]!.grounding).toBe("quote-attached");
    expect("epistemic" in proposals[0]!).toBe(false);
  });
  test("confirmed student constraints are passed into the extraction model prompt", async () => {
    let sawRequirement = false;
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: async (request) => {
        const body = (await request.json()) as { messages: unknown[] };
        sawRequirement =
          JSON.stringify(body.messages).includes("2027年暑期") &&
          JSON.stringify(body.messages).includes("面向中国大陆本校大二本科生");
        return Response.json({
          id: "fixture",
          object: "chat.completion",
          created: 1,
          model: "fixture-model",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: JSON.stringify({
                  claims: [
                    {
                      statement: "本科生可以申请",
                      quote: "Open to undergraduate students.",
                      category: "eligibility",
                      temporalHint: "unknown",
                    },
                  ],
                }),
              },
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
      const result = await extractClaimProposals({
        model,
        source,
        subjectId: "source:test",
        confirmedRequirements: [
          { id: "year", description: "2027年暑期", importance: "hard", origin: "user" },
          {
            id: "student",
            description: "面向中国大陆本校大二本科生",
            importance: "hard",
            origin: "user",
          },
        ],
      });
      expect(sawRequirement).toBe(true);
      expect(result.proposals).toHaveLength(1);
      expect(result.proposals[0]?.grounding).toBe("quote-attached");
    } finally {
      server.stop(true);
    }
  });
  test("proposal IDs are stable for the same version and input order", () => {
    const a = groundClaimDrafts("opportunity-1", source, [draft("Applications close on 30 June.")]);
    const b = groundClaimDrafts("opportunity-1", source, [draft("Applications close on 30 June.")]);
    expect(a[0]!.id).toBe(b[0]!.id);
  });
});
