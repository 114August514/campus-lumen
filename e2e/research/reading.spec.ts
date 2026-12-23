import { expect, test } from "@playwright/test";

const source = {
  title: "校史馆参观指南",
  versionId: "8".repeat(64),
  acquiredAt: "2026-12-18T06:00:00Z",
  url: "https://example.org/guide",
};
const quote = "参观须提前一天预约。";
const prompt = "我应该怎么准备参观校史馆？";
const result = {
  mode: "reading",
  id: "05026915-09b0-4ad4-848d-28120d19b891",
  createdAt: source.acquiredAt,
  goal: prompt,
  requirements: [],
  note: "",
  turns: [],
  choices: [
    {
      name: source.title,
      members: [
        {
          source,
          findings: [],
          incomplete: false,
          excerpts: [{ sourceVersionId: source.versionId, start: 0, end: quote.length, quote }],
        },
      ],
    },
  ],
  reading: {
    format: "checklist",
    answer: {
      passages: [{ text: "提前一天预约参观。", references: ["1.1"] }],
      unanswered: ["周末开放吗？"],
    },
  },
};

test("a question can end in a cited, downloadable checklist without discovery or comparison", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") requests.push(new URL(req.url()).pathname);
  });
  await page.route("**/api/comparison/sources", (route) =>
    route.fulfill({ json: { sources: [source] } }),
  );
  await page.route("**/api/sources/local/" + source.versionId, (route) =>
    route.fulfill({ json: { content: quote } }),
  );
  await page.route("**/api/brief/read", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      question: prompt,
      versionIds: [source.versionId],
      format: "checklist",
    });
    return route.fulfill({ json: result });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill(prompt);
  await page.getByRole("button", { name: "问资料", exact: true }).click();
  const form = page.getByRole("dialog", { name: "问资料" });
  await form.getByRole("checkbox", { name: /校史馆参观指南/ }).check();
  await form.getByRole("button", { name: "操作清单" }).click();
  expect(requests).toEqual([]);
  await form.getByRole("button", { name: "生成清单" }).click();
  const reader = page.getByRole("dialog", { name: "操作清单" });
  await expect(reader.getByText("提前一天预约参观。")).toBeVisible();
  await expect(reader.getByText("逐项评估依据")).toHaveCount(0);
  await reader.getByRole("button", { name: "核查引文 1.1" }).click();
  const snapshot = page.getByRole("dialog", { name: "核对原文" });
  await expect(snapshot.locator("mark")).toHaveText(quote);
  await snapshot.getByRole("button", { name: "关闭", exact: true }).click();
  await reader.getByRole("checkbox", { name: "完成步骤 1" }).check();
  await reader.getByRole("textbox", { name: "我的笔记" }).fill("与同学约时间");
  await reader.getByRole("button", { name: "保存成果" }).click();
  await expect(reader.getByText("已存本机")).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    reader.getByRole("button", { name: "下载成果" }).click(),
  ]);
  expect(file.suggestedFilename()).toContain("操作清单");
  await page.reload();
  await page.getByRole("button", { name: "已保存", exact: true }).click();
  await page.locator(".source-panel").getByRole("button", { name: prompt, exact: true }).click();
  await expect(reader.getByRole("checkbox", { name: "完成步骤 1" })).toBeChecked();
  await expect(reader.getByRole("textbox", { name: "我的笔记" })).toHaveValue("与同学约时间");
  await reader.getByRole("button", { name: "继续查找", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "确认发送检索请求" });
  await expect(confirm.getByText("周末开放吗？", { exact: true })).toBeVisible();
  await expect(confirm.getByText(/与同学约时间/)).toHaveCount(0);
  expect(requests).toEqual(["/api/brief/read"]);
});

