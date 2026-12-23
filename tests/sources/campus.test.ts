import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { Answer, Brief, briefSources } from "../../src/domain/brief";
import { briefMarkdown, loadBriefs, saveBrief } from "../../src/domain/brief-file";
import { createApp } from "../../src/server/app";
import { CampusProvider } from "../../src/server/campus";
import type { Capture } from "../../src/domain/acquisition";

const query = "办理方式";
const snapshot = "4".repeat(64);
const quote = "办理方式见办事窗口。";
const body = " 📝 校园示例\r\n" + quote + "\n";
const url = "https://example.ustc.edu.cn/fixture.html";
const item = {
  document_id: "f".repeat(16),
  canonical_url: url,
  title: "测试说明",
  source_name: "合成资料",
  collected_at: "2026-12-18T09:00:00+00:00",
  published_date: "2026-09-01",
  format: "html",
  body_sha256: createHash("sha256").update(body).digest("hex"),
  body,
};
const start = Array.from(body.slice(0, body.indexOf(quote))).length;
const evidence = {
  document_id: item.document_id,
  body_sha256: item.body_sha256,
  start,
  end: start + Array.from(quote).length,
  quote,
};
const selection = { query, snapshot, urls: [url] };

function fixture(change: Record<string, unknown> = {}) {
  const versions = new Map<string, Capture>();
  const campus = new CampusProvider(
    async (job) => ({
      snapshot,
      count: 1,
      total: 1,
      items: [job.action === "search" ? item : { ...item, evidence: [evidence], ...change }],
    }),
    {
      get: async (id) => versions.get(id) ?? null,
      save: async (c) => {
        versions.set(c.version.id, c);
        return { created: true };
      },
    },
  );
  let calls = 0;
  const app = createApp({
    campus,
    searchProvider: {
      name: "external",
      search: async () => {
        calls++;
        throw new Error("unexpected search");
      },
    },
    researcher: async () => {
      calls++;
      throw new Error("unexpected model");
    },
    briefResponder: async () => {
      calls++;
      throw new Error("unexpected model");
    },
  });
  const post = (route: string, data: unknown) =>
    app.request("/api/" + route, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  return { app, versions, post, calls: () => calls };
}

test("campus reads pin the corpus, translate code-point offsets and stay out of the model library", async () => {
  const { app, versions, post, calls } = fixture();
  const list = (await (await post("campus/search", { query })).json()) as {
    snapshot: string;
    results: unknown[];
  };
  expect(list.snapshot).toBe(snapshot);
  expect(JSON.stringify(list.results)).not.toContain(quote);
  const result = Brief.parse(await (await post("campus/read", selection)).json());
  const source = briefSources(result)[0]!;
  const ref = source.quotes[0]!.evidence;
  expect(ref.start).toBe(body.indexOf(quote));
  expect(body.slice(ref.start, ref.end)).toBe(quote);
  expect(versions.size).toBe(1);
  expect(result.reading!.campus!.snapshot).toBe(snapshot);
  const md = briefMarkdown(result);
  for (const v of [
    snapshot,
    item.document_id,
    ref.sourceVersionId,
    "原文 " + ref.start + "–" + ref.end,
  ])
    expect(md).not.toContain(v);
  for (const v of [url, item.source_name, "[1.1]", quote]) expect(md).toContain(v);
  expect(briefMarkdown(result)).toContain("2026-09-01");
  expect(await (await app.request("/api/campus/versions/" + ref.sourceVersionId)).json()).toEqual({
    versionId: ref.sourceVersionId,
    content: body,
  });
  expect((await app.request("/api/sources/local/" + ref.sourceVersionId)).status).toBe(404);
  expect(await (await app.request("/api/comparison/sources")).json()).toEqual({ sources: [] });
  expect(
    (
      await post("brief/read", {
        question: query,
        versionIds: [ref.sourceVersionId],
        format: "answer",
      })
    ).status,
  ).toBe(422);
  expect((await post("brief/ask", { question: query, contexts: [source.context] })).status).toBe(
    422,
  );
  expect(calls()).toBe(0);
});

test("changed, misattributed, arbitrary or stale material is rejected without a partial write", async () => {
  for (const change of [
    { body: "改动" },
    { canonical_url: "https://example.org/" },
    { evidence: [{ ...evidence, start: start + 1 }] },
    { evidence: [{ ...evidence, document_id: "b".repeat(16) }] },
    { evidence: [{ ...evidence, body_sha256: "8".repeat(64) }] },
  ]) {
    const f = fixture(change);
    expect((await f.post("campus/read", selection)).status).toBe(409);
    expect(f.versions.size).toBe(0);
    expect(f.calls()).toBe(0);
  }
  const { post, versions } = fixture();
  expect((await post("campus/read", { ...selection, snapshot: "1".repeat(64) })).status).toBe(409);
  for (const urls of [
    [],
    [url, url],
    ["https://example.org/"],
    [url + "?token=fixture"],
    ["http://localhost/"],
  ]) {
    expect((await post("campus/read", { ...selection, urls })).status).toBe(400);
  }
  expect((await post("campus/search", { query, confirmedRequirements: [] })).status).toBe(400);
  expect(versions.size).toBe(0);
});

test("a missing campus provider does not trigger a web fallback, and a silent document stays unknown", async () => {
  const app = createApp();
  expect(
    (await app.request("/api/campus/search", { method: "POST", body: JSON.stringify({ query }) }))
      .status,
  ).toBe(503);
  const { post, calls } = fixture({ evidence: [] });
  const b = Brief.parse(await (await post("campus/read", selection)).json());
  expect(b.reading!.answer.passages).toHaveLength(0);
  expect(b.reading!.answer.unanswered[0]).toContain("未找到");
  expect(calls()).toBe(0);
  const partial = fixture({ coverage: "partial" });
  const pb = Brief.parse(await (await partial.post("campus/read", selection)).json());
  expect(pb.reading!.answer.passages).toHaveLength(1);
  expect(pb.reading!.answer.unanswered[0]).toContain("部分相关原文");
});

test("campus corpus with allowExternalModel=false never invokes external model even if useModel=true is sent", async () => {
  const versions = new Map<string, Capture>();
  const campus = new CampusProvider(
    async (job) => ({
      snapshot,
      count: 1,
      total: 1,
      allowExternalModel: false,
      items: [job.action === "search" ? item : { ...item, evidence: [evidence] }],
    }),
    {
      get: async (id) => versions.get(id) ?? null,
      save: async (c) => {
        versions.set(c.version.id, c);
        return { created: true };
      },
    },
  );
  let modelCalls = 0;
  const app = createApp({
    campus,
    researcher: async () => {
      modelCalls++;
      return {
        passages: [{ text: "不应被调用。", citations: [{ document: "D1", quote }] }],
        unanswered: [],
      };
    },
  });
  const searchRes = (await (
    await app.request("/api/campus/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query }),
    })
  ).json()) as { allowExternalModel?: boolean };
  expect(searchRes.allowExternalModel).toBe(false);

  const readRes = await app.request("/api/campus/read", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...selection, useModel: true }),
  });
  expect(readRes.status).toBe(200);
  const brief = Brief.parse(await readRes.json());
  expect(modelCalls).toBe(0);
  expect(brief.reading!.format).toBe("digest");
  expect(brief.reading!.processing).toBe("local-only");
  expect(briefMarkdown(brief)).toContain("原文摘录，未发送给模型");
});

