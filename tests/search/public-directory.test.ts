import { expect, test } from "bun:test";
import { z } from "zod";
import catalog from "../../data/public-sources.json";
import aggregators from "../../data/public-aggregators.json";
import { findPublicSources } from "../../src/search/public-directory";

test("public directory contains unique external links and discovery metadata only", () => {
  const label = z.string().trim().min(1);
  const entry = z.strictObject({
    category: label,
    name: label,
    topics: z.array(label).min(1),
    origin: z.enum(["V1", "V1域名", "V1更新", "V2", "V2域名", "新增"]),
    url: z.url({ protocol: /^https$/, hostname: z.regexes.domain }),
  });
  const { entries } = z
    .strictObject({
      checkedOn: z.iso.date(),
      entries: z.array(entry).min(1),
    })
    .parse(catalog);
  const links = entries.map(({ url }) => new URL(url));
  expect(new Set(links.map((link) => link.href)).size).toBe(links.length);
  for (const link of links) {
    expect(link.username + link.password + link.search + link.hash).toBe("");
    expect(link.hostname).not.toMatch(/(^|\.)ustc\.edu\.cn$/i);
  }
});

test("directory lookup narrows by topic and institution without querying the web", () => {
  expect(findPublicSources(["暑研", "瑞士", "epfl"]).map((row) => row.name)).toContain(
    "洛桑联邦理工 计算机暑研",
  );
  expect(
    findPublicSources(["竞赛", "建模"]).some((row) => row.url === "https://www.mcm.edu.cn/"),
  ).toBe(true);
  expect(findPublicSources(["不存在的校外信源"])).toEqual([]);
});

test("aggregator screening preserves reading limits and stays separate from the original catalog", () => {
  const label = z.string().trim().min(1);
  const rows = z
    .array(
      z.strictObject({
        category: label,
        name: label,
        topics: z.array(label).min(1),
        note: label,
        url: z.url({ protocol: /^https$/, hostname: z.regexes.domain }),
        kind: z.enum(["机构", "社区", "平台"]),
        priority: z.enum(["优先", "补充"]),
        access: z.enum(["直接", "浏览器", "检索页"]),
      }),
    )
    .parse(aggregators.entries);
  expect(new Set(rows.map((row) => row.url)).size).toBe(rows.length);
  expect(findPublicSources([])).toEqual(catalog.entries);
  const results = findPublicSources(["优先", "竞赛", "浏览器"], aggregators);
  expect(results.some((row) => row.name.includes("赛氪"))).toBe(true);
  expect(
    results.every((row) => "access" in row && row.access === "浏览器" && row.priority === "优先"),
  ).toBe(true);
});