test("a phone preserves the question on cancellation and refuses a mismatched result", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [source] } }));
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let count = 0;
  await page.route("**/api/brief/read", async (route) => {
    const current = ++count;
    if (current === 1) await gate;
    await route
      .fulfill({ json: current === 1 ? result : { ...result, goal: "别的任务" } })
      .catch(() => {});
  });
  await page.goto("/");
  await page.getByRole("button", { name: "问资料", exact: true }).click();
  const form = page.getByRole("dialog", { name: "问资料" });
  await form.getByRole("textbox", { name: "问题", exact: true }).fill(prompt);
  await form.getByRole("checkbox", { name: /校史馆参观指南/ }).check();
  await form.getByRole("button", { name: "操作清单" }).click();
  await form.getByRole("button", { name: "生成清单" }).click();
  await expect.poll(() => count).toBe(1);
  await form.getByRole("button", { name: "取消研读" }).click();
  release();
  await expect(form.getByRole("textbox", { name: "问题", exact: true })).toHaveValue(prompt);
  await form.getByRole("button", { name: "生成清单" }).click();
  await expect(form.getByText(/与本次选择不符/)).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  expect(await form.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("reviewing the proposed search never sends a raw profile, a local note or inferred constraints", async ({
  page,
}) => {
  const question = "我想了解图书馆开放时间，自己的行程不公开";
  const plan = {
    approach: "先查官方开放公告，区分工作日和周末。",
    format: "answer",
    publicQuery: "图书馆 官方开放时间",
  };
  await page.route("**/api/requirements/propose", (r) =>
    r.fulfill({ json: { goal: "开放时间", plan, questions: [], suggestions: [] } }),
  );
  let searches = 0;
  await page.route("**/api/search/discover", (route) => {
    searches++;
    return route.abort();
  });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "你的问题", exact: true });
  await input.fill(question);
  await input.press("Enter");
  await expect(page.getByText(plan.approach)).toBeVisible();
  await page.getByRole("button", { name: "核对检索词", exact: true }).click();
  const consent = page.getByRole("dialog", { name: "确认发送检索请求" });
  await expect(consent.getByText(plan.publicQuery)).toBeVisible();
  await expect(consent.getByText(/自己的行程/)).toHaveCount(0);
  await consent.getByRole("button", { name: "返回编辑" }).click();
  expect(searches).toBe(0);
});

