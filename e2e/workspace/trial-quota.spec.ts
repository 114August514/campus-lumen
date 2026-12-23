import { expect, test } from "@playwright/test";

test("unlimited trial omits charge labels but keeps the transfer notice", async ({ page }) => {
  await page.route("**/api/health", (route) =>
    route.fulfill({ json: { remaining: null, modelConfigured: true } }),
  );
  await page.route("**/", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      '<html lang="zh-CN">',
      '<html lang="zh-CN" data-shelf="trial-fixture" data-unlimited="yes">',
    );
    return route.fulfill({ response, body });
  });
  await page.goto("/");
  const user = page.getByRole("button", { name: "试用账号，不限次数" });
  await user.click();
  await expect(page.getByText("此账号不设每日和累计次数上限。")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "联网问答", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("仅发送框内文字给 Exa");
  await expect(dialog).not.toContainText("扣 1 次额度");
});
