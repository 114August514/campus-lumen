import { expect, test } from "bun:test";
import { createLanguageModel } from "../../src/ai/provider";
import { createSourceVersionFromText, type Capture } from "../../src/domain/acquisition";
import { Brief } from "../../src/domain/brief";
import { chatContext, loadTasks, localKey, makeProject, taskKey } from "../../src/domain/projects";
import { type Investigation, type ResearchUpdate } from "../../src/domain/investigation";
import { investigator } from "../../src/server/services/investigation";
import { createApp } from "../../src/server/app";
import { fileKey } from "../../src/domain/project-files";

test("a private project carries only confirmed model context and conversation turns", () => {
  const p = makeProject("研究");
  p.background = "背景甲";
  p.preferences = "偏好乙";
  const messages = [
    { id: 1, role: "user" as const, content: "对话", conversational: true },
    { id: 2, role: "assistant" as const, content: "检索结果或私有笔记", search: true },
  ];
  const first = chatContext(messages, "继续", p, [], "");
  expect(first).toContain("对话");
  expect(first).not.toContain("检索结果或私有笔记");
  expect(first).not.toContain(p.background);
  p.useForChat = true;
  expect(chatContext(messages, "继续", p, [], "")).toContain(p.preferences);
  const other = makeProject("课堂");
  expect(localKey("progress", other.id)).not.toBe(localKey("progress", p.id));
  expect(fileKey(p.id)).not.toBe(fileKey(other.id));
  const id = crypto.randomUUID();
  const storage = {
    length: 1,
    key: () => taskKey(id),
    getItem: () => JSON.stringify({ id, projectId: other.id }),
  };
  expect(loadTasks(storage as unknown as Storage, p.id)).toHaveLength(0);
});

test("consent and a bounded query list are required before research starts", async () => {
  let executions = 0;
  const app = createApp({
    investigate: async () => {
      executions++;
    },
  });
  const post = (scope: unknown) =>
    app.request("/api/research/run", { method: "POST", body: JSON.stringify(scope) });
  const request = {
    plan: { goal: "课程时间", queries: ["官方课表", "开课日期"], pages: 2 },
    completed: [],
    amendment: "",
  };
  expect((await post(request)).status).toBe(400);
  expect(
    (await post({ ...request, approved: true, plan: { ...request.plan, pages: 3 } })).status,
  ).toBe(400);
  expect(executions).toBe(0);
});