test("home controls fit narrow screens and do not submit during text composition", async ({
  page,
}) => {
  const outbound: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") outbound.push(r.url());
  });
  await page.goto("/");
  const field = page.getByRole("textbox", { name: "你的问题", exact: true });
  await expect(page.locator("#research-disclosure")).toBeHidden();
  await field.focus();
  await expect(page.locator("#research-disclosure")).toContainText("发给模型");
  await expect(page.locator("#research-disclosure")).toBeVisible();
  for (const width of [1440, 1015, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const controls = page.getByRole("form", { name: "提问" });
    await expect(controls).toBeInViewport();
    for (const name of ["问资料", "搜索网页", "帮我明确需求", "开始研究"]) {
      const b = controls.getByRole("button", { name });
      await expect(b).toBeInViewport();
      expect(await b.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await field.fill("我想了解图书馆");
  await field.dispatchEvent("keydown", { key: "Enter", isComposing: true, bubbles: true });
  await field.press("Shift+Enter");
  await expect(field).toHaveValue("我想了解图书馆\n");
  expect(outbound).toEqual([]);
});

test("saving a method from a brief submits only its reviewed example and leaves the original intact", async ({
  page,
}) => {
  await page.addInitScript(
    (b) => localStorage.setItem("campus-lumen.saved-briefs.v1", JSON.stringify([b])),
    { ...result, note: "私有笔记" },
  );
  const requests: unknown[] = [];
  await page.route("**/api/guide", (r) => {
    requests.push(r.request().postDataJSON());
    return r.fulfill({
      json: {
        summary: "示例",
        facts: [],
        questions: [],
        unknowns: [],
        method: { name: "核实场馆", steps: "检查开放时间", sources: "官网" },
      },
    });
  });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("已保存").click();
  await page.locator(".source-panel").getByRole("button", { name: prompt, exact: true }).click();
  await btn("保存为工作流").click();
  expect(requests).toHaveLength(0);
  await page.getByLabel(/用于提炼的示例/).fill("核实预约方式");
  await btn("用模型提炼示例").click();
  await expect(page.getByLabel("工作流名称")).toHaveValue("核实场馆");
  expect(requests).toEqual([{ mode: "extract", text: "核实预约方式", turns: [] }]);
  await btn("保存工作流").click();
  await btn("关闭").click();
  await expect(page.getByLabel("我的笔记")).toHaveValue("私有笔记");
  const saved = await page.evaluate(() => localStorage.getItem("campus-lumen.workflows.v1"));
  expect(saved).toContain("核实场馆");
  expect(saved).not.toContain("私有笔记");
  expect(saved).not.toContain(prompt);
});

test("reopening a six-source brief lets the student narrow the batch without losing the original", async ({
  page,
}) => {
  const sources = Array.from({ length: 6 }, (_, i) => ({
    ...source,
    title: "参观说明 " + (i + 1),
    versionId: String(i + 1).repeat(64),
    url: source.url + i,
  }));
  const choices = sources.map((s) => ({
    name: s.title,
    members: [
      {
        source: s,
        findings: [],
        incomplete: false,
        excerpts: [{ sourceVersionId: s.versionId, start: 0, end: quote.length, quote }],
      },
    ],
  }));
  const original = { ...result, investigation: { queries: ["校史馆预约"], gaps: [] }, choices };
  const submitted: string[][] = [];
  await page.route("**/api/comparison/sources", (r) =>
    r.fulfill({ json: { sources: [source, ...sources] } }),
  );
  await page.route("**/api/brief/read", (r) => {
    submitted.push(r.request().postDataJSON().versionIds);
    return r.fulfill({
      json: { ...result, id: "f5026915-09b0-4ad4-848d-28120d19b891", choices: choices.slice(0, 4) },
    });
  });
  await page.goto("/");
  await page.evaluate(
    (b) => localStorage.setItem("campus-lumen.saved-briefs.v1", JSON.stringify([b])),
    original,
  );
  await page.reload();
  await page.getByRole("button", { name: "已保存", exact: true }).click();
  await page.locator(".source-panel").getByRole("button", { name: prompt, exact: true }).click();
  await page.getByRole("button", { name: "修改问题和来源" }).click();
  const form = page.getByRole("dialog", { name: "问资料" });
  const submit = form.getByRole("button", { name: "生成清单" });
  await expect(form.getByText(/取消勾选至少 2 份/)).toBeVisible();
  await expect(form.getByRole("checkbox", { checked: true })).toHaveCount(6);
  await expect(submit).toBeDisabled();
  await form.getByRole("checkbox", { name: /参观说明 6/ }).uncheck();
  await expect(form.getByText(/取消勾选至少 1 份/)).toBeVisible();
  await expect(submit).toBeDisabled();
  await form.getByRole("checkbox", { name: /参观说明 5/ }).uncheck();
  await expect(form.getByRole("checkbox", { name: /校史馆参观指南/ })).toBeDisabled();
  expect(submitted).toHaveLength(0);
  await submit.click();
  await expect(page.getByRole("dialog", { name: "操作清单" })).toBeVisible();
  expect(submitted).toEqual([sources.slice(0, 4).map((s) => s.versionId)]);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("campus-lumen.saved-briefs.v1")!)[0].choices.length,
    ),
  ).toBe(6);
});

