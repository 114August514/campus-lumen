import { expect, test } from "@playwright/test";

test("expand highlights without a request, then widen web results only after review", async ({
  page,
}) => {
  const limits: number[] = [];
  const q = "校际交流时间";
  await page.route("**/api/search/discover", (r) => {
    const { query, confirmedRequirements, limit } = r.request().postDataJSON();
    expect(query).toBe(q);
    expect(confirmedRequirements).toEqual([]);
    limits.push(limit);
    const results = Array.from({ length: limit }, (_, i) => ({
      rank: i + 1,
      providerResultId: "id-" + i,
      title: "网页 " + i,
      url: "https://example.org/" + i + "#" + limit,
      author: null,
      publishedAt: null,
      providerScore: null,
      matchedQueries: [q],
      providerRanks: [i + 1],
      highlights: i ? [] : ["第一段", "第二段", "第三段", "第四段", "第五段"],
    }));
    return r.fulfill({
      json: {
        provider: "exa",
        requestIds: ["1"],
        strategy: "direct",
        queries: [{ query, purpose: "检索" }],
        searchTimeMs: 30,
        resolvedSearchTypes: [],
        costUsd: null,
        warnings: [],
        notices: [],
        results,
      },
    });
  });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("textbox", { name: "你的问题", exact: true }).fill(q);
  await btn("搜索网页").click();
  await btn("确认并搜索").click();
  const rows = page.locator(".search-result-card");
  await expect(rows).toHaveCount(8);
  const selected = rows.first().getByRole("checkbox");
  await selected.check();
  await expect(page.getByText("第五段")).toHaveCount(0);
  await btn("展开其余 3 段摘要").click();
  await expect(page.getByText("第五段")).toBeVisible();
  await btn("继续搜索网页").click();
  await expect(page.getByText(/最多 16 个网页.*额外费用/)).toBeVisible();
  await btn("返回编辑").click();
  expect(limits).toEqual([8]);
  for (const limit of [16, 32]) {
    await btn("继续搜索网页").click();
    await btn("确认并搜索").click();
    await expect(rows).toHaveCount(limit);
    await expect(selected).toBeChecked();
    await expect(page.getByText("第五段")).toBeVisible();
  }
  await btn("换词继续搜索").click();
  await expect(btn("确认并搜索")).toBeDisabled();
  expect(limits).toEqual([8, 16, 32]);
});
