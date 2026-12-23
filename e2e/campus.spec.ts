import { expect, test } from "@playwright/test";

test("campus-only reading checks the original and reopens without contacting a model or web search", async ({
  page,
}) => {
  const snapshot = "4".repeat(64);
  const source = {
    title: "校园测试资料",
    url: "https://example.ustc.edu.cn/guide",
    versionId: "c".repeat(64),
    acquiredAt: "2026-12-18T10:00:00Z",
  };
  const quote = "请提前预约。";
  const publisher = "合成资料";
  const documentId = "a".repeat(16);
  const calls: string[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "POST") calls.push(path);
    if (path === "/api/health")
      return route.fulfill({ json: { status: "ok", campusAvailable: true } });
    if (path === "/api/campus/search")
      return route.fulfill({
        json: {
          snapshot,
          total: 1,
          count: 1,
          allowExternalModel: false,
          results: [
            {
              url: source.url,
              title: source.title,
              publishedAt: null,
              author: publisher,
              providerResultId: documentId,
            },
          ],
        },
      });
    if (path === "/api/campus/read") {
      expect(request.postDataJSON()).toEqual({
        query: "预约",
        snapshot,
        urls: [source.url],
        documentIds: [documentId],
      });
      return route.fulfill({
        json: {
          id: "80ffb82d-8e5c-4cf3-bd42-825e6108cc4a",
          createdAt: source.acquiredAt,
          mode: "reading",
          goal: "预约",
          reading: {
            format: "digest",
            processing: "local-only",
            campus: {
              snapshot,
              documents: [{ documentId, publisher, publishedAt: null, format: "html" }],
            },
            answer: { passages: [{ text: quote, references: ["1.1"] }], unanswered: [] },
          },
          choices: [
            {
              name: source.title,
              members: [
                {
                  source,
                  excerpts: [
                    { sourceVersionId: source.versionId, start: 0, end: quote.length, quote },
                  ],
                  findings: [],
                  incomplete: false,
                },
              ],
            },
          ],
          requirements: [],
          note: "",
          turns: [],
        },
      });
    }
    if (path === "/api/campus/versions/" + source.versionId)
      return route.fulfill({ json: { versionId: source.versionId, content: quote } });
    return route.abort();
  });
  await page.goto("/");
  const tools = page.getByRole("form", { name: "提问" });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    await expect(tools.getByRole("button", { name: "校内资料" })).toBeVisible();
    const actions = tools.getByRole("button", { name: /^(校内资料|问资料|搜索网页)$/ });
    await expect(actions).toHaveText(["校内资料", "问资料", "搜索网页"]);
    const styles = await actions.evaluateAll((items) =>
      items.map((el) => {
        const style = getComputedStyle(el);
        const icon = el.querySelector("svg");
        const box = el.getBoundingClientRect();
        return [
          style.color,
          style.fontSize,
          style.fontWeight,
          style.lineHeight,
          box.y,
          box.height,
          icon?.getBoundingClientRect().width ?? 0,
        ];
      }),
    );
    expect(styles[1]).toEqual(styles[0]);
    expect(styles[2]).toEqual(styles[0]);
    expect(await tools.evaluate((form) => form.scrollWidth <= form.clientWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill("预约");
  await page.getByRole("button", { name: "校内资料", exact: true }).click();
  await expect(page.getByText(/仅在本机检索和摘录|USTC-Know/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "模型分析" })).toHaveCount(0);
  const choose = page.getByRole("checkbox", { name: source.title });
  await page.getByRole("button", { name: source.title }).click();
  await expect(page.getByLabel("快照原文")).toContainText(quote);
  await page.getByRole("dialog").last().getByRole("button", { name: "关闭", exact: true }).click();
  await expect(choose).not.toBeChecked();
  await choose.check();
  await page.getByRole("button", { name: "对照原文（1/4）" }).click();
  const reader = page.getByRole("dialog", { name: "校内资料摘录" });
  await expect(reader.getByText(/原文摘录，未发送给模型/)).toBeVisible();
  await expect(reader.getByRole("button", { name: "发送追问" })).toHaveCount(0);
  await reader.getByRole("button", { name: "保存成果" }).click();
  await expect(reader.getByText("已存本机")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "已保存", exact: true }).click();
  await page.locator(".source-panel").getByRole("button", { name: "预约", exact: true }).click();
  await reader.getByRole("button", { name: "修改问题和来源" }).click();
  await expect(choose).toBeChecked();
  await page.getByRole("textbox", { name: "检索校内资料" }).fill("能否提前预约？");
  await expect(choose).toBeChecked();
  await page.getByRole("button", { name: "返回", exact: true }).click();
  await page.getByRole("button", { name: "资料库", exact: true }).click();
  const study = page.getByRole("dialog", { name: "问资料" });
  await study.getByText("已保存的校内成果（1）").click();
  await study.getByRole("button", { name: "预约", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await reader.getByRole("button", { name: "核查引文 1.1" }).click();
  await expect(page.getByRole("dialog", { name: "核对原文" }).locator("mark")).toHaveText(quote);
  expect(calls).toEqual([
    "/api/campus/search",
    "/api/campus/read",
    "/api/campus/read",
    "/api/campus/search",
  ]);
});

