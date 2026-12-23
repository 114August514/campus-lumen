import { progress } from "./workspace-actions";
import { expect, test } from "@playwright/test";

test("information task prepares requirements and sources concurrently, restores checkpoint, retries only incomplete candidates", async ({
  page,
}) => {
  const sources = [
    {
      versionId: "a".repeat(64),
      title: "活动 A",
      url: "https://example.org/a",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
    {
      versionId: "b".repeat(64),
      title: "活动 B",
      url: "https://example.org/b",
      acquiredAt: "2026-12-17T00:00:00Z",
    },
  ];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const calls: string[] = [];
  await page.route("**/api/requirements/propose", async (r) => {
    await gate;
    return r.fulfill({
      json: {
        goal: "比较活动",
        suggestions: [
          {
            requirement: {
              id: "s",
              description: "允许个人参加",
              origin: "inferred",
              importance: "unresolved",
            },
            suggestedImportance: "hard",
            userQuote: "必须个人参加",
          },
        ],
        questions: [],
      },
    });
  });
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources } }));
  await page.route("**/api/comparison/assess", (r) => {
    const body = r.request().postDataJSON();
    const source = sources.find((s) => s.versionId === body.versionId)!;
    calls.push(source.versionId);
    if (source === sources[1] && calls.filter((id) => id === source.versionId).length === 1)
      return r.fulfill({ status: 502, json: { error: "temporary failure" } });
    return r.fulfill({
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
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("我想找活动，必须个人参加");
  await page.getByRole("button", { name: "开始研究" }).click();
  await expect(page.getByText(/公开资料：2 份/)).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "整理需求" })).toBeVisible();
  await page.getByRole("button", { name: "确认需求" }).click();
  release();
  const panel = page.locator(".source-panel");
  await panel.getByRole("button", { name: "允许个人参加", exact: true }).click();
  await panel.getByRole("button", { name: "确认", exact: true }).click();
  await panel.getByRole("tab", { name: "比较" }).click();
  await panel.getByRole("checkbox", { name: /活动 A/ }).check();
  await panel.getByRole("checkbox", { name: /活动 B/ }).check();
  await panel.getByRole("button", { name: "开始候选比较" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("评估失败 · 可重试")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "导出对比 JSON" })).toBeEnabled();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "保存工作区");
  await expect(page.getByText(/已保存此工作区/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await expect(panel.getByRole("button", { name: "继续未完成评估" })).toBeEnabled();
  await panel.getByRole("button", { name: "继续未完成评估" }).click();
  await expect(dialog.getByText("评估失败 · 可重试")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "导出对比 JSON" })).toBeEnabled();
  expect(calls.filter((id) => id === sources[0]!.versionId)).toHaveLength(1);
  expect(calls.filter((id) => id === sources[1]!.versionId)).toHaveLength(2);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await progress(page, "删除保存副本");
  await page.getByRole("button", { name: "确认删除" }).click();
  await page.reload();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await expect(page.getByText("没有已保存的工作区。")).toBeVisible();
});

