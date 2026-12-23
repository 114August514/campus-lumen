import { researchCatalog } from "../../src/search/research-catalog";
import { directPages } from "../../src/domain/channels";
import { test, expect } from "@playwright/test";

test("a user can skip a gated link or resume the same source after a personal login", async ({
  page,
}) => {
  const url = "https://www.xiaohongshu.com/explore/sample";
  const actions: boolean[] = [];
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { sourceAccess: true, personalAccess: true, linkAvailable: true } }),
  );
  await page.route("**/api/channels/public", (route) => {
    expect(route.request().postDataJSON()).toEqual({ approved: true, url });
    return route.fulfill({ status: 401, json: { error: "AUTH_REQUIRED" } });
  });
  await page.route("**/api/channels/personal", (r) => {
    const input = r.request().postDataJSON();
    expect(input.url).toBe(url);
    actions.push(input.login);
    if (actions.length === 1) return r.fulfill({ status: 502, json: { error: "NEED_LOGIN" } });
    if (input.login) return r.fulfill({ json: { opened: true } });
    return r.fulfill({
      json: {
        site: input.site,
        items: [{ title: "登录态合成示例", date: "", url, excerpt: "不进入公开资料库" }],
        checkedAt: new Date().toISOString(),
      },
    });
  });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  async function enter() {
    await click("查找来源");
    await page.getByRole("combobox", { name: "公开网址或站点名称" }).fill(url);
    await click("保存并查看原文");
  }
  await enter();
  await click("跳过此来源");
  expect(actions).toEqual([]);
  await enter();
  await click("授权本机读取");
  await click("登录并继续");
  await expect(page.getByRole("button", { name: "我已登录，继续" })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("不进入公开资料库")).toBeVisible();
  expect(actions).toEqual([false, true, false]);
  await click("关闭");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("登录态合成示例");
});

test("a manually typed research starting point appears in the approved request and can be skipped independently", async ({
  page,
}) => {
  const startUrl = "https://dept.example.org/guide",
    query = "学习指南",
    title = "另一份可读资料";
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { sourceAccess: true, linkAvailable: true } }),
  );
  await page.route("**/api/requirements/propose", (r) =>
    r.fulfill({
      json: {
        goal: "课程准备",
        questions: [],
        suggestions: [],
        plan: {
          publicQuery: query,
          verifyQuery: "第二轮",
          format: "answer",
          approach: "核实课程要求",
        },
      },
    }),
  );
  const runs: string[] = [];
  await page.route("**/api/research/run", (r) => {
    runs.push(r.request().postDataJSON().plan.startUrl);
    return r.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          kind: "pass",
          pass: {
            query,
            focus: "准备",
            gap: "",
            found: 2,
            cost: 0,
            skipped: 1,
            waiting: [startUrl],
            pages: [
              {
                title,
                url: "https://public.example.org/course",
                versionId: "a".repeat(64),
                acquiredAt: "2026-12-21T00:00:00Z",
              },
            ],
          },
        }) +
        "\n" +
        JSON.stringify({ kind: "error", message: "合成测试已暂停" }) +
        "\n",
    });
  });
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "你的问题", exact: true });
  await box.fill("如何准备课程");
  await box.press("Enter");
  await page.getByRole("button", { name: "深度研究", exact: true }).click();
  const start = page.getByRole("combobox", { name: /首轮优先阅读/ });
  await start.fill(startUrl);
  await start.press("Tab");
  await expect(start).toHaveValue(startUrl);
  expect(runs).toHaveLength(0);
  await page.getByRole("button", { name: "确认并开始研究" }).click();
  await page.getByRole("button", { name: "跳过此来源" }).click();
  await expect(page.getByRole("button", { name: title })).toBeVisible();
  await expect(page.getByText(/需要账号/)).toHaveCount(0);
  expect(runs).toEqual([startUrl]);
});