test("campus continuation retries in place, retains cross-page selection and resets for a new query", async ({
  page,
}) => {
  const snapshot = "c".repeat(64);
  const q = "大学生研究计划";
  let attempts = 0;
  const rows = Array.from({ length: 13 }, (_, i) => ({
    title: "材料 " + (i + 1),
    url: "https://example.ustc.edu.cn/" + i,
    publishedAt: null,
    author: "教务处",
    providerResultId: i.toString(16).padStart(16, "0"),
    allowExternalModel: i !== 0,
  }));
  const reads: unknown[] = [];
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { campusAvailable: true, modelConfigured: true } }),
  );
  await page.route("**/api/campus/read", (r) => {
    reads.push(r.request().postDataJSON());
    return r.fulfill({ status: 409, json: {} });
  });
  await page.route("**/api/campus/search", (r) => {
    const data = r.request().postDataJSON();
    if (data.offset) {
      expect(data).toEqual({ query: q, offset: 10, snapshot });
      if (!attempts++) return r.fulfill({ status: 503, json: {} });
    }
    const items = data.query === q ? rows : data.query === "无匹配" ? [] : rows.slice(0, 2);
    const offset = data.offset ?? 0,
      more = items.length > offset + 10;
    return r.fulfill({
      json: {
        snapshot,
        count: 13,
        allowExternalModel: true,
        total: more ? null : items.length,
        ...(more ? { nextOffset: 10 } : {}),
        results: items.slice(offset, offset + 10),
      },
    });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill(q);
  await page.getByRole("button", { name: "校内资料", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "校内资料" });
  const btn = (name: string) => dialog.getByRole("button", { name, exact: true });
  const checks = dialog.getByRole("checkbox");
  await checks.first().check();
  await expect(btn("加载更多")).toBeVisible();
  await dialog.locator(".selectable-list").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(checks).toHaveCount(10);
  await btn("重试加载").press("Enter");
  await expect(checks.nth(10)).toBeFocused();
  await expect(checks.first()).toBeChecked();
  await expect(dialog.getByText("已显示全部 13 份资料")).toBeVisible();
  await expect(btn("加载更多")).toHaveCount(0);
  for (const i of [10, 11, 12]) await checks.nth(i).check();
  await expect(checks.nth(1)).toBeDisabled();
  await expect(btn("模型分析")).toHaveCount(0);
  await checks.first().uncheck();
  await btn("模型分析").click();
  const confirm = page.getByRole("dialog", { name: "分析所选资料" });
  await expect(confirm.getByRole("button", { name: "确认发送" })).toBeDisabled();
  await confirm.getByRole("checkbox").check();
  expect(reads).toHaveLength(0);
  await confirm.getByRole("button", { name: "确认发送" }).click();
  await expect(dialog.getByText(/版本已变化/)).toBeVisible();
  expect(reads).toEqual([
    {
      snapshot,
      query: q,
      urls: rows.slice(10).map((r) => r.url),
      documentIds: rows.slice(10).map((r) => r.providerResultId),
      useModel: true,
    },
  ]);
  await btn("模型分析").click();
  await expect(confirm.getByRole("checkbox")).not.toBeChecked();
  await confirm.getByRole("button", { name: "取消" }).click();
  const field = dialog.getByRole("textbox", { name: "检索校内资料" });
  await field.fill("少量");
  await btn("搜索").click();
  await expect(checks).toHaveCount(2);
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await field.fill("无匹配");
  await btn("搜索").click();
  await expect(dialog.getByText(/未找到相关资料/)).toBeVisible();
});