test("restoring a saved checkpoint from Task A clears DeepResearch and brief state via both entries without overwriting Task A", async ({
  page,
}) => {
  let externalCalls = 0;
  const sourceA = {
    versionId: "a".repeat(64),
    title: "任务甲公开资料",
    url: "https://example.org/task-a",
    acquiredAt: "2026-12-19T00:00:00Z",
  };
  await page.route("**/api/comparison/sources", (r) => r.fulfill({ json: { sources: [sourceA] } }));
  await page.route("**/api/requirements/propose", (r) => {
    externalCalls++;
    const body = r.request().postDataJSON() as { text: string };
    const isTaskA = body.text.includes("任务甲");
    return r.fulfill({
      json: {
        goal: isTaskA ? "任务甲目标" : "任务乙目标",
        suggestions: [],
        questions: [],
        plan: {
          publicQuery: isTaskA ? "任务甲首轮检索" : "任务乙首轮检索",
          verifyQuery: isTaskA ? "任务甲补查检索" : "任务乙补查检索",
          format: "answer",
          approach: isTaskA ? "任务甲研究路径" : "任务乙研究路径",
        },
      },
    });
  });
  await page.route("**/api/brief/read", (r) => {
    externalCalls++;
    const body = r.request().postDataJSON() as { question: string };
    return r.fulfill({
      json: {
        id: "11111111-1111-4111-8111-111111111111",
        createdAt: "2026-12-19T00:00:00Z",
        mode: "reading",
        goal: body.question,
        reading: {
          format: "answer",
          processing: "model-assisted",
          answer: { passages: [{ text: "任务甲资料答复。", references: ["1.1"] }], unanswered: [] },
        },
        requirements: [],
        choices: [
          {
            name: sourceA.title,
            members: [
              {
                source: sourceA,
                excerpts: [
                  { sourceVersionId: sourceA.versionId, start: 0, end: 6, quote: "任务甲引文句" },
                ],
                findings: [],
                incomplete: false,
              },
            ],
          },
        ],
        openQuestions: [],
        completed: [],
        note: "",
        turns: [],
      },
    });
  });
  await page.route("**/api/research/run", (r) => {
    externalCalls++;
    const line = JSON.stringify({
      kind: "pass",
      pass: {
        query: "任务甲首轮检索",
        focus: "任务甲首轮检索",
        gap: "",
        found: 1,
        pages: [sourceA],
        cost: null,
        skipped: 0,
      },
    });
    return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: line + "\n" });
  });

  await page.goto("/");
  // 1. Create and save Task B as the workspace checkpoint.
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("任务乙：对比交换项目费用与时长");
  await page.getByRole("button", { name: "开始研究" }).click();
  await expect(page.getByRole("heading", { name: "任务乙目标" })).toBeVisible();
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "保存工作区");
  await expect(page.getByText(/已保存此工作区/)).toBeVisible();

  // 2. Start Task A with its own DeepResearch state and brief artifact.
  await page.getByRole("button", { name: "新建对话" }).click();
  await page
    .getByRole("textbox", { name: "你的问题", exact: true })
    .fill("任务甲：评估实验室暑研资格");
  await page.getByRole("button", { name: "开始研究" }).click();
  await expect(page.getByRole("heading", { name: "任务甲目标" })).toBeVisible();
  await page.getByRole("button", { name: "深度研究" }).click();
  await page
    .getByRole("dialog", { name: "确认调研方案" })
    .getByRole("button", { name: "确认并开始研究" })
    .click();
  await expect(page.getByText("任务甲首轮检索")).toBeVisible();
  await page.getByRole("button", { name: /^公开资料：/ }).click();
  const studyDialog = page.getByRole("dialog", { name: "问资料" });
  await studyDialog.getByRole("checkbox", { name: /任务甲公开资料/ }).check();
  await studyDialog.getByRole("button", { name: "生成答复" }).click();
  await expect(page.getByRole("dialog", { name: "问题答复" })).toBeVisible();
  await page.getByRole("button", { name: "返回任务" }).click();
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toBeVisible();

  // Record external calls before restore (restore must trigger 0 external calls).
  const callsBeforeRestore = externalCalls;

  // 3. Restore Task B via Entry 1: WorkspaceControls -> 恢复工作区.
  await page.getByRole("button", { name: "打开工作区" }).click();
  await progress(page, "恢复工作区");
  await page.getByRole("button", { name: "确认恢复" }).click();
  await expect(page.getByRole("heading", { name: "任务乙目标" })).toBeVisible();
  await expect(page.getByText("任务甲首轮检索")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toHaveCount(0);
  expect(externalCalls).toBe(callsBeforeRestore);

  // 4. Verify Task A's independent saved history was NOT overwritten and can be reopened cleanly.
  await page.getByRole("button", { name: "最近对话" }).click();
  const recentDialog = page.getByRole("dialog");
  await expect(recentDialog.getByText(/任务甲：评估实验室暑研资格/)).toBeVisible();
  const savedTask = recentDialog.getByRole("button", { name: "继续 任务甲：评估实验室暑研资格" });
  await savedTask.click();
  await expect(page.getByRole("heading", { name: "任务甲目标" })).toBeVisible();
  await expect(page.getByText("任务甲首轮检索")).toBeVisible();
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toBeVisible();

  // 5. Restore Task B via Entry 2: 最近对话 -> 继续上次保存的任务.
  await page.getByRole("button", { name: "最近对话" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "继续上次保存的任务" }).click();
  await expect(page.getByRole("heading", { name: "任务乙目标" })).toBeVisible();
  await expect(page.getByText("任务甲首轮检索")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /打开问题答复并追问/ })).toHaveCount(0);
  expect(externalCalls).toBe(callsBeforeRestore);
});

