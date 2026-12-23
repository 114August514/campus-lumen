import { addCondition, progress } from "../workspace/workspace-actions";
import { expect, test, type Page } from "@playwright/test";
import { versions } from "../../experiments/opportunity-workflow/versions";

// Deliberately opt in. These cases use the local public stores and real model.
// No routes are mocked. Check the pinned versions before clicking a model action.
async function begin(page: Page, conditions: string[], selected: { name: RegExp; id: string }[]) {
  const loaded = await page.request.get("/api/comparison/sources");
  expect(loaded.ok()).toBe(true);
  const { sources } = (await loaded.json()) as { sources: { title: string; versionId: string }[] };
  for (const item of selected) {
    expect(sources.filter((s) => item.name.test(s.title)).map((s) => s.versionId)).toEqual([
      item.id,
    ]);
  }
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  for (const condition of conditions) {
    await addCondition(page, condition);
  }
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  for (const item of selected) await panel.getByRole("checkbox", { name: item.name }).check();
  await panel.getByRole("button", { name: "识别实际机会" }).click();
  const dialog = page.getByRole("dialog", { name: "识别实际机会" });
  await expect(dialog.getByText(/个候选/)).toBeVisible({ timeout: 45_000 });
  return { panel, dialog };
}

if (process.env.CAMPUS_LUMEN_LIVE_OPPORTUNITIES === "1") {
  test.describe("public opportunity acceptance", () => {
    test.describe.configure({ timeout: 120_000, retries: 0 });
    test("full PDF table, live condition checks, exact reader and restore", async ({ page }) => {
      const response = await page.request.get("/api/sources/local/" + versions.complete);
      expect(response.ok()).toBe(true);
      const { versionId, content } = (await response.json()) as {
        versionId: string;
        content: string;
      };
      expect(versionId).toBe(versions.complete);
      const cells = content.trimEnd().split("\n").at(-1)!.split("|");
      expect(cells[1]?.trim()).toBe("55");
      const supervisor = cells[3]!.trim();
      expect(supervisor.length).toBeGreaterThan(0);
      let assessments = 0;
      page.on("request", (req) => {
        if (req.url().endsWith("/api/opportunities/assess")) assessments++;
      });
      const { dialog, panel } = await begin(
        page,
        ["明确列出导师姓名", "申请条件中明确写明计算机背景优先", "参加2027年暑期研究"],
        [{ name: /Westlake.*完整岗位表/u, id: versions.complete }],
      );
      for (const seen of [12, 24, 36, 48]) {
        await expect(dialog.getByText(new RegExp(seen + " / 55 行"))).toBeVisible();
        await dialog.getByRole("button", { name: "继续提取" }).click();
      }
      await expect(dialog.getByText(/55 个候选/)).toBeVisible();
      await expect(dialog.getByRole("button", { name: "继续提取" })).toHaveCount(0);
      const choices = dialog.getByRole("checkbox", { name: "选择此机会" });
      await expect(choices).toHaveCount(55);
      for (const i of [0, 2, 54]) await choices.nth(i).check();
      await dialog.getByRole("button", { name: "评估所选机会" }).click();
      const answers = dialog.locator('[aria-label="机会级评估"]');
      await expect(answers.getByText(/明确列出导师姓名 · 硬性条件 · 可能符合/)).toHaveCount(3, {
        timeout: 75_000,
      });
      await expect(answers.getByText(/计算机背景优先 · 硬性条件 · 可能符合/)).toHaveCount(1);
      await expect(answers.getByText(/计算机背景优先 · 硬性条件 · 待核验/)).toHaveCount(2);
      await expect(answers.getByText(/参加2027年暑期研究 · 硬性条件 · 待核验/)).toHaveCount(3);
      await page.screenshot({
        animations: "disabled",
        path: "data/captures/ui-screenshots/live-table-desktop.png",
      });
      const last = answers.getByText(supervisor, { exact: true });
      await last.locator("..").getByRole("button", { name: "定位原文" }).click();
      const reader = page.getByRole("dialog").last();
      await expect(reader.locator("mark")).toHaveText(supervisor);
      await expect(reader.locator("mark")).toBeInViewport();
      await reader.getByRole("button", { name: "关闭", exact: true }).click();
      await dialog.getByRole("button", { name: "关闭", exact: true }).click();
      await progress(page, "保存工作区");
      await expect(page.getByText(/已保存此工作区/)).toBeVisible();
      await page.reload();
      await page.getByRole("button", { name: "打开工作区" }).click();
      await progress(page, "恢复工作区");
      await panel.getByRole("button", { name: "查看机会识别结果" }).click();
      await expect(last).toBeVisible();
      expect(assessments).toBe(3);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(answers.getByText(/机会评估 · 已选 3/)).toBeInViewport();
      await expect(dialog.getByRole("button", { name: "关闭", exact: true })).toBeInViewport();
      await page.screenshot({
        animations: "disabled",
        path: "data/captures/ui-screenshots/live-table-mobile.png",
      });
    });

    test("reviewed aliases of the same competition preserve both real sources", async ({
      page,
    }) => {
      const notices = [
        { name: /USTC 3D printing competition/u, id: versions.competition },
        { name: /3D 打印创新设计大赛校级公告/u, id: versions.announcement },
      ];
      const { dialog } = await begin(page, ["允许个人报名"], notices);
      await expect(dialog.getByText(/2 个候选/)).toBeVisible();
      await expect(dialog.getByRole("checkbox", { name: "选择此机会" })).toHaveCount(0);
      const expand = dialog.getByRole("button", { name: "查看岗位证据" });
      await expect(expand).toHaveCount(2);
      await expand.first().click();
      await expand.first().click();
      const review = dialog.getByRole("checkbox", { name: /我已核对名称/ });
      await expect(dialog.getByText(/申请条件：.*个人报名/u)).toHaveCount(2);
      for (const i of [0, 1]) await review.nth(i).check();
      for (const i of [0, 1])
        await dialog.getByRole("checkbox", { name: "选中合并" }).nth(i).check();
      await dialog.getByRole("button", { name: /确认合并/ }).click();
      await expect(dialog.getByText(/1 个候选/)).toBeVisible();
      await dialog.getByRole("checkbox", { name: "选择已归组机会" }).first().check();
      await dialog.getByRole("button", { name: "评估所选机会" }).click();
      const answers = dialog.locator('[aria-label="机会级评估"]');
      await expect(answers.getByText(/允许个人报名 · 硬性条件 · 可能符合/)).toBeVisible({
        timeout: 45_000,
      });
      await expect(answers.getByRole("link")).toHaveCount(2);
      // Each notice may cite multiple applicable clauses. Open every citation
      // and match its displayed range against the correct immutable version.
      for (const notice of notices) {
        const block = answers.getByRole("link", { name: notice.name }).locator("..");
        const buttons = block.getByRole("button", { name: "定位原文" });
        await expect(buttons.first()).toBeVisible();
        const quotes: string[] = [];
        for (const button of await buttons.all()) {
          const box = button.locator("..");
          const quote = await box.locator("blockquote").textContent();
          const [response] = await Promise.all([
            page.waitForResponse((r) => r.url().endsWith("/api/sources/local/" + notice.id)),
            button.click(),
          ]);
          expect(response.ok()).toBe(true);
          const data = (await response.json()) as { versionId: string; content: string };
          expect(data.versionId).toBe(notice.id);
          const reader = page.getByRole("dialog", { name: "核对原文" });
          await reader.getByText("快照版本", { exact: true }).click();
          const range = await reader.getByText(/^原文位置 \d+–\d+$/u).textContent();
          const [start, end] = range!.match(/\d+/gu)!.map(Number);
          expect(quote).toBe(data.content.slice(start, end));
          quotes.push(quote!);
          await reader.getByText("快照版本", { exact: true }).click();
          await expect(reader.locator("mark")).toHaveText(quote!);
          await expect(reader.locator("mark")).toBeInViewport();
          await reader.getByRole("button", { name: "关闭", exact: true }).click();
          await expect(reader).toBeHidden();
        }
        expect(quotes.some((q) => q.includes("个人报名"))).toBe(true);
      }
      await page.screenshot({
        animations: "disabled",
        path: "data/captures/ui-screenshots/live-alias.png",
      });
    });
  });
}
