import { expect, test } from "@playwright/test";

test("browse, load more and read only the selected row, clearing the search on close", async ({
  page,
}) => {
  const posts: any[] = [];
  const checkedAt = "2026-12-21T00:00:00Z";
  const items = Array.from({ length: 5 }, (_, i) => ({
    title: "第" + (i + 1) + "条" + (i === 4 ? "标题".repeat(120) : ""),
    date: "",
    url: "https://www.bilibili.com/video/fixture" + i,
    itemId: crypto.randomUUID(),
  }));
  await page.route("**/api/**", (route) => {
    const r = route.request();
    if (r.url().endsWith("/api/health"))
      return route.fulfill({ json: { status: "ok", sourceAccess: true, personalAccess: true } });
    if (r.method() !== "POST") return route.abort();
    const body = r.postDataJSON();
    posts.push(body);
    if (r.url().endsWith("/close")) return route.fulfill({ json: { closed: true } });
    const result =
      body.action === "read"
        ? [{ ...items[4], excerpt: "开头" + "合成简介".repeat(900) + "末尾" }]
        : body.action === "more"
          ? items.slice(4)
          : items.slice(0, 4);
    return route.fulfill({
      json: { site: "bilibili", checkedAt, items: result, more: body.action ? "end" : "page" },
    });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill("不应带入的个人背景");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("查找来源").click();
  const dialog = page.getByRole("dialog", { name: "查找来源" });
  await dialog.getByRole("tab", { name: "个人渠道" }).click();
  const query = dialog.getByRole("textbox", { name: "站内检索词" });
  await expect(query).toHaveValue("");
  await dialog.getByRole("combobox", { name: "平台" }).click();
  await page.getByRole("option", { name: "B 站" }).click();
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await query.fill("合成查询");
  expect(posts).toHaveLength(0);
  await button("授权本次查询").click();
  await expect(button("读取视频简介")).toHaveCount(4);
  expect(posts).toEqual([
    { approved: true, site: "bilibili", session: expect.any(String), query: "合成查询" },
  ]);
  await button("加载更多").click();
  await expect(button("读取视频简介")).toHaveCount(5);
  await expect(dialog.getByText(items[4]!.title, { exact: true })).toBeVisible();
  expect(posts).toHaveLength(2);
  await button("读取视频简介").nth(4).click();
  await button("展开全部").click();
  await expect(dialog.getByText(/合成简介.*末尾/)).toBeVisible();
  expect(posts[2]).toEqual({
    site: "bilibili",
    session: posts[0].session,
    approved: true,
    action: "read",
    itemId: items[4]!.itemId,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await button("关闭").click();
  await expect.poll(() => posts.length).toBe(4);
  expect(posts[3]).toEqual({ site: "bilibili", session: posts[0].session });
  await button("打开导航").click();
  await button("查找来源").click();
  await dialog.getByRole("tab", { name: "个人渠道" }).click();
  await expect(query).toHaveValue("");
  await expect(dialog.getByText(/合成简介/)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("合成");
});

test("personal analysis shows omitted text and sends only an explicitly reviewed range", async ({
  page,
}) => {
  const excerpt = "讲座在周一举行。",
    original = "前".repeat(16000) + excerpt + "结束。";
  const itemId = crypto.randomUUID(),
    reviewId = crypto.randomUUID();
  const sent: unknown[] = [];
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { sourceAccess: true, personalAccess: true, modelConfigured: true } }),
  );
  await page.route("**/api/channels/personal", (r) =>
    r.fulfill({
      json: {
        site: "xiaohongshu",
        checkedAt: "2026-12-21T00:00:00Z",
        items: [
          {
            title: "讲座",
            date: "",
            url: "https://www.xiaohongshu.com/explore/f",
            itemId,
            ...(r.request().postDataJSON().action === "read"
              ? { excerpt: original, reviewId }
              : {}),
          },
        ],
      },
    }),
  );
  await page.route("**/api/channels/personal/analyze", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({
      json: {
        passages: [{ text: "周一", citations: [{ document: "D1", quote: excerpt }] }],
        unanswered: [],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "查找来源" }).click();
  await page.getByRole("tab", { name: "个人渠道" }).click();
  await page.getByLabel("站内检索词").fill("活动信息");
  await page.getByRole("button", { name: "授权本次查询" }).click();
  await page.getByRole("button", { name: "读取笔记正文" }).click();
  await page.getByRole("button", { name: "分析这段摘录" }).click();
  const review = page.getByRole("dialog", { name: "分析这段摘录" });
  await expect(review.getByText(/其余内容不发送/)).toBeVisible();
  await review.getByRole("combobox", { name: "选择分析范围" }).click();
  await page.getByRole("option", { name: /第 2 段/ }).click();
  await expect(review.getByLabel("发给外部模型的摘录")).toHaveValue(excerpt + "结束。");
  await review.getByLabel("问题", { exact: true }).fill("什么时候？");
  const send = review.getByRole("button", { name: "确认发送" });
  await review.getByRole("checkbox").check();
  await review.getByLabel("发给外部模型的摘录").fill(excerpt);
  await expect(send).toBeDisabled();
  expect(sent).toHaveLength(0);
  await review.getByRole("checkbox").check();
  await send.click();
  await expect(page.getByText("周一", { exact: true })).toBeVisible();
  expect(sent).toEqual([
    {
      reviewId,
      original,
      excerpt,
      question: "什么时候？",
      permissionConfirmed: true,
      useModel: true,
    },
  ]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(excerpt);
});
