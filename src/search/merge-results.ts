import type { DiscoverySearchResult } from "../server/services/search-discovery";

export function canonicalSearchResultKey(value: string): string {
  try {
    const url = new URL(value);
    url.hash = "";
    return url.href;
  } catch {
    return value;
  }
}

/** Preserve candidates across follow-up searches while deduplicating canonical URLs. */
export function mergeDiscoveryResults(
  previous: DiscoverySearchResult[],
  incoming: DiscoverySearchResult[],
): DiscoverySearchResult[] {
  const merged = new Map<string, DiscoverySearchResult>();
  for (const item of [...previous, ...incoming]) {
    const key = canonicalSearchResultKey(item.url);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, {
        ...item,
        matchedQueries: [...new Set(item.matchedQueries)],
        providerRanks: [...item.providerRanks],
      });
      continue;
    }
    merged.set(key, {
      ...existing,
      title: item.title ?? existing.title,
      publishedAt: item.publishedAt ?? existing.publishedAt,
      author: item.author ?? existing.author,
      highlights: [...new Set([...existing.highlights, ...item.highlights])],
      matchedQueries: [...new Set([...existing.matchedQueries, ...item.matchedQueries])],
      providerRanks: [...existing.providerRanks, ...item.providerRanks],
    });
  }
  return [...merged.values()].map((item, index) => ({ ...item, rank: index + 1 }));
}
