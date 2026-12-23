import { addCondition, progress } from "../workspace/workspace-actions";
import { entails, denial } from "../../tests/domain/semantic-fixture";
import { expect, test, type Page } from "@playwright/test";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import { candidateSource } from "../../src/server/services/comparison";
import { assessOpportunity } from "../../src/server/services/opportunity-assessment";
import { OpportunityAssessmentRequest } from "../../src/domain/opportunity-assessment";
import { createApp } from "../../src/server/app";
import { resolveOpportunities } from "../../src/server/services/opportunities";

const makeTable = (name: string, count: number) =>
  createSourceVersionFromText(
    { url: "https://example.org/" + name, title: name, kind: "notice" },
    [
      "| 岗位 | 导师 | 申请条件 |",
      "| --- | --- | --- |",
      ...Array.from(
        { length: count },
        (_, i) =>
          "| " +
          name +
          "-" +
          (i + 1) +
          " | Mentor " +
          (i + 1) +
          " | " +
          (i === 1 ? "" : name === "Beta" ? "No physics" : "Physics") +
          " |",
      ),
    ].join("\n"),
  );
const tables = [makeTable("Alpha", 13), makeTable("Beta", 1)];

async function openTables(page: Page, withConditions = false, extraPreference = false) {
  const calls: number[] = [];
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({ json: { sources: tables.map(candidateSource) } }),
  );
  await page.route("**/api/opportunities/resolve", async (route) => {
    const { versionIds, cursor } = route.request().postDataJSON();
    calls.push(cursor ?? 0);
    const chosen = tables.filter((c) => versionIds.includes(c.version.id));
    await route.fulfill({ json: await resolveOpportunities(chosen, undefined, undefined, cursor) });
  });
  await page.route("**/api/sources/local/*", (route) => {
    const c = tables.find((t) => route.request().url().endsWith(t.version.id))!;
    return route.fulfill({ json: { versionId: c.version.id, content: c.version.content } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  if (withConditions) {
    await panel.getByRole("tab", { name: "需求" }).click();
    await addCondition(page, "物理背景");
    await addCondition(page, "尚未确定的问题", "待核实");
    if (extraPreference) {
      await addCondition(page, "希望有导师", "个人偏好");
    }
  }
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  for (const name of ["Alpha", "Beta"])
    await panel.getByRole("checkbox", { name: new RegExp(name) }).check();
  await panel.getByRole("button", { name: "识别实际机会" }).click();
  const dialog = page.getByRole("dialog", { name: "识别实际机会" });
  await expect(dialog.getByText(/12 \/ 13 行/)).toBeVisible();
  const card = (name: string) =>
    dialog.getByRole("article").filter({ hasText: new RegExp("^" + name + " ·") });
  return { dialog, panel, calls, card };
}

test("table evidence, manual aliases and continuation survive checkpoint restore", async ({
  page,
}) => {
  const { dialog, panel, calls, card } = await openTables(page);
  await card("Alpha-2").getByRole("button", { name: "查看岗位证据" }).click();
  await expect(card("Alpha-2").getByText("申请条件：未知")).toBeVisible();
  await card("Alpha-2")
    .getByText("导师：Mentor 2", { exact: true })
    .locator("..")
    .getByRole("button")
    .click();
  const reader = page.getByRole("dialog").last();
  await expect(reader.locator("mark")).toHaveText("Mentor 2");
  await reader.getByRole("button", { name: "关闭", exact: true }).click();
  await card("Alpha-1").getByRole("checkbox", { name: "选中合并" }).check();
  await card("Beta-1").getByRole("checkbox", { name: "选中合并" }).check();
  await dialog.getByRole("button", { name: /确认合并/ }).click();
  await expect(dialog.getByText(/12 个候选/)).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "保存工作区");
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await panel.getByRole("button", { name: "查看机会识别结果" }).click();
  await dialog.getByRole("button", { name: "继续提取" }).click();
  await expect(card("Alpha-13")).toBeVisible();
  await expect(dialog.getByText(/13 个候选/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "继续提取" })).toHaveCount(0);
  await card("Beta-1").getByRole("button", { name: "取消合并" }).click();
  await expect(dialog.getByText(/14 个候选/)).toBeVisible();
  expect(calls).toEqual([0, 12]);
});

test("opportunity assessment keeps partial work across cancellation, restore, conflict and changed requirements", async ({
  page,
}) => {
  const counts = [0, 0];
  let release!: () => void;
  const pause = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/opportunities/assess", async (route) => {
    const request = OpportunityAssessmentRequest.parse(route.request().postDataJSON());
    expect(request.requirements.map((r) => r.description)).toEqual(["物理背景"]);
    const i = tables.findIndex((c) => c.version.id === request.target.title.sourceVersionId);
    counts[i] = counts[i]! + 1;
    const answer = await assessOpportunity(tables[i]!, request, async ({ requirements }) => ({
      assessments: [
        {
          requirementId: requirements[0]!.id,
          status: i === 0 ? "met" : "violated",
          interpretation: i === 0 ? entails : denial("物理背景", "No physics"),
          reason: i === 0 ? "要求物理" : "另一版本相反",
          citations: ["eligibility"],
        },
      ],
    }));
    if (i === 1 && counts[i] === 1) await pause;
    await route.fulfill({ json: answer }).catch(() => {});
  });
  const { dialog, panel, card } = await openTables(page, true);
  for (const name of ["Alpha-1", "Beta-1"])
    await card(name).getByRole("checkbox", { name: "选中合并" }).check();
  await dialog.getByRole("button", { name: /确认合并/ }).click();
  await card("Alpha-1").getByRole("checkbox", { name: "选择已归组机会" }).check();
  await dialog.getByRole("button", { name: "评估所选机会" }).click();
  await expect(dialog.getByText("要求物理")).toBeVisible();
  await dialog.getByRole("button", { name: "取消机会评估" }).click();
  release();
  await expect(dialog.getByText("已中断，待继续")).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "保存工作区");
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await panel.getByRole("button", { name: "查看机会识别结果" }).click();
  await dialog.getByRole("button", { name: "继续未完成的机会评估" }).click();
  await expect(dialog.getByText(/物理背景 · 硬性条件 · 存在冲突/)).toBeVisible();
  expect(counts).toEqual([1, 2]);
  await dialog
    .getByText("No physics", { exact: true })
    .locator("..")
    .getByRole("button", { name: "定位原文" })
    .click();
  const reader = page.getByRole("dialog").last();
  await expect(reader.locator("mark")).toHaveText("No physics");
  await reader.getByRole("button", { name: "关闭", exact: true }).click();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await panel.getByRole("tab", { name: "需求" }).click();
  await addCondition(page, "希望有导师", "个人偏好");
  await panel.getByRole("tab", { name: "比较" }).click();
  await panel.getByRole("button", { name: "查看机会识别结果" }).click();
  await expect(dialog.getByText(/条件或所选机会已变化/)).toBeVisible();
  await card("Alpha-1").getByRole("button", { name: "取消合并" }).click();
  await expect(dialog.getByText(/请重新选择并评估/)).toBeVisible();
  await expect(dialog.getByText(/物理背景 · 硬性条件 · 存在冲突/)).toHaveCount(0);
});

