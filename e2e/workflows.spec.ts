import { expect, test } from "@playwright/test";

test("workflow reuse starts a separate task without copying a previous question or background", async ({
  page,
}) => {
  const sent: string[] = [];
  await page.route("**/api/requirements/propose", (route) => {
    sent.push(route.request().postDataJSON().text);
    return route.fulfill({
      json: {
        goal: "核实资料",
        questions: [],
        suggestions: [],
        plan: {
          approach: "查一手来源",
          publicQuery: "本轮资料",
          verifyQuery: "查证",
          format: "answer",
        },
      },
    });
  });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const box = page.getByRole("textbox", { name: "你的问题", exact: true });
  await page.getByRole("button", { name: /项目菜单/ }).click();
  await page.getByRole("menuitem", { name: "项目设置" }).click();
  await page.getByLabel("我的背景").fill("旧背景");
  await page.getByRole("checkbox", { name: /一并发给模型/ }).check();
  await btn("保存").click();
  await box.fill("旧对话");
  await box.press("Enter");
  await btn("深度研究").waitFor();
  await btn("研究工作流").click();
  await btn("新建工作流").click();
  await page.getByLabel("工作流名称").fill("核查步骤");
  await page.getByLabel("研究方法").fill("保留原始公告与例外");
  await btn("保存工作流").click();
  await page.reload();
  await btn("研究工作流").click();
  await btn("用于新对话").click();
  await expect(box).toHaveValue("");
  expect(sent.length).toBe(1);
  await box.fill("核实博物馆参观政策");
  await box.press("Enter");
  await btn("深度研究").click();
  expect(sent[1]).toContain("保留原始公告与例外");
  expect(sent[1]).not.toContain("旧背景");
  expect(sent[1]).not.toContain("旧对话");
  await expect(page.getByLabel(/研究目标与背景/)).toHaveValue(/核实博物馆/);
  await btn("返回").click();
  await btn("研究工作流").click();
  await page.getByRole("dialog").getByRole("button", { name: "编辑", exact: true }).click();
  await page.getByLabel("工作流名称").fill("方法二");
  await btn("保存工作流").click();
  await expect(page.getByText("方法二", { exact: true })).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("dialog").getByRole("button", { name: "编辑", exact: true }).click();
  await btn("删除").click();
  await expect(btn("用于新对话")).toHaveCount(0);
});

test("a skipped suggestion is not an answer and a reviewed draft never triggers a search", async ({
  page,
}) => {
  const calls: string[] = [];
  await page.route("**/api/**", (route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.fulfill({ json: { status: "ok" } });
    calls.push(new URL(req.url()).pathname);
    const { turns } = req.postDataJSON();
    if (turns.length) expect(turns[0].answer).toBe("");
    return route.fulfill({
      json: {
        summary: "查找公开课程",
        facts: ["开放时间"],
        unknowns: ["时长"],
        method: { name: "查课程", steps: "先核对公告", sources: "学校" },
        questions: turns.length ? [] : [{ text: "想上多长时间？", hint: "试试两周" }],
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const box = page.getByRole("textbox", { name: "你的问题", exact: true });
  await box.fill("找公开课程");
  await btn("帮我明确需求").click();
  await btn("引导追问").click();
  await btn("开始追问").click();
  await btn("跳过本轮").click();
  await expect(page.getByText("待查事实")).toBeVisible();
  await page.getByLabel("本次需求（可修改）").fill("只查公开课程");
  await btn("填入对话框").click();
  await expect(box).toHaveValue("只查公开课程");
  expect(calls).toEqual(["/api/guide", "/api/guide"]);
});

test("guided choices follow earlier answers, clear requests do not require an interview", async ({
  page,
}) => {
  const method = { name: "核对信息", steps: "按来源核对限制", sources: "原始材料" };
  const calls: string[] = [];
  await page.route("**/api/**", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { status: "ok" } });
    const { text, turns } = route.request().postDataJSON();
    calls.push(text);
    const questions =
      turns.length === 0 && text === "安排暑假"
        ? [{ text: "想体验什么？", hint: "可试试社会实践" }]
        : turns[0]?.answer === "公益"
          ? [{ text: "能投入多久？", hint: "时间影响项目选择" }]
          : text === "找数据"
            ? [{ text: "想研究什么主题？", hint: "决定检索范围" }]
            : [];
    return route.fulfill({ json: { summary: text, facts: [], unknowns: [], questions, method } });
  });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const start = async (q: string) => {
    await page.getByRole("textbox", { name: "你的问题", exact: true }).fill(q);
    await btn("帮我明确需求").click();
    await btn("引导追问").click();
    await btn("开始追问").click();
  };
  await start("安排暑假");
  await page.getByLabel("想体验什么？").fill("公益");
  await btn("继续追问").click();
  await expect(page.getByLabel("能投入多久？")).toBeVisible();
  await btn("结束追问").click();
  await btn("预览可复用的方法").click();
  await expect(page.getByLabel("工作流名称")).toHaveValue("核对信息");
  await btn("保存工作流").click();
  await btn("关闭").click();
  await btn("取消").click();
  await start("找数据");
  await expect(page.getByLabel("想研究什么主题？")).toBeVisible();
  await btn("取消").click();
  await start("列出具体的三个步骤");
  await expect(btn("填入对话框")).toBeVisible();
  expect(calls).toHaveLength(4);
});

test("ordinary chat clarifies only when needed, skips for this task and asks anew on the next", async ({
  page,
}) => {
  const calls: { text: string; direct?: boolean }[] = [];
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(new URL(r.url()).pathname);
  });
  await page.route("**/api/requirements/propose", (r) => {
    const body = r.request().postDataJSON();
    calls.push(body);
    const clear = body.text === "解释什么是文献综述";
    return r.fulfill({
      json: {
        goal: "文献综述",
        suggestions: [],
        reply: clear
          ? "文献综述梳理已有研究。"
          : body.direct
            ? "可先按主题整理观点。"
            : "先确定范围。",
        questions: clear ? [] : ["关注什么领域？", "需要多少篇？"],
      },
    });
  });
  const input = page.getByRole("textbox", { name: "你的问题", exact: true });
  const send = async (q: string) => {
    await input.fill(q);
    await input.press("Enter");
  };
  const direct = page.getByRole("button", { name: "直接回答", exact: true });
  await page.goto("/");
  await send("解释什么是文献综述");
  await expect(page.getByText("文献综述梳理已有研究。")).toBeVisible();
  await expect(direct).toHaveCount(0);
  await page.getByRole("button", { name: "新建对话" }).click();
  await send("帮我读论文");
  await expect(page.getByText("关注什么领域？", { exact: true })).toBeVisible();
  await expect(page.getByText("需要多少篇？")).toHaveCount(0);
  await direct.click();
  await expect(page.getByText("可先按主题整理观点。")).toBeVisible();
  await expect(direct).toHaveCount(0);
  expect(calls[2]?.direct).toBe(true);
  await send("请再详细一点");
  await expect.poll(() => calls.length).toBe(4);
  expect(calls[3]?.direct).toBe(true);
  await page.getByRole("button", { name: "新建对话" }).click();
  await send("选个课题");
  await expect(direct).toBeVisible();
  expect(calls[4]?.direct).toBeUndefined();
  expect(posts).toEqual(Array(5).fill("/api/requirements/propose"));
});
