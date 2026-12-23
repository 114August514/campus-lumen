import { addCondition, progress, chooseGroup, editGoal } from "./workspace-actions";
import { expect, test } from "@playwright/test";

test("the first question stays central and the independent service disclosure is reachable", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "你想了解什么？" })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "工作区面板" })).toBeHidden();
  await expect(page.getByRole("button", { name: "打开工作区" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.locator("link[rel=icon]")).toHaveAttribute("href", "/campus-lumen-mark.svg");
  await expect(page.locator(".rail img,.home-heading img")).toHaveCount(2);
  await page.getByRole("button", { name: "使用帮助" }).click();
  await expect(page.getByText(/并非学校官方服务/)).toBeVisible();
});

test("suggested prompt enters a real information task instead of a local fake reply", async ({
  page,
}) => {
  await page.route("**/api/requirements/propose", (route) =>
    route.fulfill({
      json: {
        goal: "本科生暑期科研",
        suggestions: [],
        questions: [],
      },
    }),
  );
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({ json: { sources: [] } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: /寻找适合本科生的暑期科研机会/ }).click();
  const prompt = "帮我寻找适合本科生的暑期科研机会，先从官方实验室和学院来源开始。";
  await expect(page.getByRole("textbox", { name: "你的问题", exact: true })).toHaveValue(prompt);
  await page.getByRole("textbox", { name: "你的问题", exact: true }).press("Enter");
  await expect(page.getByText(prompt, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "本科生暑期科研", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "确认需求" })).toBeVisible();
  await expect(page.getByText(/本地交互原型 · 未连接实时任务/)).toHaveCount(0);
});

test("desktop source context panel can be hidden and restored", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await expect(page.getByRole("tablist", { name: "工作区面板" })).toBeVisible();
  await page.getByRole("button", { name: "关闭工作区" }).click();
  await expect(page.getByRole("tablist", { name: "工作区面板" })).toBeHidden();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await expect(page.getByRole("tablist", { name: "工作区面板" })).toBeVisible();
});

test("help explains authorization and the public source boundary", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await page.getByRole("button", { name: "使用帮助" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/不会在此处请求或保存你的账号凭据/)).toBeVisible();
  await dialog.getByRole("button", { name: "关闭" }).click();
  await expect(dialog).toBeHidden();
});

test("settings explain what search sends and keeps private", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "检索与保存说明");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/未确认的条件和笔记不会随检索词发送/)).toBeVisible();
  await expect(dialog.getByText(/CAMPUS_LUMEN_|现有测试/)).toHaveCount(0);
  await expect(dialog.getByText(/Exa 会收到已确认的硬性条件和偏好/)).toBeVisible();
});

test("mobile navigation opens and routes to the previously saved conversation view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开导航" }).click();
  await expect(page.getByRole("button", { name: "最近对话" })).toBeVisible();
  await page.getByRole("button", { name: "最近对话" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "最近对话" })).toBeVisible();
});

test("mobile source context opens in a drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await expect(page.getByRole("tablist", { name: "工作区面板" })).toBeVisible();
  await expect(page.getByRole("button", { name: "刷新资料库" })).toBeVisible();
});