test("real SDK tool loop handles one remaining pass, keeps sources separate and validates final references", async () => {
  const previous = createSourceVersionFromText(
    { title: "甲", url: "https://example.org/first", kind: "research-web" },
    "第一份公告",
  );
  const stored = new Map<string, Capture>([[previous.version.id, previous]]);
  const draft: Investigation = {
    plan: { goal: "核对时间", queries: ["首轮条件", "补查时间"], pages: 1 },
    amendment: "只核对今年",
    completed: [
      {
        query: "首轮条件",
        focus: "条件",
        gap: "",
        found: 1,
        skipped: 0,
        cost: 0,
        pages: [
          {
            versionId: previous.version.id,
            title: previous.source.title,
            url: previous.source.url,
            acquiredAt: previous.version.acquiredAt,
          },
        ],
      },
    ],
  };
  const calls: string[] = [],
    updates: ResearchUpdate[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (req) => {
      const body = JSON.stringify(await req.json());
      expect(body).toContain("第一份公告");
      expect(body).toContain("只核对今年");
      return Response.json({
        id: "test",
        object: "chat.completion",
        created: 1,
        model: "test",
        choices: [
          {
            index: 0,
            finish_reason: "tool_calls",
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  type: "function",
                  id: "a",
                  function: {
                    name: "searchAndRead",
                    arguments: JSON.stringify({ focus: "查证", gap: "时间不详" }),
                  },
                },
              ],
            },
          },
        ],
      });
    },
  });
  const next = "https://example.edu/second";
  try {
    const model = createLanguageModel({
      baseURL: server.url.href + "v1",
      modelId: "test",
      apiKey: "fixture",
    });
    const run = investigator({
      model,
      store: {
        get: async (id) => stored.get(id) ?? null,
        save: async (c) => {
          stored.set(c.version.id, c);
          return { created: true };
        },
      },
      search: {
        name: "fixture",
        search: async (req) => {
          expect(req.objective).toBeUndefined();
          calls.push(req.query);
          return {
            provider: "fixture",
            requestId: "1",
            resolvedSearchType: null,
            searchTimeMs: 1,
            costUsd: 0,
            warnings: [],
            notices: [],
            results: [
              "https://www.xiaohongshu.com/explore/fixture",
              "https://qun.qq.com/example",
              "https://www.bilibili.com./example",
              previous.source.url,
              next,
            ].map((url, i) => ({
              rank: i + 1,
              providerResultId: String(i),
              url,
              author: null,
              providerScore: null,
              publishedAt: null,
              title: "公告",
              highlights: [],
            })),
          };
        },
      },
      content: {
        name: "fixture",
        getContents: async (req) => {
          expect(req.urls).toEqual([next]);
          return {
            provider: "fixture",
            requestId: "2",
            unreturnedUrls: [],
            costUsd: 0,
            documents: [
              {
                providerResultId: "3",
                url: next,
                author: null,
                reportedPublishedAt: null,
                title: "乙",
                text: "第二份公告",
                characterCount: 5,
              },
            ],
          };
        },
      },
      read: async (input) => {
        expect(input.documents).toHaveLength(2);
        expect(input.research?.gaps).toEqual(["时间不详"]);
        return {
          passages: [
            {
              text: "两份原文",
              citations: input.documents.map((d) => ({ document: d.id, quote: d.text })),
            },
          ],
          unanswered: [],
        };
      },
    });
    await run(
      draft,
      async (e) => {
        updates.push(e);
      },
      new AbortController().signal,
    );
    expect(calls).toEqual(["补查时间"]);
    const last = updates.at(-1);
    expect(last?.kind).toBe("result");
    if (last?.kind === "result")
      expect(Brief.parse(last.result).reading!.answer.passages[0]!.references).toEqual([
        "1.1",
        "2.1",
      ]);
  } finally {
    server.stop(true);
  }
});

test("a reviewed starting point leaves room for discovery and the next pass can follow a returned lead", async () => {
  const snapshots = new Map<string, Capture>();
  const start = "https://nlp.ict.ac.cn/rczp/";
  const [a, b, c] = [
    "https://example.org/a",
    "https://example.edu/b",
    "https://example.net/c",
  ] as const;
  const batches: string[][] = [];
  let step = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (req) => {
      const input = JSON.stringify(await req.json());
      if (step) expect(input).toContain("example.edu");
      const args = { focus: "核实原文", gap: step ? "其他机构" : "", followId: step ? 1 : null };
      return Response.json({
        id: "test",
        object: "chat.completion",
        created: 1,
        model: "test",
        choices: [
          {
            index: 0,
            finish_reason: "tool_calls",
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  type: "function",
                  id: "pass" + ++step,
                  function: { name: "searchAndRead", arguments: JSON.stringify(args) },
                },
              ],
            },
          },
        ],
      });
    },
  });
  try {
    const run = investigator({
      model: createLanguageModel({
        baseURL: server.url.href + "v1",
        modelId: "test",
        apiKey: "fixture",
      }),
      store: {
        get: async (id) => snapshots.get(id) ?? null,
        save: async (v) => {
          snapshots.set(v.version.id, v);
          return { created: true };
        },
      },
      search: {
        name: "fixture",
        search: async (req) => ({
          provider: "fixture",
          requestId: "1",
          resolvedSearchType: null,
          searchTimeMs: 0,
          costUsd: 0,
          warnings: [],
          notices: [],
          results: (req.query === "搜索" ? [start, a, b] : [a, c]).map((url, i) => ({
            rank: i + 1,
            providerResultId: String(i),
            url,
            author: null,
            providerScore: null,
            publishedAt: null,
            title: "资料",
            highlights: [],
          })),
        }),
      },
      content: {
        name: "fixture",
        getContents: async (req) => {
          batches.push(req.urls);
          return {
            provider: "fixture",
            requestId: "2",
            unreturnedUrls: [],
            costUsd: 0,
            documents: req.urls.map((url) => ({
              providerResultId: url,
              url,
              author: null,
              reportedPublishedAt: null,
              title: "资料",
              text: "原文",
              characterCount: 2,
            })),
          };
        },
      },
      read: async () => ({
        passages: [{ text: "结果", citations: [{ document: "D1", quote: "原文" }] }],
        unanswered: [],
      }),
    });
    await run(
      {
        plan: { goal: "查资料", startUrl: start, queries: ["搜索", "补查"], pages: 2 },
        completed: [],
        amendment: "",
      },
      async () => {},
      new AbortController().signal,
    );
    expect(batches).toEqual([
      [start, a],
      [b, c],
    ]);
  } finally {
    server.stop(true);
  }
});

