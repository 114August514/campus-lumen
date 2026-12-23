import { expect, test } from "bun:test";
import { AuthorizedInvestigation } from "../../src/domain/investigation";
import { groundIntentDraft } from "../../src/domain/requirements";
import { researchCatalog } from "../../src/search/research-catalog";
import { lookupWorks } from "../../src/server/services/crossref";
import { researchSources } from "../../src/server/services/research";
import {
  createSourceVersionFromText,
  verifiesCapture,
  type Capture,
} from "../../src/domain/acquisition";
import { briefMarkdown, loadBriefs, saveBrief } from "../../src/domain/brief-file";

test("the model can suggest a catalog entry but cannot supply a new start URL", () => {
  const proposal = (sourceNumber: number) =>
    groundIntentDraft("选择入口", {
      goal: "研究",
      questions: [],
      suggestions: [],
      plan: {
        next: "web",
        approach: "核对原文",
        format: "answer",
        publicQuery: "检索公开资料",
        sourceNumber,
        startUrl: "https://unapproved.invalid/",
        extraQuery: "",
      },
    }).plan;
  expect(proposal(1)?.next).toBe("web");
  expect(proposal(1)?.startUrl).toEqual(researchCatalog[0]!.url);
  expect(proposal(5000)?.startUrl).toBeUndefined();
  expect(proposal(0)?.extraQuery).toBeUndefined();
});

test("review binds a bounded plan to its provider and completed queries", () => {
  const plan = {
    goal: "核查文献",
    queries: ["第一轮", "第二轮", "第三轮"],
    pages: 2,
    literature: true,
  };
  const req = {
    approved: true,
    plan,
    amendment: "",
    completed: plan.queries.map((query, i) => ({
      query,
      focus: "核查",
      gap: "",
      pages: [],
      cost: 0,
      skipped: 0,
      found: 0,
      provider: i === 2 ? "crossref" : "exa",
    })),
  };
  expect(AuthorizedInvestigation.safeParse(req).success).toBe(true);
  for (const change of [
    { queries: [...plan.queries, "第四轮"] },
    { queries: ["第一轮"] },
    { literature: false },
    { startUrl: "https://unapproved.invalid/" },
    { queries: ["替换", "第二轮", "第三轮"] },
  ])
    expect(
      AuthorizedInvestigation.safeParse({ ...req, plan: { ...plan, ...change } }).success,
    ).toBe(false);
  expect(
    AuthorizedInvestigation.safeParse({
      ...req,
      completed: [],
      plan: { ...plan, queries: ["首轮"], literature: false },
    }).success,
  ).toBe(true);
});

test("Crossref sends only the reviewed query and saves bibliographic fields, not raw responses", async () => {
  const saved: Capture[] = [];
  const signal = new AbortController().signal;
  const query = "research & design";
  const result = await lookupWorks(
    query,
    2,
    {
      get: async () => null,
      save: async (c) => {
        saved.push(c);
        return { created: true };
      },
    },
    signal,
    async (url, init) => {
      expect(url.origin + url.pathname).toBe("https://api.crossref.org/works");
      expect(url.searchParams.get("query.bibliographic")).toBe(query);
      expect(url.searchParams.get("rows")).toBe("2");
      expect(init.redirect).toBe("error");
      return Response.json({
        message: {
          items: [
            {
              DOI: "10.1234/test",
              title: ["Example"],
              author: [{ given: "A", family: "B" }],
              abstract: "DO NOT STORE",
              published: { "date-parts": [[2025, 2]] },
            },
            { title: [] },
          ],
        },
      });
    },
  );
  expect(result.pages).toHaveLength(1);
  expect(result.pages[0]?.url).toBe("https://doi.org/10.1234/test");
  expect(verifiesCapture(saved[0]!)).toBe(true);
  expect(saved[0]!.version.content).toContain("A B");
  expect(saved[0]!.version.content).not.toContain("DO NOT STORE");
});

test("six sources survive quote mapping, save, reload and Markdown export in an extended investigation", async () => {
  const docs = Array.from({ length: 6 }, (_, i) =>
    createSourceVersionFromText(
      {
        title: "材料" + i,
        url: "https://example.org/" + i,
        kind: "research-web",
      },
      "证据" + i,
    ),
  );
  const req = {
    question: "核对资料",
    versionIds: docs.map((c) => c.version.id),
    format: "digest" as const,
  };
  const brief = await researchSources(
    req,
    async (id) => docs.find((c) => c.version.id === id),
    async (input) => ({
      passages: input.documents.map((d, i) => ({
        kind: i === 1 ? "recommendation" : "evidence",
        text: d.text,
        citations: [{ document: d.id, quote: d.text }],
      })),
      unanswered: [],
    }),
    undefined,
    { queries: ["首轮", "次轮", "跨学科"], literature: true, gaps: [] },
  );
  expect(brief.reading!.answer.passages[5]?.references).toEqual(["6.1"]);
  let saved: string | null = null;
  const memory = {
    getItem: () => saved,
    setItem: (_: string, value: string) => {
      saved = value;
    },
  };
  saveBrief(brief, memory);
  const markdown = briefMarkdown(loadBriefs(memory)[0]!);
  expect(markdown).toContain("[6.1]");
  expect(markdown).toContain("**下一步**　证据1 [2.1]");
  expect(markdown).toContain("Crossref 题录");
});