test("closing a comparison dialog keeps the mobile source workspace open", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const source = {
    versionId: "f".repeat(64),
    title: "Mobile candidate",
    url: "https://example.org/mobile",
    acquiredAt: "2026-12-17T00:00:00Z",
  };
  await page.goto("/");
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({ json: { sources: [source] } }),
  );
  await page.route("**/api/comparison/assess", (route) => {
    const body = route.request().postDataJSON();
    return route.fulfill({
      json: {
        source,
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
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await addCondition(page, "本科生可以参加");
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  await panel.getByRole("checkbox", { name: /Mobile candidate/ }).check();
  await panel.getByRole("button", { name: "开始候选比较" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "候选资料对比" })).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(panel.getByRole("tab", { name: "比较" })).toBeVisible();
  await expect(panel.getByText("Mobile candidate")).toBeVisible();
});

test("workspace context switches between sources, requirements and artifacts", async ({ page }) => {
  await page.route("**/api/comparison/sources", (r) =>
    r.fulfill({
      json: {
        sources: [
          {
            versionId: "f".repeat(64),
            title: "公告",
            url: "https://example.org/one",
            acquiredAt: "2026-12-17T00:00:00Z",
          },
        ],
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await addCondition(page, "需提前登记");
  await addCondition(page, "能否携带背包", "待核实");
  await expect(panel.getByText("必要条件", { exact: true })).toBeVisible();
  await expect(panel.getByText("待核实", { exact: true })).toBeVisible();
  await panel.getByRole("tab", { name: "成果" }).click();
  await panel.getByRole("button", { name: "问资料或生成清单" }).click();
  await expect(
    page.getByRole("dialog", { name: "问资料" }).getByRole("button", { name: "操作清单" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "返回", exact: true }).click();
  await panel.getByRole("button", { name: "比较资料或机会" }).click();
  await panel.getByRole("checkbox", { name: /公告/ }).check();
  await expect(panel.getByRole("button", { name: "识别实际机会" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "开始候选比较" })).toBeVisible();
});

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

test("source context remains reachable at intermediate widths", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await expect(page.getByRole("button", { name: "刷新资料库" })).toBeVisible();
});

test("requirement suggestions remain unconfirmed until the user acts", async ({ page }) => {
  await page.route("**/api/requirements/propose", (route) =>
    route.fulfill({
      json: {
        goal: "比较科研机会",
        suggestions: [
          {
            requirement: {
              id: "suggestion-0",
              description: "七月完成",
              origin: "inferred",
              importance: "unresolved",
            },
            suggestedImportance: "hard",
            userQuote: "必须七月完成",
          },
        ],
        questions: ["希望研究哪个方向？"],
      },
    }),
  );
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("我想做科研，必须七月完成");
  await page.getByRole("button", { name: "帮我明确需求" }).click();
  const panel = page.locator(".source-panel");
  await expect(page.getByRole("textbox", { name: "原始问题" })).toHaveValue(
    "我想做科研，必须七月完成",
  );
  await page.getByRole("button", { name: "生成需求建议" }).click();
  await expect(panel.getByText("待确认", { exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "编辑 七月完成" })).toHaveCount(0);
  await panel.getByRole("button", { name: "七月完成", exact: true }).click();
  await expect(panel.getByRole("combobox", { name: "归类" })).toHaveText("必要条件");
  await panel.getByRole("button", { name: "确认", exact: true }).click();
  await expect(panel.getByRole("button", { name: "编辑 七月完成" })).toBeVisible();
  await panel.getByText("希望研究哪个方向？").click();
  await page.getByRole("textbox", { name: "希望研究哪个方向？" }).fill("机器学习");
  await page.getByRole("button", { name: "保存修改" }).click();
  await panel.getByRole("button", { name: "查看与编辑" }).click();
  await expect(page.getByRole("textbox", { name: "原始问题" })).toHaveValue(
    "我想做科研，必须七月完成",
  );
  await expect(page.getByRole("textbox", { name: "希望研究哪个方向？" })).toHaveValue("机器学习");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(panel.getByRole("button", { name: "编辑 七月完成" })).toBeVisible();
  await page.getByRole("button", { name: "新建对话" }).click();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await panel.getByRole("tab", { name: "需求" }).click();
  await expect(panel.getByRole("button", { name: "编辑 七月完成" })).toHaveCount(0);
});

test("manual conditions work without a model", async ({ page }) => {
  await page.route("**/api/requirements/propose", (route) =>
    route.fulfill({ status: 503, json: { error: "missing model" } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await editGoal(page, "比较实习");
  await expect(panel.getByText(/模型服务尚未配置/)).toBeVisible();
  await addCondition(page, "远程优先", "个人偏好");
  await expect(panel.getByRole("button", { name: "编辑 远程优先" })).toBeVisible();
  await panel.getByRole("button", { name: "编辑 远程优先" }).click();
  await panel.getByRole("button", { name: "移除", exact: true }).click();
  await expect(panel.getByRole("button", { name: "编辑 远程优先" })).toHaveCount(0);
});

test("cancelling or starting a new conversation discards a pending requirement response", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const data = { goal: "迟到的模型结果", suggestions: [], questions: [] };
  await page.route("**/api/requirements/propose", async (route) => {
    await gate;
    await route.fulfill({ json: data }).catch(() => {});
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await editGoal(page, "比较竞赛");
  await panel.getByRole("button", { name: "取消需求理解" }).click();
  await panel.getByRole("button", { name: "查看与编辑" }).click();
  await expect(page.getByRole("button", { name: "生成需求建议" })).toBeEnabled();
  await page.getByRole("button", { name: "生成需求建议" }).click();
  await page.getByRole("button", { name: "新建对话" }).click();
  await page.getByRole("button", { name: "打开工作区" }).click();
  release();
  await panel.getByRole("tab", { name: "需求" }).click();
  await panel.getByRole("button", { name: "编辑需求" }).click();
  await expect(page.getByRole("textbox", { name: "原始问题" })).toHaveValue("");
  await expect(panel.getByText(data.goal)).toHaveCount(0);
});

test("mobile requirement entry remains usable without a model", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill("比较开源项目");
  await page.getByRole("button", { name: "帮我明确需求" }).click();
  const panel = page.locator(".source-panel");
  await expect(page.getByRole("textbox", { name: "原始问题" })).toHaveValue("比较开源项目");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole("button", { name: "帮我明确需求" }).click();
  await expect(page.getByRole("textbox", { name: "原始问题" })).toHaveValue("比较开源项目");
  await page.getByRole("button", { name: "保存修改" }).click();
  await addCondition(page, "允许初学者");
  await expect(panel.getByRole("button", { name: "编辑 允许初学者" })).toBeVisible();
});

test("long requirement results do not stretch the desktop workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  const question = "你能接受的开始时间、结束时间、项目总时长、每周投入范围以及其他时间安排是什么？";
  await page.route("**/api/requirements/propose", (route) =>
    route.fulfill({
      json: {
        goal: "比较科研机会",
        suggestions: Array.from({ length: 12 }, (_, i) => ({
          requirement: {
            id: "s-" + i,
            description: "待确认的条件 " + i,
            origin: "inferred",
            importance: "unresolved",
          },
          suggestedImportance: "unresolved",
          userQuote: null,
        })),
        questions: [question],
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await editGoal(page, "比较科研机会");
  await expect(panel.getByText(question, { exact: true })).toBeVisible();
  const geometry = await panel.getByRole("tabpanel", { name: "需求" }).evaluate((el) => ({
    visible: el.clientHeight,
    content: el.scrollHeight,
    pageHeight: document.documentElement.scrollHeight,
    viewport: window.innerHeight,
  }));
  expect(geometry.content).toBeGreaterThan(geometry.visible);
  expect(geometry.pageHeight).toBeLessThanOrEqual(geometry.viewport + 30);
  await panel.getByText(question, { exact: true }).click();
  await page.getByRole("textbox", { name: question }).fill("每周十小时");
  await expect(page.getByRole("textbox", { name: question })).toHaveValue("每周十小时");
});

test("candidate comparison surfaces historical-year and identity-scope warnings with evidence", async ({
  page,
}) => {
  const source = {
    versionId: "e".repeat(64),
    title: "2026 summer research notice",
    url: "https://example.org/2026",
    acquiredAt: "2026-12-17T00:00:00Z",
  };
  const content = "2026年暑期. international participants. Passport Data Page. Visa Application.";
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({ json: { sources: [source] } }),
  );
  await page.route("**/api/sources/local/" + source.versionId, (route) =>
    route.fulfill({ json: { versionId: source.versionId, content } }),
  );
  await page.route("**/api/comparison/assess", (route) => {
    const body = route.request().postDataJSON();
    const year = body.requirements.find((r: any) => r.description.includes("2027年暑期"));
    const local = body.requirements.find((r: any) =>
      r.description.includes("中国大陆本校大二本科生"),
    );
    const yearEvidence = {
      sourceVersionId: source.versionId,
      start: content.indexOf("2026年暑期"),
      end: content.indexOf("2026年暑期") + 7,
      quote: "2026年暑期",
    };
    const internationalEvidence = [
      "international participants",
      "Passport Data Page",
      "Visa Application",
    ].map((quote) => ({
      sourceVersionId: source.versionId,
      start: content.indexOf(quote),
      end: content.indexOf(quote) + quote.length,
      quote,
    }));
    return route.fulfill({
      json: {
        source,
        textCoverage: "full",
        modelStatus: "unavailable",
        assessments: [
          {
            requirement: year,
            status: "violated",
            reason: "来源明确为2026年往期通知",
            evidence: [yearEvidence],
          },
          {
            requirement: local,
            status: "unknown",
            reason: "来源含国际来访者和护照/签证前提，适用对象待核实",
            evidence: internationalEvidence,
          },
        ],
        warnings: [
          {
            code: "historical-period",
            requirementId: year.id,
            message: "来源明确指向2026年暑期，与目标2027年不一致。这是往期信息。",
            evidence: [yearEvidence],
          },
          {
            code: "eligibility-scope",
            requirementId: local.id,
            message:
              "来源提及国际来访者、护照或签证等身份/入境前提，不能据此认定中国大陆或本校在读本科生符合资格。请向主办方核实适用对象。",
            evidence: internationalEvidence,
          },
        ],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await addCondition(page, "项目时间必须是2027年暑期");
  await addCondition(page, "面向中国大陆本校大二本科生");
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  await panel.getByRole("checkbox", { name: /2026 summer research notice/ }).check();
  await panel.getByRole("button", { name: "开始候选比较" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /查看 3 项风险提示/ }).click();
  await expect(dialog.getByText(/模型评估暂不可用/)).toBeVisible();
  await expect(dialog.getByText(/来源明确指向2026年暑期/)).toBeVisible();
  await expect(dialog.getByText(/不能据此认定中国大陆或本校在读本科生符合资格/)).toBeVisible();
  const risks = dialog.getByRole("region", { name: "风险提示" });
  const table = dialog.getByRole("table", { name: "候选资料对比表" });
  for (const quote of ["2026年暑期", "international participants"]) {
    await expect(risks.getByText(quote, { exact: true })).toBeVisible();
    await expect(table.getByText(quote, { exact: true })).toBeVisible();
  }
  const original = dialog.getByRole("link", { name: "example.org", exact: true });
  await expect(original).toHaveAttribute("title", source.url);
  await expect(original).toHaveAttribute("href", source.url);
  await dialog.getByRole("button", { name: "定位原文" }).first().click();
  const snapshotDialog = page.getByRole("dialog").last();
  await expect(snapshotDialog.locator("mark")).toHaveText("2026年暑期");
  await snapshotDialog.getByRole("button", { name: "关闭" }).click();
});

test("candidate comparison preserves failed candidates, evidence, and stale requirements; exports a partial artifact", async ({
  page,
}) => {
  const sources = [
    {
      versionId: "a".repeat(64),
      title: "科研资料 A",
      url: "https://example.org/a",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
    {
      versionId: "b".repeat(64),
      title: "科研资料 B",
      url: "https://example.org/b",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
  ];
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources } }));
  await page.route("**/api/comparison/assess", async (r) => {
    const body = r.request().postDataJSON();
    if (body.versionId === sources[1]!.versionId)
      return r.fulfill({ status: 502, json: { error: "failed" } });
    return r.fulfill({
      json: {
        source: sources[0],
        textCoverage: "full",
        assessments: body.requirements.map((requirement: any) => ({
          requirement,
          status: "met",
          reason: "资料明确允许",
          evidence: [
            {
              sourceVersionId: sources[0]!.versionId,
              start: 0,
              end: 25,
              quote: "Undergraduates may apply.",
            },
          ],
        })),
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await addCondition(page, "本科生可以申请");
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  await panel.getByRole("checkbox", { name: /科研资料 A/ }).check();
  await panel.getByRole("checkbox", { name: /科研资料 B/ }).check();
  await panel.getByRole("button", { name: "开始候选比较" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("可能符合")).toBeVisible();
  await expect(dialog.getByText("Undergraduates may apply.")).toBeVisible();
  await expect(dialog.getByText("评估失败 · 可重试")).toBeVisible();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "导出对比 JSON" }).click();
  expect((await download).suggestedFilename()).toBe("campus-lumen-comparison.json");
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await panel.getByRole("tab", { name: "需求" }).click();
  await panel.getByRole("button", { name: "编辑 本科生可以申请" }).click();
  await panel.getByRole("button", { name: "移除", exact: true }).click();
  await panel.getByRole("tab", { name: "比较" }).click();
  await panel.getByRole("button", { name: "查看最近比较" }).click();
  await expect(dialog.getByText(/条件已变化/)).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await page.getByRole("button", { name: "新建对话" }).click();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("button", { name: "查看最近比较" })).toHaveCount(0);
});

test("information task prepares requirements and sources concurrently, restores checkpoint, retries only incomplete candidates", async ({
  page,
}) => {
  const sources = [
    {
      versionId: "a".repeat(64),
      title: "活动 A",
      url: "https://example.org/a",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
    {
      versionId: "b".repeat(64),
      title: "活动 B",
      url: "https://example.org/b",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
  ];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const calls: string[] = [];
  await page.route("**/api/requirements/propose", async (r) => {
    await gate;
    return r.fulfill({
      json: {
        goal: "比较活动",
        suggestions: [
          {
            requirement: {
              id: "s",
              description: "允许个人参加",
              origin: "inferred",
              importance: "unresolved",
            },
            suggestedImportance: "hard",
            userQuote: "必须个人参加",
          },
        ],
        questions: [],
      },
    });
  });
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources } }));
  await page.route("**/api/comparison/assess", (r) => {
    const body = r.request().postDataJSON();
    const source = sources.find((s) => s.versionId === body.versionId)!;
    calls.push(source.versionId);
    if (source === sources[1] && calls.filter((id) => id === source.versionId).length === 1)
      return r.fulfill({ status: 502, json: { error: "temporary failure" } });
    return r.fulfill({
      json: {
        source,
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
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("我想找活动，必须个人参加");
  await page.getByRole("button", { name: "开始研究" }).click();
  await expect(page.getByText(/公开资料：2 份/)).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "整理需求" })).toBeVisible();
  await page.getByRole("button", { name: "确认需求" }).click();
  release();
  const panel = page.locator(".source-panel");
  await panel.getByRole("button", { name: "允许个人参加", exact: true }).click();
  await panel.getByRole("button", { name: "确认", exact: true }).click();
  await panel.getByRole("tab", { name: "比较" }).click();
  await panel.getByRole("checkbox", { name: /活动 A/ }).check();
  await panel.getByRole("checkbox", { name: /活动 B/ }).check();
  await panel.getByRole("button", { name: "开始候选比较" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("评估失败 · 可重试")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "导出对比 JSON" })).toBeEnabled();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "保存工作区");
  await expect(page.getByText(/已保存此工作区/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await expect(panel.getByRole("button", { name: "继续未完成评估" })).toBeEnabled();
  await panel.getByRole("button", { name: "继续未完成评估" }).click();
  await expect(dialog.getByText("评估失败 · 可重试")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "导出对比 JSON" })).toBeEnabled();
  expect(calls.filter((id) => id === sources[0]!.versionId)).toHaveLength(1);
  expect(calls.filter((id) => id === sources[1]!.versionId)).toHaveLength(2);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "删除保存副本");
  await page.getByRole("button", { name: "确认删除" }).click();
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await expect(page.getByText("没有已保存的工作区。")).toBeVisible();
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
  const panel = page.locator(".source-panel");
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

test("opportunity resolution shows evidence, separates model suggestions from user review, and restores checkpoint", async ({
  page,
}) => {
  const sources = [
    {
      versionId: "a".repeat(64),
      title: "Program notice",
      url: "https://example.org/a",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
    {
      versionId: "b".repeat(64),
      title: "Organizer details",
      url: "https://example.org/b",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
  ];
  const content = "Research Program. University A. Summer 2027.";
  const quote = (source: (typeof sources)[number], text: string) => ({
    sourceVersionId: source.versionId,
    start: content.indexOf(text),
    end: content.indexOf(text) + text.length,
    quote: text,
  });
  let calls = 0;
  await page.route("**/api/comparison/sources", (route) => route.fulfill({ json: { sources } }));
  await page.route("**/api/opportunities/resolve", (route) => {
    calls++;
    expect(route.request().postDataJSON().versionIds).toEqual(sources.map((s) => s.versionId));
    return route.fulfill({
      json: {
        versionIds: sources.map((s) => s.versionId),
        sources: sources.map((source) => ({
          source,
          state: "complete",
          textCoverage: "full",
          unanchoredCount: 0,
          mentionCount: 1,
          limitReached: false,
        })),
        proposals: [
          {
            id: "proposal-a",
            title: "Research Program",
            kind: "program",
            status: "possible-match",
            mentions: sources.map((source) => ({
              source,
              kind: "program",
              title: quote(source, "Research Program"),
              organizer: quote(source, "University A"),
              period: quote(source, "Summer 2027"),
            })),
          },
        ],
      },
    });
  });
  await page.route("**/api/sources/local/" + sources[0]!.versionId, (route) =>
    route.fulfill({ json: { versionId: sources[0]!.versionId, content } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  await panel.getByRole("checkbox", { name: /Program notice/ }).check();
  await panel.getByRole("checkbox", { name: /Organizer details/ }).check();
  await panel.getByRole("button", { name: "识别实际机会" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("是否为同一机会？")).toBeVisible();
  await dialog.getByRole("button", { name: "定位原文" }).first().click();
  const reader = page.getByRole("dialog").last();
  await expect(reader.locator("mark")).toHaveText("Research Program");
  await reader.getByRole("button", { name: "关闭", exact: true }).click();
  await dialog.getByRole("button", { name: "确认同一机会" }).click();
  await expect(dialog.getByText(/已确认是同一机会/)).toBeVisible();
  await page.screenshot({ path: "data/captures/ui-screenshots/opportunity-review.png" });
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "保存工作区");
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await panel.getByRole("button", { name: "查看机会识别结果" }).click();
  await expect(dialog.getByText(/已确认是同一机会/)).toBeVisible();
  await dialog.getByRole("button", { name: "保持分开" }).click();
  await expect(dialog.getByText("已分开")).toBeVisible();
  await dialog.getByRole("button", { name: "撤销确认" }).click();
  await expect(dialog.getByText("是否为同一机会？")).toBeVisible();
  expect(calls).toBe(1);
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

test("restoring a saved checkpoint from Task A clears DeepResearch and brief state via both entries without overwriting Task A", async ({
  page,
}) => {
  let externalCalls = 0;
  const sourceA = {
    versionId: "a".repeat(64),
    title: "任务甲公开资料",
    url: "https://example.org/task-a",
    acquiredAt: "2026-12-19T00:00:00Z",
  };
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [sourceA] } }));
  await page.route("**/api/requirements/propose", (r) => {
    externalCalls++;
    const body = r.request().postDataJSON() as { text: string };
    const isTaskA = body.text.includes("任务甲");
    return r.fulfill({
      json: {
        goal: isTaskA ? "任务甲目标" : "任务乙目标",
        suggestions: [],
        questions: [],
        plan: {
          publicQuery: isTaskA ? "任务甲首轮检索" : "任务乙首轮检索",
          verifyQuery: isTaskA ? "任务甲补查检索" : "任务乙补查检索",
          format: "answer",
          approach: isTaskA ? "任务甲研究路径" : "任务乙研究路径",
        },
      },
    });
  });
  await page.route("**/api/brief/read", (r) => {
    externalCalls++;
    const body = r.request().postDataJSON() as { question: string };
    return r.fulfill({
      json: {
        id: "11111111-1111-4111-8111-111111111111",
        createdAt: "2026-12-19T00:00:00Z",
        mode: "reading",
        goal: body.question,
        reading: {
          format: "answer",
          processing: "model-assisted",
          answer: { passages: [{ text: "任务甲资料答复。", references: ["1.1"] }], unanswered: [] },
        },
        requirements: [],
        choices: [
          {
            name: sourceA.title,
            members: [
              {
                source: sourceA,
                excerpts: [
                  { sourceVersionId: sourceA.versionId, start: 0, end: 6, quote: "任务甲引文句" },
                ],
                findings: [],
                incomplete: false,
              },
            ],
          },
        ],
        openQuestions: [],
        completed: [],
        note: "",
        turns: [],
      },
    });
  });
  await page.route("**/api/research/run", (r) => {
    externalCalls++;
    const line = JSON.stringify({
      kind: "pass",
      pass: {
        query: "任务甲首轮检索",
        focus: "任务甲首轮检索",
        gap: "",
        found: 1,
        pages: [sourceA],
        cost: null,
        skipped: 0,
      },
    });
    return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: line + "\n" });
  });

  await page.goto("/");
  // 1. Create and save Task B as the workspace checkpoint.
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("任务乙：对比交换项目费用与时长");
  await page.getByRole("button", { name: "开始研究" }).click();
  await expect(page.getByRole("heading", { name: "任务乙目标" })).toBeVisible();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "保存工作区");
  await expect(page.getByText(/已保存此工作区/)).toBeVisible();

  // 2. Start Task A with its own DeepResearch state and brief artifact.
  await page.getByRole("button", { name: "新建对话" }).click();
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("任务甲：评估实验室暑研资格");
  await page.getByRole("button", { name: "开始研究" }).click();
  await expect(page.getByRole("heading", { name: "任务甲目标" })).toBeVisible();
  await page.getByRole("button", { name: "深度研究" }).click();
  await page
    .getByRole("dialog", { name: "确认调研方案" })
    .getByRole("button", { name: "确认并开始研究" })
    .click();
  await expect(page.getByText("任务甲首轮检索")).toBeVisible();
  await page.getByRole("button", { name: /^公开资料：/ }).click();
  const studyDialog = page.getByRole("dialog", { name: "问资料" });
  await studyDialog.getByRole("checkbox", { name: /任务甲公开资料/ }).check();
  await studyDialog.getByRole("button", { name: "生成答复" }).click();
  await expect(page.getByRole("dialog", { name: "问题答复" })).toBeVisible();
  await page.getByRole("button", { name: "返回任务" }).click();
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toBeVisible();

  // Record external calls before restore (restore must trigger 0 external calls).
  const callsBeforeRestore = externalCalls;

  // 3. Restore Task B via Entry 1: WorkspaceControls -> 恢复工作区.
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await page.getByRole("button", { name: "确认恢复" }).click();
  await expect(page.getByRole("heading", { name: "任务乙目标" })).toBeVisible();
  await expect(page.getByText("任务甲首轮检索")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toHaveCount(0);
  expect(externalCalls).toBe(callsBeforeRestore);

  // 4. Verify Task A's independent saved history was NOT overwritten and can be reopened cleanly.
  await page.getByRole("button", { name: "最近对话" }).click();
  const recentDialog = page.getByRole("dialog");
  await expect(recentDialog.getByText(/任务甲：评估实验室暑研资格/)).toBeVisible();
  await recentDialog.getByRole("button", { name: "继续 任务甲：评估实验室暑研资格" }).click();
  await expect(page.getByRole("heading", { name: "任务甲目标" })).toBeVisible();
  await expect(page.getByText("任务甲首轮检索")).toBeVisible();
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toBeVisible();

  // 5. Restore Task B via Entry 2: 最近对话 -> 继续上次保存的任务.
  await page.getByRole("button", { name: "最近对话" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "继续上次保存的任务" }).click();
  await expect(page.getByRole("heading", { name: "任务乙目标" })).toBeVisible();
  await expect(page.getByText("任务甲首轮检索")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toHaveCount(0);
  expect(externalCalls).toBe(callsBeforeRestore);
});

test("brief follow-up isolates history when source selection shrinks and allows toggling source by clicking its title", async ({
  page,
}) => {
  const sourceA = {
    versionId: "1".repeat(64),
    title: "来源甲公告",
    url: "https://example.org/a",
    acquiredAt: "2026-12-19T00:00:00Z",
  };
  const sourceB = {
    versionId: "2".repeat(64),
    title: "来源乙公告",
    url: "https://example.org/b",
    acquiredAt: "2026-12-19T00:00:00Z",
  };
  const askPayloads: Array<{
    question: string;
    history?: Array<{ question: string; answer: string }>;
  }> = [];

  await page.route("**/api/comparison/sources", (r) =>
    r.fulfill({ json: { sources: [sourceA, sourceB] } }),
  );
  await page.route("**/api/brief/read", (r) => {
    const body = r.request().postDataJSON() as { question: string };
    return r.fulfill({
      json: {
        id: "22222222-2222-4222-8222-222222222222",
        createdAt: "2026-12-19T00:00:00Z",
        mode: "reading",
        goal: body.question,
        reading: {
          format: "answer",
          processing: "model-assisted",
          answer: {
            passages: [{ text: "甲免学费，乙提供宿舍。", references: ["1.1", "2.1"] }],
            unanswered: [],
          },
        },
        requirements: [],
        choices: [
          {
            name: sourceA.title,
            members: [
              {
                source: sourceA,
                excerpts: [
                  { sourceVersionId: sourceA.versionId, start: 0, end: 4, quote: "甲免学费" },
                ],
                findings: [],
                incomplete: false,
              },
            ],
          },
          {
            name: sourceB.title,
            members: [
              {
                source: sourceB,
                excerpts: [
                  { sourceVersionId: sourceB.versionId, start: 0, end: 4, quote: "乙有宿舍" },
                ],
                findings: [],
                incomplete: false,
              },
            ],
          },
        ],
        openQuestions: [],
        completed: [],
        note: "",
        turns: [],
      },
    });
  });
  await page.route("**/api/brief/ask", (r) => {
    const body = r.request().postDataJSON() as {
      question: string;
      history?: Array<{ question: string; answer: string }>;
    };
    askPayloads.push(body);
    if (askPayloads.length === 1) {
      return r.fulfill({ json: { passages: [], unanswered: ["来源乙未说明具体津贴金额"] } });
    }
    return r.fulfill({
      json: { passages: [{ text: "来源甲明确免学费。", references: ["1.1"] }], unanswered: [] },
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "资料库" }).click();
  const studyDialog = page.getByRole("dialog", { name: "问资料" });
  await studyDialog.getByRole("textbox", { name: "问题" }).fill("比较甲乙条件");
  await studyDialog.getByRole("checkbox", { name: /来源甲公告/ }).check();
  await studyDialog.getByRole("checkbox", { name: /来源乙公告/ }).check();
  await studyDialog.getByRole("button", { name: "生成答复" }).click();
  const reader = page.getByRole("dialog", { name: "问题答复" });
  await expect(reader).toBeVisible();

  // Turn 1 with [A, B]: unanswered turn mentioning Source B.
  const input = reader.getByRole("textbox", { name: "向所选资料提问" });
  await input.fill("来源乙给多少津贴？");
  await reader.getByRole("button", { name: "发送追问" }).click();
  await expect(reader.getByText(/来源乙未说明具体津贴金额/)).toBeVisible();

  // Uncheck Source B by clicking its title row text directly!
  await reader.getByText("2. 来源乙公告").click();
  await expect(reader.getByRole("checkbox", { name: "追问包含来源 2" })).not.toBeChecked();

  // Turn 2 with only [A]: must NOT send Turn 1's [A, B] history!
  await input.fill("来源甲免学费吗？");
  await reader.getByRole("button", { name: "发送追问" }).click();
  await expect(reader.getByText("来源甲明确免学费。").first()).toBeVisible();
  expect(askPayloads[1]?.history).toBeUndefined();

  await reader.getByRole("button", { name: "保存成果" }).click();
  const reopen = async () => {
    await page.reload();
    await page.getByRole("button", { name: "已保存", exact: true }).click();
    await page
      .locator(".source-panel")
      .getByRole("button", { name: "比较甲乙条件", exact: true })
      .click();
    await expect(reader.getByRole("checkbox", { name: "追问包含来源 2" })).not.toBeChecked();
  };
  await reopen();
  await expect(reader.getByRole("checkbox", { name: "追问包含来源 1" })).toBeChecked();
  expect(askPayloads).toHaveLength(2);

  // Turn 3 with same [A] scope: MUST preserve Turn 2 as normal multi-turn follow-up!
  await input.fill("还有其他费用吗？");
  await reader.getByRole("button", { name: "发送追问" }).click();
  await expect(reader.getByText("还有其他费用吗？")).toBeVisible();
  expect(askPayloads[2]?.history).toHaveLength(1);
  expect(askPayloads[2]?.history?.[0]?.question).toBe("来源甲免学费吗？");
  await reader.getByRole("button", { name: "保存成果" }).click();
  await reader.getByRole("checkbox", { name: "追问包含来源 1" }).uncheck();
  await reopen();
  await expect(reader.getByRole("checkbox", { name: "追问包含来源 1" })).not.toBeChecked();
  await expect(reader.getByRole("button", { name: "发送追问" })).toBeDisabled();
  expect(askPayloads).toHaveLength(3);
});
