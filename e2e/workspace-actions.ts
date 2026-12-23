import { expect, type Page } from "@playwright/test";

export async function chooseGroup(page: Page, label: string) {
  const panel = page.locator(".source-panel");
  await panel.getByRole("combobox", { name: "归类" }).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}

export async function addCondition(page: Page, value: string, group = "必要条件") {
  const panel = page.locator(".source-panel");
  await panel.getByRole("button", { name: "添加条件", exact: true }).click();
  await panel.getByRole("textbox", { name: "内容", exact: true }).fill(value);
  if (group !== "必要条件") await chooseGroup(page, group);
  await panel.getByRole("button", { name: "保存", exact: true }).click();
  await expect(panel.getByRole("button", { name: "编辑 " + value, exact: true })).toBeVisible();
}

export async function progress(page: Page, name: string) {
  await page.getByRole("button", { name: "工作区操作" }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

export async function editGoal(page: Page, goal: string) {
  await page.locator(".source-panel").getByRole("button", { name: "编辑需求" }).click();
  await page.getByRole("textbox", { name: "原始问题" }).fill(goal);
  await page.getByRole("button", { name: "生成需求建议" }).click();
}
