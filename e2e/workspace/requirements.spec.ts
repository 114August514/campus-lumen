import { addCondition, editGoal } from "./workspace-actions";
import { expect, test } from "@playwright/test";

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
