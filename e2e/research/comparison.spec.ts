import { addCondition, progress } from "../workspace/workspace-actions";
import { expect, test } from "@playwright/test";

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
