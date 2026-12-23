import { expect, test } from "bun:test";
import { mergeDiscoveryResults } from "../../src/search/merge-results";
import type { DiscoverySearchResult } from "../../src/server/services/search-discovery";

const result = (id: string, url: string, query: string, rank: number): DiscoverySearchResult => ({
  rank,
  providerResultId: id,
  url,
  title: id,
  publishedAt: null,
  author: null,
  providerScore: 0.5,
  highlights: ["snippet " + id],
  matchedQueries: [query],
  providerRanks: [rank],
});
test("follow-up searches retain prior URLs, merge duplicate evidence and assign stable order", () => {
  const first = [
    result("a", "https://example.org/a#one", "first query", 1),
    result("b", "https://example.org/b", "first query", 2),
  ];
  const second = [
    result("a2", "https://example.org/a#two", "second query", 1),
    result("c", "https://example.org/c", "second query", 2),
  ];
  const merged = mergeDiscoveryResults(first, second);
  expect(merged.map((item) => item.url)).toEqual([first[0]!.url, first[1]!.url, second[1]!.url]);
  expect(merged.map((item) => item.rank)).toEqual([1, 2, 3]);
  expect(merged[0]?.matchedQueries).toEqual(["first query", "second query"]);
  expect(merged[0]?.highlights).toEqual(["snippet a", "snippet a2"]);
});