test("campus read uses configured model only when both corpus and user authorize it, and records fallback/timeout truthfully", async () => {
  const versions = new Map<string, Capture>();
  const campus = new CampusProvider(
    async (job) => ({
      snapshot,
      count: 1,
      total: 1,
      allowExternalModel: true,
      items: [job.action === "search" ? item : { ...item, evidence: [evidence] }],
    }),
    {
      get: async (id) => versions.get(id) ?? null,
      save: async (c) => {
        versions.set(c.version.id, c);
        return { created: true };
      },
    },
  );
  let modelCalls = 0;
  const app = createApp({
    campus,
    researcher: async () => {
      modelCalls++;
      return {
        passages: [{ text: "可以直接前往办事窗口办理。", citations: [{ document: "D1", quote }] }],
        unanswered: [],
      };
    },
  });
  const r = await app.request("/api/campus/read", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...selection, useModel: true }),
  });
  expect(r.status).toBe(200);
  const brief = Brief.parse(await r.json());
  expect(modelCalls).toBe(1);
  expect(brief.reading!.format).toBe("answer");
  expect(brief.reading!.processing).toBe("model-assisted");
  expect(brief.reading!.answer.passages[0]!.text).toContain("办事窗口");
  expect(briefMarkdown(brief)).toContain("模型整理");
  expect(briefMarkdown(brief)).not.toContain("原文摘录，未发送给模型");

  const failing = createApp({
    campus,
    researcher: async () => {
      throw new Error("model down");
    },
  });
  const r2 = await failing.request("/api/campus/read", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...selection, useModel: true }),
  });
  expect(r2.status).toBe(200);
  const fallback = Brief.parse(await r2.json());
  expect(fallback.reading!.format).toBe("digest");
  expect(fallback.reading!.processing).toBe("model-fallback-local");
  expect(fallback.reading!.answer.passages[0]!.text).toBe(quote);
  expect(briefMarkdown(fallback)).toContain("模型分析失败，以下为原文摘录");
  expect(briefMarkdown(fallback)).not.toContain("未发送给模型");

  const timeoutErr = new Error("timed out");
  timeoutErr.name = "TimeoutError";
  const timedOut = createApp({
    campus,
    researcher: async () => {
      throw timeoutErr;
    },
  });
  const r3 = await timedOut.request("/api/campus/read", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...selection, useModel: true }),
  });
  expect(r3.status).toBe(200);
  const timeoutBrief = Brief.parse(await r3.json());
  expect(timeoutBrief.reading!.processing).toBe("model-timeout-fallback-local");
  expect(briefMarkdown(timeoutBrief)).toContain("无法确认模型是否收到资料");
});