test("one login-gated starting link leaves the other discovered source available for synthesis", async () => {
  const startUrl = "https://dept.example.org/catalog",
    available = "https://study.example.edu/guide";
  const captured = new Map<string, Capture>();
  const requests: string[] = [],
    updates: ResearchUpdate[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () =>
      Response.json({
        id: "test",
        object: "chat.completion",
        created: 1,
        model: "test",
        choices: [
          {
            index: 0,
            finish_reason: "tool_calls",
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  type: "function",
                  id: "call1",
                  function: {
                    name: "searchAndRead",
                    arguments: JSON.stringify({ focus: "查证", gap: "" }),
                  },
                },
              ],
            },
          },
        ],
      }),
  });
  try {
    const run = investigator({
      model: createLanguageModel({
        baseURL: server.url.href + "v1",
        modelId: "test",
        apiKey: "fixture",
      }),
      store: {
        get: async (id) => captured.get(id) ?? null,
        save: async (c) => {
          captured.set(c.version.id, c);
          return { created: true };
        },
      },
      content: {
        name: "fixture",
        getContents: async () => {
          throw Error("no retry");
        },
      },
      reader: async (url) => {
        requests.push(url);
        if (url === startUrl) return { status: "login" };
        return {
          status: "ok",
          rendered: true,
          title: "选课说明",
          text: "请按课程要求提交。".repeat(12),
        };
      },
      search: {
        name: "fixture",
        search: async () => ({
          provider: "fixture",
          requestId: "r",
          resolvedSearchType: null,
          searchTimeMs: 1,
          costUsd: 0,
          warnings: [],
          notices: [],
          results: [
            {
              rank: 1,
              providerResultId: "1",
              url: available,
              title: "课程",
              author: null,
              providerScore: null,
              publishedAt: null,
              highlights: [],
            },
          ],
        }),
      },
      read: async (input) => {
        expect(input.documents.map((d) => d.title)).toEqual(["选课说明"]);
        return {
          passages: [
            {
              text: "请按课程要求提交。",
              citations: [{ document: "D1", quote: "请按课程要求提交。", start: 0 }],
            },
          ],
          unanswered: [],
        };
      },
    });
    await run(
      {
        plan: { goal: "选课材料", queries: ["选课指南"], startUrl, pages: 2 },
        completed: [],
        amendment: "",
      },
      async (update) => {
        updates.push(update);
      },
      new AbortController().signal,
    );
    expect(requests).toEqual([startUrl, available]);
    expect(captured.size).toBe(1);
    expect(updates.find((u) => u.kind === "pass")).toMatchObject({
      pass: { waiting: [startUrl], skipped: 1 },
    });
    expect(updates.at(-1)).toMatchObject({
      kind: "result",
      result: { choices: [{ name: "选课说明" }] },
    });
  } finally {
    server.stop(true);
  }
});
