import { addCondition, progress, chooseGroup } from "../workspace/workspace-actions";
import { expect, test } from "@playwright/test";

test("search results are displayed as unverified discovery snippets", async ({ page }) => {
  await page.route("**/api/search/discover", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        provider: "exa",
        requestIds: ["e2e-request"],
        strategy: "model-expanded",
        queries: [
          { query: "2027 USTC undergraduate summer research", purpose: "用户原始描述" },
          {
            query: "USTC official undergraduate research program laboratory",
            purpose: "补充官方实验室来源",
          },
        ],
        searchTimeMs: 48,
        resolvedSearchTypes: ["neural"],
        costUsd: 0.007,
        warnings: [],
        notices: [],
        results: [
          {
            rank: 1,
            providerResultId: "exa-e2e-1",
            url: "https://env.ustc.edu.cn/notice",
            title: "USTC official research notice",
            publishedAt: "2026-12-01",
            author: "USTC",
            providerScore: 0.87,
            highlights: ["Undergraduate students may apply for the summer research program."],
            matchedQueries: [
              "2027 USTC undergraduate summer research",
              "USTC official undergraduate research program laboratory",
            ],
            providerRanks: [1, 2],
          },
        ],
      }),
    }),
  );
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("2027 USTC undergraduate summer research");
  await page
    .getByRole("form", { name: "提问" })
    .getByRole("button", { name: "搜索网页", exact: true })
    .click();
  const consent = page.getByRole("dialog");
  await expect(consent.getByRole("heading", { name: "确认发送检索请求" })).toBeVisible();
  await expect(
    consent.getByText("2027 USTC undergraduate summer research", { exact: true }),
  ).toBeVisible();
  await consent.getByRole("button", { name: "确认并搜索" }).click();
  await expect(page.getByText(/找到 1 个网页/)).toBeVisible();
  await page.screenshot({ path: "data/captures/ui-screenshots/multi-query-search.png" });
  await expect(page.getByRole("link", { name: "USTC official research notice" })).toBeVisible();
  await expect(page.getByText(/摘要未核实/)).toBeVisible();
  await page.getByText("检索详情", { exact: true }).click();
  await expect(
    page.getByText(/检索角度 2：USTC official undergraduate research program laboratory/),
  ).toBeVisible();
  await expect(page.getByText(/2 条查询命中/)).toBeVisible();
});

test("HTTP-only discovery links explain why full-text acquisition is unavailable", async ({
  page,
}) => {
  await page.route("**/api/search/discover", (route) =>
    route.fulfill({
      json: {
        provider: "exa",
        requestIds: ["http-link"],
        strategy: "direct",
        queries: [{ query: "CAS institute undergraduate research", purpose: "用户原始描述" }],
        searchTimeMs: 10,
        resolvedSearchTypes: ["neural"],
        costUsd: 0.001,
        warnings: [],
        notices: [],
        results: [
          {
            rank: 1,
            providerResultId: "http-only",
            url: "http://ict.cas.cn/example",
            title: "Institute notice",
            publishedAt: null,
            author: null,
            providerScore: null,
            highlights: ["Undergraduate research opportunity"],
            matchedQueries: ["CAS institute undergraduate research"],
            providerRanks: [1],
          },
        ],
      },
    }),
  );
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("CAS institute undergraduate research");
  await page
    .getByRole("form", { name: "提问" })
    .getByRole("button", { name: "搜索网页", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "确认并搜索" }).click();
  const card = page.locator(".search-result-card");
  await expect(card.getByText(/暂不支持全文获取：目前仅接受公开 HTTPS 链接/)).toBeVisible();
  await expect(card.getByRole("checkbox")).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Institute notice" })).toHaveAttribute(
    "href",
    "http://ict.cas.cn/example",
  );
});

test("search provider configuration failure is visible and does not invent results", async ({
  page,
}) => {
  await page.route("**/api/search/discover", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Search provider is not configured" }),
    }),
  );
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("2027 USTC undergraduate summer research");
  await page
    .getByRole("form", { name: "提问" })
    .getByRole("button", { name: "搜索网页", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "确认并搜索" }).click();
  await expect(page.getByText(/搜索服务尚未配置/).first()).toBeVisible();
  await expect(page.locator(".search-result-card")).toHaveCount(0);
});

