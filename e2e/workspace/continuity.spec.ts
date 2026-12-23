import { expect, test } from "@playwright/test";

test("two independent conversations resume in place, only the opted-in background follows a project", async ({
  page,
}) => {
  const sent: string[] = [];
  await page.route("**/api/requirements/propose", (route) => {
    const text = route.request().postDataJSON().text;
    sent.push(text);
    return route.fulfill({
      json: { goal: "核对安排", reply: "请说明希望查明的时间。", suggestions: [], questions: [] },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /项目菜单/ }).click();
  await page.getByRole("menuitem", { name: "项目设置" }).click();
  await page.getByLabel("我的背景").fill("大学二年级");
  await page.getByRole("checkbox", { name: /一并发给模型/ }).check();
  await page.getByRole("button", { name: "保存" }).click();
  const box = page.getByRole("textbox", { name: "你的问题", exact: true });
  async function send(value: string) {
    await box.fill(value);
    await box.press("Enter");
    await expect(page.getByText("请说明希望查明的时间。").last()).toBeVisible();
  }
  await send("暑期研究");
  await page.getByRole("button", { name: "新建对话" }).click();
  await send("场馆借阅");
  await page.reload();
  await page.getByRole("button", { name: "继续 暑期研究", exact: true }).click();
  await expect(page.getByText("请说明希望查明的时间。")).toBeVisible();
  await send("只看七月");
  await expect.poll(() => sent.length).toBe(3);
  expect(sent[2]).toContain("大学二年级");
  expect(sent[2]).toContain("暑期研究");
  expect(sent[2]).not.toContain("场馆借阅");
  await page.getByRole("button", { name: /项目菜单/ }).click();
  await page.getByRole("menuitem", { name: "项目设置" }).click();
  await page.getByRole("button", { name: "清空背景与偏好" }).click();
  await page.getByRole("button", { name: "保存" }).click();
  await page.getByRole("button", { name: "新建对话" }).click();
  await send("研究选课");
  expect(sent[3]).not.toContain("大学二年级");
});

test("a stopped investigation retains finished work and requires confirmation before further requests", async ({
  page,
}) => {
  const q = "比较校际交流项目";
  const plan = {
    approach: "分别查询通知和费用。",
    publicQuery: "查交流",
    verifyQuery: "查费用",
    format: "digest",
  };
  const source = {
    title: "第一份公告",
    url: "https://example.org/a",
    versionId: "a".repeat(64),
    acquiredAt: "2026-12-17T00:00:00Z",
  };
  const pass = {
    query: "查交流",
    found: 1,
    pages: [source],
    focus: "查证第一份公告",
    gap: "",
    cost: 0,
    skipped: 0,
  };
  await page.route("**/api/requirements/propose", (r) =>
    r.fulfill({ json: { goal: "查学校交流", plan, questions: [], suggestions: [] } }),
  );
  const runs: unknown[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/research/run", async (r) => {
    runs.push(r.request().postDataJSON());
    if (runs.length === 1)
      return r.fulfill({
        contentType: "application/x-ndjson",
        body:
          JSON.stringify({ kind: "pass", pass }) +
          "\n" +
          JSON.stringify({ kind: "error", message: "已中断" }) +
          "\n",
      });
    await gate;
    return r.abort().catch(() => {});
  });
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "你的问题", exact: true });
  await box.fill(q);
  await box.press("Enter");
  await page.getByRole("button", { name: "深度研究", exact: true }).click();
  expect(runs.length).toBe(0);
  await page.getByRole("button", { name: "确认并开始研究" }).click();
  await expect(page.getByRole("button", { name: "第一份公告", exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "继续 " + q, exact: true }).click();
  await page.getByRole("button", { name: "调整并继续" }).click();
  await expect(page.getByRole("textbox", { name: /首轮检索/ })).toBeDisabled();
  await page.getByRole("textbox", { name: /补充要求/ }).fill("核对奖学金");
  await page.getByRole("textbox", { name: "交叉核查" }).fill("官方奖学金条件");
  expect(runs.length).toBe(1);
  await page.getByRole("button", { name: "确认并继续" }).click();
  await expect.poll(() => runs.length).toBe(2);
  expect(runs[1]).toMatchObject({
    approved: true,
    amendment: "核对奖学金",
    completed: [pass],
    plan: { queries: ["查交流", "官方奖学金条件"] },
  });
  await page.getByRole("button", { name: "暂停并补充要求" }).click();
  release();
  await expect(page.getByRole("button", { name: "调整并继续" })).toBeVisible();
  await expect(page.getByRole("button", { name: "第一份公告", exact: true })).toBeVisible();
});