test("public picker groups the full catalog and can submit an uncatalogued HTTPS link", async ({
  page,
}) => {
  const calls: string[] = [];
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { sourceAccess: true, linkAvailable: true } }),
  );
  await page.route("**/api/channels/public", (r) => {
    calls.push(r.request().postDataJSON().url);
    return r.fulfill({ status: 502, json: { error: "BLOCKED" } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "查找来源" }).click();
  const input = page.getByRole("combobox", { name: "公开网址或站点名称" });
  await input.click();
  const list = page.getByRole("listbox");
  await expect(list.getByRole("option")).toHaveCount(researchCatalog.length);
  for (const category of new Set(researchCatalog.map((s) => s.category))) {
    await expect(list.getByText(category, { exact: true })).toHaveCount(1);
  }
  const entry = researchCatalog.find(
    (r) => r.name.includes("马普学会") && !directPages.some((d) => d.url === r.url),
  )!;
  for (const keyword of [entry.name, new URL(entry.url).hostname, entry.topics[0]!]) {
    await input.fill(keyword);
    await expect(list.getByText(entry.name, { exact: true })).toBeVisible();
  }
  await expect(list.getByRole("option").filter({ hasText: entry.name }).first()).toContainText(
    "可尝试读取",
  );
  await list.getByText(entry.name, { exact: true }).click();
  expect(calls).toHaveLength(0);
  const save = page.getByRole("button", { name: "保存并查看原文" });
  await save.click();
  await expect(page.getByText(/网页限制访问/)).toBeVisible();
  await expect(page.getByRole("link", { name: "访问原站" })).toHaveAttribute("href", entry.url);
  await input.fill("https://example.org/guide");
  await input.press("Tab");
  await save.click();
  await expect.poll(() => calls).toEqual([entry.url, "https://example.org/guide"]);
});

test("a custom site opens privately, requires a separate read and retains only the origin", async ({
  page,
}) => {
  const url = "https://campus.example.org/reading/article";
  const posts: any[] = [];
  await page.route("**/api/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === "/api/health")
      return r.fulfill({ json: { sourceAccess: true, personalAccess: true, browserAccess: true } });
    if (r.request().method() !== "POST") return r.abort();
    const body = r.request().postDataJSON();
    posts.push({ path, body });
    if (path.endsWith("/close")) return r.fulfill({ json: { closed: true } });
    if (body.action === "open") return r.fulfill({ json: { opened: true } });
    if (posts.length === 2) return r.fulfill({ status: 409, json: { error: "LOGIN_PENDING" } });
    return r.fulfill({
      json: {
        site: "local-browser",
        checkedAt: new Date().toISOString(),
        items: [
          { title: "个人页面", date: "", url, excerpt: "仅本人可见的合成资料", selected: true },
        ],
      },
    });
  });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  async function menu() {
    await click("查找来源");
    await page.getByRole("tab", { name: "个人渠道" }).click();
    await page.getByRole("combobox", { name: "平台" }).click();
  }
  await menu();
  await page.getByRole("option", { name: "添加网站" }).click();
  const field = page.getByLabel("网站网址");
  await field.fill("https://127.0.0.1/");
  await expect(page.getByRole("button", { name: "添加并打开" })).toBeDisabled();
  await field.fill(url);
  expect(posts).toHaveLength(0);
  await click("添加并打开");
  await expect(page.getByRole("button", { name: "读取此页" })).toBeVisible();
  expect(posts).toHaveLength(1);
  await click("读取此页");
  await expect(page.getByText(/请先在网站完成登录/)).toBeVisible();
  await click("读取此页");
  await expect(page.getByText("仅本人可见的合成资料")).toBeVisible();
  expect(
    posts.every(
      (p) => p.path === "/api/channels/personal/site" && p.body.approved && p.body.url === url,
    ),
  ).toBe(true);
  await click("关闭");
  await expect.poll(() => posts.at(-1).path).toBe("/api/channels/personal/close");
  const storage = await page.evaluate(() => JSON.stringify(localStorage));
  expect(storage).toContain("campus.example.org");
  expect(storage).not.toContain("reading/article");
  expect(storage).not.toContain("仅本人可见");
  await menu();
  await page.getByRole("option", { name: "campus.example.org" }).click();
  await expect(field).toHaveValue(new URL(url).origin);
  await click("从列表移除");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "campus.example.org",
  );
});