test("a suggested campus lookup needs a click and never approves a model read", async ({
  page,
}) => {
  const query = "校内的场馆开放安排在哪里？";
  const lookups: unknown[] = [];
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { campusAvailable: true, modelConfigured: true } }),
  );
  await page.route("**/api/requirements/propose", (r) =>
    r.fulfill({
      json: {
        goal: "开放安排",
        reply: "具体开放日期取决于场馆最新公告。",
        questions: [],
        suggestions: [],
        plan: {
          next: "campus",
          approach: "查看场馆公告",
          publicQuery: "场馆开放",
          format: "answer",
        },
      },
    }),
  );
  await page.route("**/api/campus/**", (r) => {
    lookups.push(r.request().postDataJSON());
    return r.fulfill({ json: { snapshot: "c".repeat(64), count: 1, total: 0, results: [] } });
  });
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "你的问题", exact: true });
  await box.fill(query);
  await box.press("Enter");
  const button = page.getByRole("button", { name: "查校内资料", exact: true });
  await expect(button).toBeVisible();
  expect(lookups).toEqual([]);
  await button.click();
  await expect(page.getByText(/未找到相关资料/)).toBeVisible();
  expect(lookups).toEqual([{ query }]);
});

test("students can edit a question without losing selection, reconfirm a format and stop while keeping the original", async ({
  page,
}) => {
  const snapshot = "4".repeat(64),
    documentId = "e".repeat(16);
  const url = "https://example.ustc.edu.cn/notice",
    name = "校内公告";
  const reads: unknown[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { campusAvailable: true, modelConfigured: true } }),
  );
  await page.route("**/api/campus/search", (r) =>
    r.fulfill({
      json: {
        snapshot,
        count: 1,
        total: 1,
        allowExternalModel: true,
        results: [
          { title: name, url, publishedAt: null, author: "测试", providerResultId: documentId },
        ],
      },
    }),
  );
  let release!: () => void;
  const paused = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/api/campus/read", async (r) => {
    reads.push(r.request().postDataJSON());
    await paused;
    await r.abort().catch(() => {});
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill("借用");
  await page.getByRole("button", { name: "校内资料", exact: true }).click();
  const selected = page.getByRole("checkbox", { name });
  await selected.check();
  const open = page.getByRole("button", { name: "模型分析" });
  await open.click();
  const modal = page.getByRole("dialog", { name: "分析所选资料" });
  const confirm = modal.getByRole("button", { name: "确认发送" });
  const permission = modal.getByRole("checkbox");
  await permission.check();
  await modal.getByRole("button", { name: "对照表", exact: true }).click();
  await expect(permission).not.toBeChecked();
  await permission.check();
  const goal = "对照两校区的器材借用时段";
  await modal.getByRole("textbox", { name: "问题", exact: true }).fill(goal);
  await expect(confirm).toBeDisabled();
  expect(reads).toEqual([]);
  await permission.check();
  await confirm.click();
  await expect.poll(() => reads.length).toBe(1);
  expect(reads[0]).toEqual({
    query: goal,
    snapshot,
    urls: [url],
    documentIds: [documentId],
    useModel: true,
    format: "comparison",
  });
  await page.getByRole("button", { name: "停止等待" }).click();
  release();
  await expect(selected).toBeChecked();
  await open.click();
  await expect(modal.getByRole("textbox", { name: "问题", exact: true })).toHaveValue(goal);
  await expect(confirm).toBeDisabled();
  await expect(modal.getByRole("button", { name: "对照表", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(reads).toHaveLength(1);
});