test("source review is editable on a phone and dispatches only the approved scope", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const plan = {
    next: "web",
    approach: "核对材料",
    publicQuery: "第一轮检索",
    verifyQuery: "第二轮检索",
    format: "digest",
    extraQuery: "文献检索",
    literature: true,
    startUrl: "https://coai.cs.tsinghua.edu.cn/recruit",
  };
  await page.route("**/api/requirements/propose", (r) =>
    r.fulfill({ json: { goal: "核对材料", plan, questions: [], suggestions: [] } }),
  );
  const runs: unknown[] = [];
  await page.route("**/api/research/run", (r) => {
    runs.push(r.request().postDataJSON());
    return r.fulfill({ status: 503, json: { error: "offline" } });
  });
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "你的问题", exact: true });
  await box.fill("查找研究资料");
  await box.press("Enter");
  await page.getByRole("button", { name: "确认调研方案", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "确认调研方案" });
  await expect(panel.getByText(/4 个网页和 2 条题录/)).toBeVisible();
  const start = panel.getByRole("combobox", { name: /首轮优先阅读/ });
  await expect(start).toHaveValue(/清华大学/);
  await start.focus();
  await start.press("Control+a");
  await start.press("Backspace");
  await start.press("Tab");
  await expect(start).toHaveValue("");
  const options = panel.locator("summary").filter({ hasText: "研究设置" });
  await expect(panel.getByRole("combobox", { name: "检索轮次" })).toBeHidden();
  await options.focus();
  await options.press("Enter");
  await panel.getByRole("combobox", { name: "检索轮次" }).click();
  await page.getByRole("option", { name: "1 轮" }).click();
  await expect(panel.getByRole("textbox", { name: /论文检索词/ })).toHaveCount(0);
  await panel.getByRole("combobox", { name: "每轮最多读取" }).click();
  await page.getByRole("option", { name: "1 份" }).click();
  await expect(panel.getByText(/1 个网页/)).toBeVisible();
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(runs).toHaveLength(0);
  await panel.getByRole("button", { name: "确认并开始研究" }).click();
  await expect.poll(() => runs.length).toBe(1);
  expect(runs[0]).toMatchObject({
    approved: true,
    plan: { pages: 1, queries: ["第一轮检索"], literature: false },
  });
  expect(JSON.stringify(runs[0])).not.toContain("startUrl");
});

test("project picker separates switching, creation and private settings", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("button", { name: /项目菜单/ });
  const item = (name: string) => page.getByRole("menuitem", { name, exact: true });
  await picker.click();
  await expect(page.getByRole("menuitem")).toHaveText(["新建项目", "项目设置"]);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(picker).toBeFocused();
  await picker.click();
  await item("项目设置").click();
  await page.getByLabel("我的背景").fill("只属于原项目");
  await page.getByRole("checkbox", { name: /发给模型/ }).check();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await picker.click();
  await item("新建项目").click();
  await expect(page.getByLabel("我的背景")).toHaveCount(0);
  const name = "跨学科文献管理与团队协作工具的比较研究".repeat(2);
  await page.getByLabel("项目名称").fill(name);
  await page.getByRole("button", { name: "创建并使用" }).click();
  await expect(picker).toHaveText(name);
  await picker.click();
  await expect(page.getByRole("menuitem")).toHaveText(["新建项目", "切换项目", "项目设置"]);
  await item("切换项目").focus();
  await page.keyboard.press("ArrowRight");
  await expect(item(name)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("ArrowLeft");
  await item("项目设置").click();
  await expect(page.getByLabel("我的背景")).toHaveValue("");
  await expect(page.getByRole("checkbox", { name: /发给模型/ })).not.toBeChecked();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await picker.click();
  await item("切换项目").hover();
  await item("我的研究").click();
  await page.reload();
  await expect(picker).toHaveText("我的研究");
  await picker.click();
  await item("项目设置").click();
  await expect(page.getByLabel("我的背景")).toHaveValue("只属于原项目");
});

test("sidebar profile opens directly and interest previews distinguish publishers from topics", async ({
  page,
}) => {
  const requests: string[] = [];
  const rows = [
    ["乐团", "乐团 · 工作公告"],
    ["图书馆", "乐团乐谱目录"],
    ["图书馆", "乐团录像"],
    ["校团委", "校园乐团演出安排"],
  ];
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { status: "ok", campusAvailable: true } }),
  );
  await page.route("**/api/campus/search", (r) => {
    requests.push(r.request().postDataJSON().query);
    return r.fulfill({
      json: {
        snapshot: "c".repeat(64),
        count: 4,
        total: 4,
        results: rows.map(([author, title], i) => ({
          author,
          title,
          url: "https://example.ustc.edu.cn/" + i,
          publishedAt: null,
          providerResultId: String(i).repeat(16),
        })),
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "背景与偏好", exact: true }).click();
  const project = page.getByRole("dialog", { name: "项目设置" });
  await expect(project.getByLabel("我的背景")).toBeVisible();
  await project.getByLabel("关注主题").fill("乐团");
  await project.getByRole("button", { name: "保存", exact: true }).click();
  const preview = page.getByRole("region", { name: "关注主题的校内资料" });
  await expect(preview).toContainText("乐团乐谱目录");
  await expect(preview).toContainText("校园乐团演出安排");
  await expect(preview).not.toContainText("工作公告");
  await page.setViewportSize({ width: 390, height: 844 });
  await preview.getByRole("button", { name: /乐团乐谱/ }).click();
  await expect(page.getByRole("dialog", { name: "校内资料" }).getByRole("checkbox")).toHaveCount(4);
  expect(requests).toEqual(["乐团", "乐团"]);
});