test("four campus sources preserve all twelve local excerpts and citations after a model fallback", async () => {
  const rows = Array.from({ length: 4 }, (_, i) => {
    const quotes = ["开放时间", "预约方式", "入馆要求"].map(
      (t) => t + "见第" + (i + 1) + "份说明。 ",
    );
    const body = quotes.join("\n");
    const document_id = (i + 1).toString().repeat(16);
    const body_sha256 = createHash("sha256").update(body).digest("hex");
    return {
      ...item,
      canonical_url: url + "-" + i,
      document_id,
      body,
      body_sha256,
      evidence: quotes.map((quote) => {
        const start = body.indexOf(quote);
        return { document_id, body_sha256, start, end: start + quote.length, quote };
      }),
    };
  });
  const versions = new Map<string, Capture>();
  const campus = new CampusProvider(
    async (job) => ({
      snapshot,
      count: 4,
      total: 4,
      allowExternalModel: true,
      items: job.action === "read" ? rows.slice(0, job.urls.length) : rows,
    }),
    {
      get: async (id) => versions.get(id) ?? null,
      save: async (c) => {
        versions.set(c.version.id, c);
        return { created: true };
      },
    },
  );
  const app = createApp({
    campus,
    researcher: async () => {
      throw new Error("fixture timeout");
    },
  });
  for (const count of [3, 4]) {
    const items = rows.slice(0, count);
    const response = await app.request("/api/campus/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query,
        snapshot,
        urls: items.map((r) => r.canonical_url),
        useModel: count === 4,
      }),
    });
    expect(response.status).toBe(200);
    let value = "[]";
    const storage = {
      getItem: () => value,
      setItem: (_: string, v: string) => {
        value = v;
      },
    };
    saveBrief(Brief.parse(await response.json()), storage);
    const saved = loadBriefs(storage)[0]!;
    expect(saved.reading?.processing).toBe(
      count === 4 ? "model-timeout-fallback-local" : "local-only",
    );
    if (count === 4) {
      expect(briefMarkdown(saved).match(/分析超时/g)).toHaveLength(1);
      expect(saved.reading!.answer.unanswered).toHaveLength(0);
    }
    const answer = saved.reading!.answer;
    expect(answer.passages).toHaveLength(count * 3);
    expect(Answer.safeParse(answer).success).toBe(false);
    expect(
      Brief.safeParse({ ...saved, reading: { ...saved.reading, processing: "model-assisted" } })
        .success,
    ).toBe(false);
    const refs = briefSources(saved).flatMap((s) => s.quotes);
    for (const [i, p] of answer.passages.entries()) {
      const { id, evidence } = refs[i]!;
      expect(p.references).toEqual([id]);
      expect(
        versions.get(evidence.sourceVersionId)!.version.content.slice(evidence.start, evidence.end),
      ).toBe(p.text);
    }
  }
});

test("campus continuation pins the snapshot and a denied member prevents external reading of the batch", async () => {
  const other = {
    ...item,
    canonical_url: url + "2",
    allowExternalModel: false,
    evidence: [evidence],
  };
  let calls = 0;
  const campus = new CampusProvider(
    async (job) => ({
      snapshot,
      count: 2,
      total: 2,
      allowExternalModel: true,
      items:
        job.action === "read"
          ? [{ ...item, evidence: [evidence] }, other]
          : job.offset
            ? [other]
            : [item],
    }),
    { get: async () => null, save: async () => ({ created: true }) },
  );
  const app = createApp({
    campus,
    researcher: async () => {
      calls++;
      throw Error("forbidden");
    },
  });
  const post = (path: string, body: unknown) =>
    app.request("/api/campus/" + path, { method: "POST", body: JSON.stringify(body) });
  expect((await post("search", { query, offset: 1 })).status).toBe(400);
  expect((await post("search", { query, offset: 1, snapshot: "b".repeat(64) })).status).toBe(409);
  const page = await (await post("search", { query, offset: 1, snapshot })).json();
  expect(page.results[0]).toMatchObject({ url: other.canonical_url, allowExternalModel: false });
  const response = await post("read", {
    ...selection,
    urls: [url, other.canonical_url],
    useModel: true,
  });
  expect(Brief.parse(await response.json()).reading?.processing).toBe("local-only");
  expect(calls).toBe(0);
});