test("a fifth import stays available without replacing any selected project file", async ({
  page,
}) => {
  await page.route("**/api/health", (r) => r.fulfill({ json: { status: "ok", fileImport: true } }));
  let parsed = 0;
  await page.route("**/api/files/parse", (r) => {
    parsed++;
    return r.fulfill({
      json: {
        title: "文件" + parsed + ".txt",
        versionId: String(parsed).repeat(64),
        text: "测试内容" + parsed,
        format: "txt",
        status: "complete",
        acquiredAt: source.acquiredAt,
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "项目文件", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "项目文件" });
  const check = (n: number) =>
    dialog.getByRole("checkbox", { name: new RegExp("文件" + n + ".txt") });
  for (let n = 1; n <= 5; n++) {
    await dialog.locator("input[type=file]").setInputFiles({
      name: "文件" + n + ".txt",
      mimeType: "text/plain",
      buffer: Buffer.from("测试内容" + n),
    });
    await expect(check(n)).toBeVisible();
    if (n === 1) {
      await check(n).uncheck();
      await check(n).check();
    }
  }
  for (let n = 1; n <= 4; n++) await expect(check(n)).toBeChecked();
  await expect(check(5)).not.toBeChecked();
  await expect(check(5)).toBeDisabled();
  await check(2).uncheck();
  await check(5).check();
  await expect(check(5)).toBeChecked();
});

test("a question can compare subjects in one document and reopen the cited table on a phone", async ({
  page,
}) => {
  const goal = "对照两种参观方式";
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [source] } }));
  await page.route("**/api/sources/local/" + source.versionId, (r) =>
    r.fulfill({ json: { content: quote } }),
  );
  await page.route("**/api/brief/read", (r) => {
    expect(r.request().postDataJSON()).toEqual({
      question: goal,
      versionIds: [source.versionId],
      format: "comparison",
    });
    return r.fulfill({
      json: {
        ...result,
        goal,
        reading: {
          ...result.reading,
          format: "comparison",
          comparison: {
            columns: [
              { name: "到馆", sources: [1] },
              { name: "线上", sources: [] },
            ],
            table: [{ label: "预约", cells: [{ text: "提前一天", refs: ["E1.1"] }, null] }],
          },
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill(goal);
  await page.getByRole("button", { name: "问资料", exact: true }).click();
  const form = page.getByRole("dialog", { name: "问资料" });
  await form.getByRole("button", { name: "对照表", exact: true }).click();
  await form.getByRole("checkbox", { name: /校史馆参观指南/ }).check();
  await form.getByRole("button", { name: "生成对照表" }).click();
  const reader = page.getByRole("dialog", { name: "对照表" });
  const table = reader.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveText(["比较维度", "到馆", "线上"]);
  await expect(table.getByText("待核验")).toBeVisible();
  await reader.getByRole("button", { name: "展开表格" }).click();
  await table.getByRole("button", { name: "核查引文 1.1" }).click();
  const modal = page.getByRole("dialog", { name: "核对原文" });
  await expect(modal.locator("mark")).toHaveText(quote);
  await modal.getByRole("button", { name: "关闭", exact: true }).click();
  await reader.getByRole("button", { name: "收起表格" }).click();
  await reader.getByRole("button", { name: "保存成果" }).click();
  await expect(reader.getByText("已存本机")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "已保存", exact: true }).click();
  await page.locator(".source-panel").getByRole("button", { name: goal, exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(table.getByRole("columnheader")).toHaveText(["到馆", "线上"]);
  await expect(table.getByRole("rowheader", { name: "预约" })).toBeVisible();
  await table.getByRole("button", { name: "核查引文 1.1" }).click();
  await expect(modal.locator("mark")).toHaveText(quote);
  await modal.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(table.getByText("提前一天")).toBeVisible();
  await expect(table.getByText("待核验")).toBeVisible();
  const region = reader.getByRole("region", { name: "横向比较内容" });
  expect(await region.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  expect(await reader.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  await reader.getByRole("button", { name: "展开表格" }).click();
  await expect(table.getByRole("columnheader")).toHaveText(["到馆", "线上"]);
  expect(await region.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1200, height: 850 });
  await expect(table.getByRole("columnheader")).toHaveText(["比较维度", "到馆", "线上"]);
});

test("a narrow comparison pane stacks all subjects by dimension without losing long text", async ({
  page,
}) => {
  const goal = "比较四种参观方式";
  const names = ["现场导览", "线上展览", "个人参观", "无障碍讲解与线上同步字幕服务"];
  const detail = "这是合成的长文本。".repeat(12) + "LongUnbrokenReferenceNameForMobileLayout";
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [source] } }));
  await page.route("**/api/brief/read", (r) =>
    r.fulfill({
      json: {
        ...result,
        goal,
        reading: {
          ...result.reading,
          format: "comparison",
          comparison: {
            columns: names.map((name) => ({ name, sources: [1] })),
            table: [
              { label: "开放范围", cells: names.map(() => ({ text: detail, refs: ["E1.1"] })) },
              { label: "时间", cells: [null, null, null, { text: "周三", refs: ["E1.1"] }] },
            ],
          },
        },
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill(goal);
  await page.getByRole("button", { name: "问资料", exact: true }).click();
  const form = page.getByRole("dialog", { name: "问资料" });
  await form.getByRole("button", { name: "对照表", exact: true }).click();
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "生成对照表" }).click();
  const reader = page.getByRole("dialog", { name: "对照表" });
  const grid = reader.getByRole("region", { name: "横向比较内容" });
  await expect(grid.getByRole("columnheader")).toHaveText(["比较维度", ...names]);
  // Resize only the article, leaving a desktop viewport unchanged.
  await reader.locator(".reader-article").evaluate((el) => {
    el.style.maxWidth = "350px";
  });
  await expect(grid.locator("dl").first().locator("dt")).toHaveText(names);
  await expect(grid.getByText(detail, { exact: true })).toHaveCount(4);
  await expect(grid.getByText("待核验")).toHaveCount(3);
  await expect(grid.getByRole("button", { name: "核查引文 1.1" })).toHaveCount(5);
  expect(await grid.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await reader.getByRole("button", { name: "展开表格" }).click();
  await expect(reader.getByRole("button", { name: "收起表格" })).toBeInViewport();
  await expect(grid.locator("dl").first().locator("dt")).toHaveText(names);
  expect(await grid.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
});

test("an institution's step remains a cited note in a student checklist", async ({ page }) => {
  const goal = "参观者需要做什么？";
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [source] } }));
  await page.route("**/api/brief/read", (r) =>
    r.fulfill({
      json: {
        ...result,
        goal,
        reading: {
          format: "checklist",
          answer: {
            passages: [
              { kind: "action", text: "提前一天预约。", references: ["1.1"] },
              { kind: "context", text: "工作人员负责审核预约。", references: ["1.1"] },
            ],
            unanswered: [],
          },
        },
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill(goal);
  await page.getByRole("button", { name: "问资料", exact: true }).click();
  const form = page.getByRole("dialog", { name: "问资料" });
  await form.getByRole("button", { name: "操作清单", exact: true }).click();
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "生成清单" }).click();
  const reader = page.getByRole("dialog", { name: "操作清单" });
  await expect(reader.getByRole("checkbox", { name: /完成步骤/ })).toHaveCount(1);
  await expect(reader.getByText("工作人员负责审核预约。")).toBeVisible();
  await expect(reader.getByRole("button", { name: "核查引文 1.1" })).toHaveCount(2);
});

test("a saved report leads with its latest cited answer and offers a reviewable research method", async ({
  page,
}) => {
  const title = "校史馆参观与预约安排";
  const original = "先了解校史馆\n核对预约时间与人数\n个人背景：隐私资料";
  const follow = "临时改成周末可以吗？";
  const brief = {
    ...result,
    goal: original,
    note: "私人备注",
    investigation: { queries: ["参观办法", "团体预约"], gaps: [] },
    reading: {
      format: "digest",
      title,
      answer: {
        unanswered: [],
        passages: [
          { kind: "recommendation", text: "安排好参观日期。", references: ["1.1"] },
          { kind: "recommendation", text: "提前预约。", references: ["1.1"] },
        ],
      },
    },
    turns: [
      {
        question: follow,
        answer: {
          passages: [{ text: "仍须提前一天。", references: ["1.1"] }],
          unanswered: ["周末是否另有要求？"],
        },
      },
    ],
  };
  await page.addInitScript(
    (b) => localStorage.setItem("campus-lumen.saved-briefs.v1", JSON.stringify([b])),
    brief,
  );
  const posts: unknown[] = [];
  await page.route("**/api/guide", (r) => {
    posts.push(r.request().postDataJSON());
    return r.fulfill({
      json: {
        summary: "核实规则",
        facts: [],
        questions: [],
        unknowns: [],
        method: { name: "核查预约", steps: "对照时间和资格要求", sources: "主管部门" },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: title, exact: true }).click();
  const main = page.getByRole("region", { name: "正文", exact: true });
  await expect(main.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await expect(main.getByText("下一步", { exact: true })).toHaveCount(1);
  const latest = main.getByRole("region", { name: "最新追问" });
  await expect(latest).toContainText("仍须提前一天");
  await expect(latest.getByRole("button", { name: "核查引文 1.1" })).toBeVisible();
  await latest.getByText("查看完整答复").click();
  await expect(latest.getByText(/周末是否另有要求/)).toBeVisible();
  await main.getByText("查看完整问题与背景").click();
  await expect(main).toContainText("个人背景：隐私资料");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(latest).toBeVisible();
  await main.getByRole("button", { name: "保存为工作流" }).click();
  const sample = page.getByLabel(/用于提炼的示例/);
  await expect(sample).toHaveValue(/第 2 轮检索：团体预约/);
  expect(await sample.inputValue()).not.toContain(follow);
  await page.getByRole("button", { name: "加入最近追问" }).click();
  const reviewed = await sample.inputValue();
  expect(reviewed).toContain(follow);
  for (const raw of ["隐私资料", "私人备注", quote]) expect(reviewed).not.toContain(raw);
  expect(posts).toHaveLength(0);
  await page.getByRole("button", { name: "用模型提炼示例" }).click();
  await expect(page.getByLabel("工作流名称")).toHaveValue("核查预约");
  expect(posts).toEqual([{ text: reviewed, turns: [], mode: "extract" }]);
});

test("original task context is visible, opt-in, one-shot and cannot follow a narrower source scope", async ({
  page,
}) => {
  const goal = "两人共同准备一次校园参观";
  const other = {
    ...source,
    versionId: "2".repeat(64),
    title: "校园地图",
    url: "https://example.org/map",
  };
  const brief = {
    ...result,
    goal,
    note: "我的私人笔记",
    investigation: { queries: ["参观预约"], gaps: [] },
    choices: [
      ...result.choices,
      {
        name: other.title,
        members: [
          {
            source: other,
            findings: [],
            incomplete: false,
            excerpts: [{ sourceVersionId: other.versionId, start: 0, end: 3, quote: "南门见" }],
          },
        ],
      },
    ],
    reading: { ...result.reading, processing: "model-assisted", format: "answer" },
  };
  await page.addInitScript(
    (b) => localStorage.setItem("campus-lumen.saved-briefs.v1", JSON.stringify([b])),
    brief,
  );
  const sent: { history?: { question: string; answer: string }[] }[] = [];
  await page.route("**/api/brief/ask", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({
      json: { passages: [{ text: "先预约。", references: ["1.1"] }], unanswered: [] },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: goal, exact: true }).click();
  const attach = page.getByRole("checkbox", { name: /本次附上原问题/ });
  await expect(attach).not.toBeChecked();
  const ask = async (q: string) => {
    await page.getByRole("textbox", { name: "向所选资料提问" }).fill(q);
    await page.getByRole("button", { name: "发送追问" }).click();
    await expect(page.getByRole("region", { name: "最新追问" })).toContainText(q);
  };
  await ask("平时可以参观吗？");
  expect(sent[0]?.history).toBeUndefined();
  await attach.check();
  await page.getByText("查看将附上的内容").click();
  await expect(page.getByRole("region", { name: "追问", exact: true })).toContainText(goal);
  await ask("按原先的条件，要提前几天？");
  expect(sent[1]?.history?.[0]).toEqual({ question: goal, answer: "提前一天预约参观。" });
  expect(JSON.stringify(sent)).not.toContain("我的私人笔记");
  await expect(attach).not.toBeChecked();
  await attach.check();
  const second = page.getByRole("checkbox", { name: "追问包含来源 2" });
  await second.uncheck();
  await expect(attach).toHaveCount(0);
  await ask("只查第一份资料。");
  expect(sent[2]?.history).toBeUndefined();
  await second.check();
  await expect(attach).not.toBeChecked();
});
