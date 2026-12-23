import directory from "../../data/public-sources.json" with { type: "json" };
import aggregators from "../../data/public-aggregators.json" with { type: "json" };

// A suggestion may only point to an existing public entry. Never resolve a
// model-written URL. An updated directory cannot silently redirect a saved plan.
export const researchCatalog = Array.from(
  new Map([...directory.entries, ...aggregators.entries].map((row) => [row.url, row])).values(),
);
export function catalogSource(url: string | undefined) {
  return researchCatalog.find((entry) => entry.url === url);
}