test("reselect only previous URLs in the same snapshot without granting a model request", async () => {
  const { app } = fixture();
  const search = (body: object) =>
    app.request("/api/campus/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const request = { query, selected: [url] };
  expect((await search(request)).status).toBe(400);
  expect((await search({ ...request, snapshot: "3".repeat(64) })).status).toBe(409);
  const response = await search({ ...request, snapshot });
  expect(response.status).toBe(200);
  const data = await response.json();
  expect(data.allowExternalModel).toBe(false);
  expect(data.results.map((r: { url: string }) => r.url)).toEqual([url]);
});

test("campus comparisons bind every column to the selected snapshot and preserve citations on export", async () => {
  const secondUrl = "https://example.ustc.edu.cn/lab";
  const secondId = "a".repeat(16),
    secondQuote = "每周三下午开放。";
  const other = {
    ...item,
    title: "实验室",
    document_id: secondId,
    canonical_url: secondUrl,
    body: secondQuote,
    body_sha256: createHash("sha256").update(secondQuote).digest("hex"),
  };
  const campus = new CampusProvider(
    async (job) => ({
      snapshot,
      count: 2,
      total: 2,
      allowExternalModel: true,
      items: [
        { ...item, evidence: [evidence] },
        {
          ...other,
          evidence: [
            {
              document_id: secondId,
              body_sha256: other.body_sha256,
              start: 0,
              end: secondQuote.length,
              quote: secondQuote,
            },
          ],
        },
      ],
    }),
    { get: async () => null, save: async () => ({ created: true }) },
  );
  const sent: unknown[] = [];
  let wrong = false;
  const app = createApp({
    campus,
    researcher: async (input) => {
      sent.push(input);
      const one = { document: "D1", quote },
        two = { document: "D2", quote: secondQuote };
      return {
        passages: [{ text: "实验室周三开放", citations: [two] }],
        unanswered: [],
        comparison: {
          columns: [
            { name: "窗口", documents: ["D1"] },
            { name: "实验室", documents: ["D2"] },
          ],
          rows: [
            {
              label: "办理方式",
              cells: [{ text: "到窗口", citations: [wrong ? two : one] }, null],
            },
            { label: "时间", cells: [null, { text: "周三下午", citations: [two] }] },
          ],
        },
      };
    },
  });
  const req = {
    query: "比较办理方式与时间",
    snapshot,
    urls: [url, secondUrl],
    documentIds: [item.document_id, secondId],
    useModel: true,
    format: "comparison",
  };
  const post = (value: object) =>
    app.request("/api/campus/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });
  expect((await post({ ...req, useModel: false })).status).toBe(400);
  expect((await post({ ...req, documentIds: [secondId, item.document_id] })).status).toBe(409);
  expect(sent).toHaveLength(0);
  const brief = Brief.parse(await (await post(req)).json());
  expect(brief.reading?.processing).toBe("model-assisted");
  expect(brief.reading?.campus?.documents.map((d) => d.documentId)).toEqual(req.documentIds);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    question: req.query,
    format: "comparison",
    documents: [
      { id: "D1", text: body },
      { id: "D2", text: secondQuote },
    ],
  });
  expect(JSON.stringify(sent)).not.toContain(snapshot);
  expect(JSON.stringify(sent)).not.toContain(secondUrl);
  let saved: string | null = null;
  const memory = {
    getItem: () => saved,
    setItem: (_: string, s: string) => {
      saved = s;
    },
  };
  saveBrief(brief, memory);
  const report = briefMarkdown(loadBriefs(memory)[0]!);
  expect(report).toContain("| 办理方式 | 到窗口 [1.1] | 待核验 |");
  expect(report).toContain("| 时间 | 待核验 | 周三下午 [2.1] |");
  wrong = true;
  const invalid = Brief.parse(await (await post(req)).json());
  expect(invalid.reading?.processing).toBe("model-fallback-local");
  expect(invalid.reading?.comparison).toBeUndefined();
  expect(briefMarkdown(invalid)).toContain(secondQuote);
});