test("incomplete model output can be retried by condition without discarding a supported answer", async ({
  page,
}) => {
  const sent: string[][] = [];
  await page.route("**/api/opportunities/assess", async (route) => {
    const request = OpportunityAssessmentRequest.parse(route.request().postDataJSON());
    sent.push(request.requirements.map((r) => r.description));
    const key = sent.length === 1 ? "eligibility" : "supervisor";
    const answer = await assessOpportunity(tables[0]!, request, async ({ requirements }) => ({
      assessments: [
        {
          requirementId: requirements[0]!.id,
          status: "met",
          interpretation: entails,
          reason: key === "eligibility" ? "明确要求物理" : "导师已列出",
          citations: [key],
        },
      ],
    }));
    await route.fulfill({ json: answer });
  });
  const { dialog, card } = await openTables(page, true, true);
  const first = card("Alpha-1");
  await first.getByRole("checkbox", { name: "选择此机会" }).check();
  await dialog.getByRole("button", { name: "评估所选机会" }).click();
  await expect(dialog.getByText(/部分回答缺失/)).toBeVisible();
  await expect(dialog.getByText("明确要求物理")).toBeVisible();
  await dialog.getByRole("button", { name: "继续未完成的机会评估" }).click();
  await expect(dialog.getByText("导师已列出")).toBeVisible();
  await expect(dialog.getByText("明确要求物理")).toBeVisible();
  expect(sent).toEqual([["物理背景", "希望有导师"], ["希望有导师"]]);
  await page.screenshot({ path: "data/captures/ui-screenshots/assessment-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog.getByRole("button", { name: "评估所选机会" })).toBeInViewport();
  await page.screenshot({ path: "data/captures/ui-screenshots/assessment-mobile.png" });
});

test("a missing version and unresolved prefix survive restore, then a later position can be extracted", async ({
  page,
}) => {
  const listing = createSourceVersionFromText(
    { url: "https://example.org/listing", title: "Gamma", kind: "notice" },
    [...Array.from({ length: 12 }, (_, i) => "实验室" + i + " 实习助理"), "专职研究员"].join("\n"),
  );
  const available = [listing, tables[1]!];
  const missing = tables[0]!;
  const title = (titleQuote: string) => ({
    kind: "position",
    titleQuote,
    periodQuote: null,
    organizerQuote: null,
  });
  let calls = 0;
  const app = createApp({
    comparisonSources: {
      list: async () => available,
      get: async (id) => available.find((c) => c.version.id === id) ?? null,
    },
    opportunityAnalyzer: async (v) => {
      calls++;
      return {
        opportunities:
          v.content === listing.version.content
            ? Array.from({ length: 12 }, () => title("实习助理"))
            : [title("专职研究员")],
      };
    },
  });
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({ json: { sources: [...available, missing].map(candidateSource) } }),
  );
  await page.route("**/api/opportunities/resolve", async (route) => {
    const response = await app.request("/api/opportunities/resolve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: route.request().postData()!,
    });
    await route.fulfill({ status: response.status, json: await response.json() });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "比较" }).click();
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  for (const name of ["Alpha", "Beta", "Gamma"])
    await panel.getByRole("checkbox", { name: new RegExp(name) }).check();
  await panel.getByRole("button", { name: "识别实际机会" }).click();
  const dialog = page.getByRole("dialog", { name: "识别实际机会" });
  const unavailable = dialog.getByText(
    new RegExp("Alpha.*" + missing.version.id.slice(0, 12) + ".*暂不可用"),
  );
  await expect(unavailable).toBeVisible();
  await expect(dialog.getByText(/Beta-1 · 岗位/)).toBeVisible();
  await expect(dialog.getByText(/字符因提取达到上限未能定位/)).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "保存工作区");
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await panel.getByRole("button", { name: "查看机会识别结果" }).click();
  await expect(unavailable).toBeVisible();
  expect(calls).toBe(1);
  await dialog.getByRole("button", { name: "继续提取" }).click();
  await expect(dialog.getByText(/专职研究员 · 岗位/)).toBeVisible();
  await expect(dialog.getByText(/Beta-1 · 岗位/)).toBeVisible();
  await expect(dialog.getByText(/仍需核对/)).toBeVisible();
  await expect(unavailable).toBeVisible();
  expect(calls).toBe(2);
  await page.screenshot({
    animations: "disabled",
    path: "data/captures/ui-screenshots/reliability-desktop.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog.getByRole("button", { name: "关闭", exact: true })).toBeInViewport();
  await page.screenshot({
    animations: "disabled",
    path: "data/captures/ui-screenshots/reliability-mobile.png",
  });
});

test("updating a comparison during an outage keeps the old warning and allows retry", async ({
  page,
}) => {
  const source = candidateSource(tables[0]!);
  let calls = 0;
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [source] } }));
  await page.route("**/api/comparison/assess", (r) => {
    const { requirements } = r.request().postDataJSON();
    if (++calls === 2) return r.fulfill({ status: 502, json: { error: "offline" } });
    const start = tables[0]!.version.content.indexOf("Alpha-1");
    const evidence = [
      { sourceVersionId: source.versionId, quote: "Alpha-1", start, end: start + 7 },
    ];
    return r.fulfill({
      json: {
        source,
        textCoverage: "partial",
        assessments: requirements.map((requirement: { id: string }, i: number) => ({
          requirement,
          status: i ? "unknown" : "violated",
          reason: i ? "需另行确认" : "已核对往期",
          evidence,
        })),
        warnings: [
          {
            code: "historical-period",
            message: "原先的期次提示",
            requirementId: requirements[0].id,
            evidence,
          },
        ],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开工作区" }).click();
  const panel = page.locator(".source-panel");
  const add = async (text: string) => {
    await panel.getByRole("tab", { name: "需求" }).click();
    await addCondition(page, text);
    await panel.getByRole("tab", { name: "比较" }).click();
  };
  await add("暑期项目");
  await expect(panel.getByRole("checkbox").first()).toBeVisible();
  await panel.getByRole("checkbox", { name: /Alpha/ }).check();
  const dialog = page.getByRole("dialog", { name: "候选资料对比" });
  for (const n of [1, 2]) {
    if (n === 2) await add("有补助");
    await panel.getByRole("button", { name: "开始候选比较" }).click();
    await dialog.getByRole("button", { name: /查看 .* 项风险提示/ }).click();
    await expect(dialog.getByText("原先的期次提示")).toBeVisible();
    if (n === 2) await expect(dialog.getByText(/本次评估未完成/)).toBeVisible();
    await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  }
  await panel.getByRole("button", { name: "继续未完成评估" }).click();
  await expect(dialog.getByText("需另行确认")).toBeVisible();
  expect(calls).toBe(3);
});

test("a student can check, question, save, download and reopen a scoped brief", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let asks = 0;
  await page.route("**/api/opportunities/assess", async (route) => {
    const request = OpportunityAssessmentRequest.parse(route.request().postDataJSON());
    const i = tables.findIndex((t) => t.version.id === request.target.title.sourceVersionId);
    const result = await assessOpportunity(tables[i]!, request, async () => ({
      assessments: [
        {
          requirementId: request.requirements[0]!.id,
          status: i === 0 ? "met" : "violated",
          interpretation: i === 0 ? entails : denial("物理背景", "No physics"),
          reason: i === 0 ? "原文要求物理背景。" : "这项明确排除物理背景。",
          citations: ["eligibility"],
        },
      ],
    }));
    await route.fulfill({ json: result });
  });
  await page.route("**/api/brief/ask", (route) => {
    asks++;
    const body = route.request().postDataJSON();
    expect(body.contexts).toHaveLength(1);
    expect(JSON.stringify(body)).not.toContain("只保存在浏览器");
    return route.fulfill({
      json: {
        passages: [
          { text: "这份材料列出了物理方向。", references: [body.contexts[0].number + ".3"] },
        ],
        unanswered: ["需要哪几门课程？"],
      },
    });
  });
  const { dialog, card } = await openTables(page, true);
  for (const name of ["Alpha-1", "Beta-1"])
    await card(name).getByRole("checkbox", { name: "选择此机会" }).check();
  await dialog.getByRole("button", { name: "评估所选机会" }).click();
  await dialog.getByRole("button", { name: "生成研究简报" }).click();
  const reader = page.getByRole("dialog", { name: "研究简报" });
  await expect(reader.getByText(/物理背景.*匹配结果不同/)).toBeVisible();
  expect(asks).toBe(0);
  const sourceOne = reader.getByRole("button", { name: "原文 1.3", exact: true }).first();
  await sourceOne.click();
  const snapshot = page.getByRole("dialog", { name: "核对原文" });
  await expect(snapshot.locator("mark")).toHaveCount(1);
  await snapshot.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(snapshot).toBeHidden();
  await reader.getByRole("textbox", { name: "我的决定与下一步" }).fill("只保存在浏览器");
  await reader.getByRole("checkbox", { name: /追问包含来源 2/ }).uncheck();
  await reader.getByRole("textbox", { name: "向所选资料提问" }).fill("是否有明确的专业要求？");
  await reader.getByRole("button", { name: "发送追问" }).click();
  await expect(
    reader.getByRole("region", { name: "追问", exact: true }).getByText("这份材料列出了物理方向。"),
  ).toBeVisible();
  await reader.getByRole("button", { name: "保存简报", exact: true }).click();
  await expect(reader.getByText("已存本机")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    reader.getByRole("button", { name: "下载简报" }).click(),
  ]);
  expect(download.suggestedFilename()).toContain("研究简报");
  await page.reload();
  await page.getByText("已保存", { exact: true }).first().click();
  await page
    .locator(".source-panel")
    .getByRole("button", { name: /Alpha-1|Beta-1/ })
    .first()
    .click();
  await expect(reader.getByRole("textbox", { name: "我的决定与下一步" })).toHaveValue(
    "只保存在浏览器",
  );
  await expect(
    reader.getByRole("region", { name: "最新追问" }).getByText("这份材料列出了物理方向。"),
  ).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: "data/captures/ui-screenshots/brief-desktop.png",
  });
  for (const width of [1015, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["来源", "追问", "简报"]) {
      await reader.getByRole("tab", { name, exact: true }).click();
      await expect(reader.getByRole("button", { name: "返回任务" })).toBeInViewport();
      expect(await reader.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await page.screenshot({
      animations: "disabled",
      path: "data/captures/ui-screenshots/brief-" + width + ".png",
    });
  }
  await reader.getByRole("button", { name: "展开表格" }).click();
  const grid = reader.getByRole("region", { name: "横向比较内容" });
  await expect(grid).toBeFocused();
  await expect(grid).toBeInViewport();
  await expect(grid.getByRole("columnheader")).toHaveText(["Alpha-1", "Beta-1"]);
  await expect.poll(() => grid.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect(grid.getByText("可能符合")).toBeInViewport();
  await expect(grid.getByText("可能不符合")).toBeInViewport();
  const cite = grid.getByRole("button", { name: /核查引文/ }).first();
  await cite.click();
  await expect(snapshot.locator("mark")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(snapshot).toBeHidden();
  await expect(cite).toBeFocused();
  await reader.getByRole("button", { name: "收起表格" }).click();
  expect(asks).toBe(1);
  await reader.getByRole("button", { name: "调整需求" }).click();
  await page
    .locator(".source-panel")
    .getByRole("button", { name: /编辑需求|查看与编辑/ })
    .click();
  await expect(page.getByRole("textbox", { name: "原始问题" })).toBeVisible();
});
