import { addCondition, progress } from "./workspace-actions";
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

test("source context remains reachable at intermediate widths", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  await expect(page.getByRole("button", { name: "刷新资料库" })).toBeVisible();
});