test("live local API exposes missing provider configuration instead of fabricated results", async ({
  page,
}) => {
  const healthResponse = await page.request.get("/api/health");
  expect(healthResponse.ok()).toBeTruthy();
  const health = (await healthResponse.json()) as { searchProvider: string | null };
  test.skip(
    health.searchProvider !== null,
    "A live search provider is configured; mocked provider tests cover this UI state.",
  );
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("2027 USTC undergraduate summer research");
  await page
    .getByRole("form", { name: "提问" })
    .getByRole("button", { name: "搜索网页", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "确认并搜索" }).click();
  await expect(page.getByText(/搜索服务尚未配置/).first()).toBeVisible();
  await expect(page.locator(".search-result-card")).toHaveCount(0);
});

test("local public snapshot can be inspected and analyzed without a search provider", async ({
  page,
}) => {
  const versionId = "a".repeat(64);
  const url = "https://example.org/public";
  const quote = "Undergraduates may apply.";
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({
      json: {
        sources: [
          {
            versionId,
            title: "Public snapshot fixture",
            url,
            kind: "research",
            acquiredAt: "2026-12-17T00:00:00Z",
            characters: quote.length,
          },
        ],
      },
    }),
  );
  await page.route("**/api/sources/local/" + versionId, (route) =>
    route.fulfill({ json: { versionId, content: quote } }),
  );
  await page.route("**/api/sources/local/" + versionId + "/analyze", (route) =>
    route.fulfill({
      json: {
        source: {
          sourceVersionId: versionId,
          sourceId: "fixture",
          title: "Public snapshot fixture",
          url,
          contentCharacters: quote.length,
          acquiredAt: "2026-12-17T00:00:00Z",
          reportedPublishedAt: null,
          captureMethod: "direct-http",
          stored: false,
        },
        extraction: {
          sourceVersionId: versionId,
          textCoverage: "full",
          sourceCharacters: quote.length,
          processedCharacters: quote.length,
          proposals: [
            {
              id: "proposal-1",
              subjectId: "fixture",
              statement: "Undergraduates may apply.",
              quote,
              categoryHint: "eligibility",
              temporalHint: null,
              grounding: "quote-attached",
              evidence: [{ sourceVersionId: versionId, start: 0, end: quote.length, quote }],
            },
          ],
        },
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await page.getByRole("button", { name: /更多操作 .*fixture/ }).click();
  await page.getByRole("menuitem", { name: "查看原文与分析" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("查看原文").click();
  await expect(dialog.getByText(quote, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "开始分析" }).click();
  await expect(dialog.getByText("模型提取（1）")).toBeVisible();
  await expect(dialog.getByText(/原文位置/)).toHaveCount(0);
  await dialog.getByRole("button", { name: "定位原文" }).click();
  await expect(dialog.locator("mark")).toHaveText(quote);
  await expect(dialog.getByText(/原文位置/)).toBeHidden();
  await dialog.getByText("快照版本", { exact: true }).click();
  await expect(dialog.getByText("原文位置 0–" + quote.length)).toBeVisible();
  await expect(dialog.getByText(versionId, { exact: true })).toBeVisible();
});

test("local snapshot model failure can be retried and does not invent facts", async ({ page }) => {
  const versionId = "b".repeat(64);
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({
      json: {
        sources: [
          {
            versionId,
            title: "Failure fixture",
            url: "https://example.org/public",
            kind: "research",
            acquiredAt: "2026-12-17T00:00:00Z",
            characters: 30,
          },
        ],
      },
    }),
  );
  await page.route("**/api/sources/local/" + versionId, (route) =>
    route.fulfill({ json: { content: "Original snapshot" } }),
  );
  await page.route("**/api/sources/local/" + versionId + "/analyze", (route) =>
    route.fulfill({ status: 502, json: { error: "failed" } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await page.getByRole("button", { name: /更多操作 .*fixture/ }).click();
  await page.getByRole("menuitem", { name: "查看原文与分析" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "开始分析" }).click();
  await expect(dialog.getByText(/分析未完成，请重试/)).toBeVisible();
  await expect(dialog.getByText(/模型提取（/)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "开始分析" })).toBeEnabled();
});

test("selected search results are batch-acquired into immutable snapshots with partial model failures preserved", async ({
  page,
}) => {
  const urls = ["https://env.ustc.edu.cn/research/notice", "https://example.org/program"];
  const quote = "Undergraduate students may apply.";
  const versions = urls.map((url, i) => ({
    versionId: (i === 0 ? "c" : "d").repeat(64),
    title: i === 0 ? "USTC research notice" : "Program details",
    url,
    kind: "public-discovery",
    acquiredAt: "2026-12-17T00:00:00Z",
    characters: 120,
  }));
  let searchRequest: any = null;
  await page.route("**/api/search/discover", (route) => {
    searchRequest = route.request().postDataJSON();
    return route.fulfill({
      json: {
        provider: "exa",
        requestIds: ["batch-search"],
        strategy: "direct",
        queries: [{ query: "本科生科研项目", purpose: "用户原始描述" }],
        searchTimeMs: 45,
        resolvedSearchTypes: ["neural"],
        costUsd: 0.01,
        warnings: [],
        notices: [],
        results: urls.map((url, i) => ({
          rank: i + 1,
          providerResultId: "result-" + i,
          url,
          title: versions[i]!.title,
          publishedAt: null,
          author: null,
          providerScore: null,
          highlights: [quote],
          matchedQueries: ["本科生科研项目"],
          providerRanks: [i + 1],
        })),
      },
    });
  });
  const goal = "本科生科研项目";
  await page.route("**/api/requirements/propose", (route) =>
    route.fulfill({
      json: {
        goal,
        suggestions: [
          {
            requirement: {
              id: "r1",
              description: "允许本科生参加",
              origin: "inferred",
              importance: "unresolved",
            },
            suggestedImportance: "hard",
            userQuote: "本科生",
          },
        ],
        questions: [],
      },
    }),
  );
  let assessed: string[] = [];
  await page.route("**/api/comparison/assess", (route) => {
    const body = route.request().postDataJSON();
    assessed.push(body.versionId);
    const source = versions.find((v) => v.versionId === body.versionId)!;
    return route.fulfill({
      json: {
        source: {
          versionId: source.versionId,
          title: source.title,
          url: source.url,
          acquiredAt: source.acquiredAt,
        },
        textCoverage: "full",
        assessments: body.requirements.map((requirement: any) => ({
          requirement,
          status: "unknown",
          reason: "待核验",
          evidence: [],
        })),
      },
    });
  });
  let calls = 0;
  await page.route("**/api/sources/analyze-batch", async (route) => {
    calls++;
    expect(
      route
        .request()
        .postDataJSON()
        .sources.map((s: any) => s.url),
    ).toEqual(urls);
    return route.fulfill({
      json: {
        provider: "exa",
        requestId: "batch-content",
        costUsd: 0.02,
        results: [
          {
            url: urls[0],
            title: versions[0]!.title,
            status: "done",
            source: {
              sourceVersionId: versions[0]!.versionId,
              sourceId: "source-a",
              title: versions[0]!.title,
              url: urls[0],
              contentCharacters: 120,
              acquiredAt: "2026-12-17T00:00:00Z",
              reportedPublishedAt: null,
              captureMethod: "provider-extracted",
              stored: true,
            },
            extraction: {
              sourceVersionId: versions[0]!.versionId,
              textCoverage: "full",
              sourceCharacters: 120,
              processedCharacters: 120,
              proposals: [
                {
                  id: "p1",
                  subjectId: "s1",
                  statement: "Undergraduate students may apply.",
                  quote,
                  evidence: [
                    {
                      sourceVersionId: versions[0]!.versionId,
                      start: "Stored USTC source text. ".length,
                      end: "Stored USTC source text. ".length + quote.length,
                      quote,
                    },
                  ],
                  categoryHint: "eligibility",
                  temporalHint: null,
                  grounding: "quote-attached",
                },
              ],
            },
          },
          {
            url: urls[1],
            title: versions[1]!.title,
            status: "extraction-failed",
            source: {
              sourceVersionId: versions[1]!.versionId,
              sourceId: "source-b",
              title: versions[1]!.title,
              url: urls[1],
              contentCharacters: 80,
              acquiredAt: "2026-12-17T00:00:00Z",
              reportedPublishedAt: null,
              captureMethod: "provider-extracted",
              stored: true,
            },
          },
        ],
      },
    });
  });
  await page.route("**/api/sources/local/" + versions[0]!.versionId, (route) =>
    route.fulfill({
      json: { versionId: versions[0]!.versionId, content: "Stored USTC source text. " + quote },
    }),
  );
  await page.route("**/api/sources/local/" + versions[1]!.versionId, (route) =>
    route.fulfill({
      json: { versionId: versions[1]!.versionId, content: "Stored source text for retry." },
    }),
  );
  await page.route("**/api/sources/local/" + versions[1]!.versionId + "/analyze", (route) =>
    route.fulfill({
      json: {
        source: {
          sourceVersionId: versions[1]!.versionId,
          sourceId: "source-b",
          title: versions[1]!.title,
          url: urls[1],
          contentCharacters: 80,
          acquiredAt: "2026-12-17T00:00:00Z",
          reportedPublishedAt: null,
          captureMethod: "provider-extracted",
          stored: false,
        },
        extraction: {
          sourceVersionId: versions[1]!.versionId,
          textCoverage: "full",
          sourceCharacters: 80,
          processedCharacters: 80,
          proposals: [],
        },
      },
    }),
  );
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({
      json: {
        sources: versions.map((v) => ({
          versionId: v.versionId,
          title: v.title,
          url: v.url,
          acquiredAt: v.acquiredAt,
        })),
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill("本科生科研项目");
  await page.getByRole("button", { name: "开始研究" }).click();
  await page.getByRole("button", { name: "确认需求" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("button", { name: "允许本科生参加", exact: true }).click();
  await panel.getByRole("button", { name: "确认", exact: true }).click();
  await page.getByRole("button", { name: "核对检索词", exact: true }).click();
  const consent = page.getByRole("dialog");
  await expect(consent.getByText("允许本科生参加", { exact: false })).toBeVisible();
  await consent.getByRole("button", { name: "确认并搜索" }).click();
  await expect(page.locator(".search-result-card")).toHaveCount(2);
  expect(searchRequest.confirmedRequirements).toEqual([
    expect.objectContaining({ description: "允许本科生参加", importance: "hard", origin: "user" }),
  ]);
  await expect(page.getByRole("button", { name: /获取全文并分析/ })).toBeDisabled();
  const checks = page.getByRole("checkbox", { name: "加入全文获取" });
  await checks.nth(0).check();
  await checks.nth(1).check();
  await expect(page.getByRole("button", { name: "获取全文并分析（2/5）" })).toBeEnabled();
  await page.getByRole("button", { name: "获取全文并分析（2/5）" }).click();
  await expect(page.getByText("已保存并分析")).toBeVisible();
  await expect(page.getByText("已保存，分析失败")).toBeVisible();
  await page.screenshot({ path: "data/captures/ui-screenshots/batch-acquisition.png" });
  await expect(
    page.getByText("Undergraduate students may apply.", { exact: true }).last(),
  ).toBeVisible();
  expect(calls).toBe(1);
  await page
    .locator(".search-result-card")
    .first()
    .getByRole("button", { name: "查看原文" })
    .click();
  const savedDialog = page.getByRole("dialog");
  await savedDialog.getByRole("button", { name: "查看原文" }).click();
  await expect(savedDialog.getByText("Stored USTC source text. " + quote)).toBeVisible();
  await expect(savedDialog.getByText("模型提取（1）")).toBeVisible();
  await savedDialog.getByRole("button", { name: "定位原文" }).click();
  await expect(savedDialog.locator("mark")).toHaveText(quote);
  await savedDialog.getByRole("button", { name: "关闭" }).click();
  await page.getByRole("button", { name: "查看原文并重试" }).click();
  const retryDialog = page.getByRole("dialog");
  await retryDialog.getByText("查看原文").click();
  await expect(retryDialog.getByText("Stored source text for retry.")).toBeVisible();
  await retryDialog.getByRole("button", { name: "开始分析" }).click();
  await expect(retryDialog.getByText("模型提取（0）")).toBeVisible();
  await retryDialog.getByRole("button", { name: "关闭" }).click();
  await page.getByRole("button", { name: "比较已获取资料" }).click();
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByText("USTC research notice")).toBeVisible();
  await expect(panel.getByText("Program details")).toBeVisible();
  await panel.getByRole("button", { name: "调整选择" }).click();
  await expect(panel.getByRole("checkbox", { name: /USTC research notice/ })).toBeChecked();
  await expect(panel.getByRole("checkbox", { name: /Program details/ })).toBeChecked();
  await panel.getByRole("button", { name: "开始候选比较" }).click();
  const comparison = page.getByRole("dialog");
  await expect(comparison.getByRole("button", { name: "导出对比 JSON" })).toBeEnabled();
  expect(assessed.sort()).toEqual(versions.map((v) => v.versionId).sort());
  await page.screenshot({ path: "data/captures/ui-screenshots/live-slice-comparison.png" });
  await comparison.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "保存工作区");
  await expect(page.getByText(/已保存此工作区/)).toBeVisible();
});

test("follow-up searches require confirmation and merge candidates instead of replacing them", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/search/discover", (route) => {
    const body = route.request().postDataJSON();
    calls++;
    const first = calls === 1;
    return route.fulfill({
      json: {
        provider: "exa",
        requestIds: ["round-" + calls],
        strategy: "direct",
        queries: [{ query: body.query, purpose: "用户原始描述" }],
        searchTimeMs: 10,
        resolvedSearchTypes: ["neural"],
        costUsd: first ? 0.01 : 0.02,
        warnings: [],
        notices: [],
        results: [
          {
            rank: 1,
            providerResultId: "id-" + calls,
            url: first ? "https://example.org/first" : "https://example.org/second",
            title: first ? "First university lab" : "Second national laboratory",
            publishedAt: null,
            author: null,
            providerScore: null,
            highlights: ["Official undergraduate summer research"],
            matchedQueries: [body.query],
            providerRanks: [1],
          },
        ],
      },
    });
  });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("2027 年暑期本科生 AI 科研");
  await page
    .getByRole("form", { name: "提问" })
    .getByRole("button", { name: "搜索网页", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "确认并搜索" }).click();
  await expect(page.getByText("First university lab")).toBeVisible();
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("再找其他高校和国家实验室");
  await page
    .getByRole("form", { name: "提问" })
    .getByRole("button", { name: "搜索网页", exact: true })
    .click();
  const consent = page.getByRole("dialog");
  await expect(consent.getByText("再找其他高校和国家实验室", { exact: true })).toBeVisible();
  await consent.getByRole("button", { name: "确认并搜索" }).click();
  await expect(page.getByText("First university lab")).toBeVisible();
  await expect(page.getByText("Second national laboratory")).toBeVisible();
  await expect(page.getByRole("heading", { name: "2 个网页" })).toBeVisible();
  await expect(page.getByText(/新增 1 个网页，共 2 个/)).toBeVisible();
  expect(calls).toBe(2);
});

test("a search can be edited and resumed with pending choices without another request", async ({
  page,
}) => {
  let searches = 0;
  await page.route("**/api/requirements/propose", (r) =>
    r.fulfill({ json: { goal: "科研", suggestions: [], questions: ["希望什么方向？"] } }),
  );
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [] } }));
  await page.route("**/api/search/discover", (r) => {
    searches++;
    const { query, confirmedRequirements } = r.request().postDataJSON();
    expect(query).toBe("本科科研 计算机学院");
    expect(confirmedRequirements).toMatchObject([{ description: "仅限暑期", importance: "soft" }]);
    return r.fulfill({
      json: {
        provider: "fixture",
        requestIds: ["1"],
        strategy: "direct",
        queries: [{ query, purpose: "检索" }],
        searchTimeMs: 5,
        resolvedSearchTypes: [],
        costUsd: null,
        warnings: [],
        notices: [],
        results: [
          {
            rank: 1,
            providerResultId: "1",
            url: "https://example.org/research",
            title: "本科科研项目",
            publishedAt: null,
            author: null,
            providerScore: null,
            highlights: ["参加科研项目"],
            matchedQueries: [query],
            providerRanks: [1],
          },
        ],
      },
    });
  });
  await page.goto("/");
  const panel = page.locator(".source-panel");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill("我想找一个科研项目");
  await page.getByRole("button", { name: "开始研究" }).click();
  await page.getByRole("button", { name: "确认需求" }).click();
  await panel.getByText("希望什么方向？").click();
  await page.getByRole("textbox", { name: "希望什么方向？" }).fill("计算机");
  await page.getByRole("button", { name: "保存修改" }).click();
  await addCondition(page, "暑期");
  await panel.getByRole("button", { name: "编辑 暑期" }).click();
  await panel.getByRole("textbox", { name: "内容", exact: true }).fill("仅限暑期");
  await chooseGroup(page, "个人偏好");
  await panel.getByRole("button", { name: "保存", exact: true }).click();
  await addCondition(page, "私人未决问题", "待核实");
  await panel.getByRole("button", { name: "预览检索内容" }).click();
  const consent = page.getByRole("dialog", { name: "确认发送检索请求" });
  await consent.getByRole("button", { name: "编辑检索描述" }).click();
  await consent.getByRole("textbox", { name: "本次检索描述" }).fill("本科科研 计算机学院");
  await consent.getByRole("button", { name: "确认并搜索" }).click();
  await page.getByRole("checkbox", { name: "加入全文获取" }).check();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "保存工作区");
  await expect(panel.getByText(/已保存此工作区/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await expect(page.getByRole("checkbox", { name: "加入全文获取" })).toBeChecked();
  await expect(page.getByRole("button", { name: "获取全文并分析（1/5）" })).toBeEnabled();
  expect(searches).toBe(1);
});