test("brief follow-up isolates history when source selection shrinks and allows toggling source by clicking its title", async ({
  page,
}) => {
  const sourceA = {
    versionId: "1".repeat(64),
    title: "来源甲公告",
    url: "https://example.org/a",
    acquiredAt: "2026-12-19T00:00:00Z",
  };
  const sourceB = {
    versionId: "2".repeat(64),
    title: "来源乙公告",
    url: "https://example.org/b",
    acquiredAt: "2026-12-19T00:00:00Z",
  };
  const askPayloads: Array<{
    question: string;
    history?: Array<{ question: string; answer: string }>;
  }> = [];

  await page.route("**/api/comparison/sources", (r) =>
    r.fulfill({ json: { sources: [sourceA, sourceB] } }),
  );
  await page.route("**/api/brief/read", (r) => {
    const body = r.request().postDataJSON() as { question: string };
    return r.fulfill({
      json: {
        id: "22222222-2222-4222-8222-222222222222",
        createdAt: "2026-12-19T00:00:00Z",
        mode: "reading",
        goal: body.question,
        reading: {
          format: "answer",
          processing: "model-assisted",
          answer: {
            passages: [{ text: "甲免学费，乙提供宿舍。", references: ["1.1", "2.1"] }],
            unanswered: [],
          },
        },
        requirements: [],
        choices: [
          {
            name: sourceA.title,
            members: [
              {
                source: sourceA,
                excerpts: [
                  { sourceVersionId: sourceA.versionId, start: 0, end: 4, quote: "甲免学费" },
                ],
                findings: [],
                incomplete: false,
              },
            ],
          },
          {
            name: sourceB.title,
            members: [
              {
                source: sourceB,
                excerpts: [
                  { sourceVersionId: sourceB.versionId, start: 0, end: 4, quote: "乙有宿舍" },
                ],
                findings: [],
                incomplete: false,
              },
            ],
          },
        ],
        openQuestions: [],
        completed: [],
        note: "",
        turns: [],
      },
    });
  });
  await page.route("**/api/brief/ask", (r) => {
    const body = r.request().postDataJSON() as {
      question: string;
      history?: Array<{ question: string; answer: string }>;
    };
    askPayloads.push(body);
    if (askPayloads.length === 1) {
      return r.fulfill({ json: { passages: [], unanswered: ["来源乙未说明具体津贴金额"] } });
    }
    return r.fulfill({
      json: { passages: [{ text: "来源甲明确免学费。", references: ["1.1"] }], unanswered: [] },
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "资料库" }).click();
  const studyDialog = page.getByRole("dialog", { name: "问资料" });
  await studyDialog.getByRole("textbox", { name: "问题" }).fill("比较甲乙条件");
  await studyDialog.getByRole("checkbox", { name: /来源甲公告/ }).check();
  await studyDialog.getByRole("checkbox", { name: /来源乙公告/ }).check();
  await studyDialog.getByRole("button", { name: "生成答复" }).click();
  const reader = page.getByRole("dialog", { name: "问题答复" });
  await expect(reader).toBeVisible();

  // Turn 1 with [A, B]: unanswered turn mentioning Source B.
  const input = reader.getByRole("textbox", { name: "向所选资料提问" });
  await input.fill("来源乙给多少津贴？");
  await reader.getByRole("button", { name: "发送追问" }).click();
  const thread = reader.getByRole("region", { name: "追问", exact: true });
  const latest = reader.getByRole("region", { name: "最新追问", exact: true });
  await expect(thread.getByText(/来源乙未说明具体津贴金额/)).toBeVisible();
  await expect(latest.getByText(/来源乙未说明具体津贴金额/)).toBeVisible();

  // Uncheck Source B by clicking its title row text directly!
  await reader.getByText("2. 来源乙公告").click();
  await expect(reader.getByRole("checkbox", { name: "追问包含来源 2" })).not.toBeChecked();

  // Turn 2 with only [A]: must NOT send Turn 1's [A, B] history!
  await input.fill("来源甲免学费吗？");
  await reader.getByRole("button", { name: "发送追问" }).click();
  await expect(thread.getByText("来源甲明确免学费。")).toBeVisible();
  await expect(latest.getByText("来源甲明确免学费。")).toBeVisible();
  await expect(latest).not.toContainText("来源乙未说明");
  expect(askPayloads[1]?.history).toBeUndefined();

  await reader.getByRole("button", { name: "保存成果" }).click();
  const reopen = async () => {
    await page.reload();
    await page.getByRole("button", { name: "已保存", exact: true }).click();
    await page
      .locator(".source-panel")
      .getByRole("button", { name: "比较甲乙条件", exact: true })
      .click();
    await expect(reader.getByRole("checkbox", { name: "追问包含来源 2" })).not.toBeChecked();
  };
  await reopen();
  await expect(reader.getByRole("checkbox", { name: "追问包含来源 1" })).toBeChecked();
  expect(askPayloads).toHaveLength(2);

  // Turn 3 with same [A] scope: MUST preserve Turn 2 as normal multi-turn follow-up!
  await input.fill("还有其他费用吗？");
  await reader.getByRole("button", { name: "发送追问" }).click();
  await expect(thread.getByText("还有其他费用吗？")).toBeVisible();
  expect(askPayloads[2]?.history).toHaveLength(1);
  expect(askPayloads[2]?.history?.[0]?.question).toBe("来源甲免学费吗？");
  await reader.getByRole("button", { name: "保存成果" }).click();
  await reader.getByRole("checkbox", { name: "追问包含来源 1" }).uncheck();
  await reopen();
  await expect(reader.getByRole("checkbox", { name: "追问包含来源 1" })).not.toBeChecked();
  await expect(reader.getByRole("button", { name: "发送追问" })).toBeDisabled();
  expect(askPayloads).toHaveLength(3);
});
