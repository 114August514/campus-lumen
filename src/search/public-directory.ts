import catalog from "../../data/public-sources.json";
import aggregators from "../../data/public-aggregators.json";

// Directory entries are pointers for discovery, never captured source versions.
export function findPublicSources(
  terms: string[],
  directory: typeof catalog | typeof aggregators = catalog,
) {
  const words = terms.map((term) => term.trim().toLowerCase()).filter(Boolean);
  return directory.entries.filter((entry) => {
    const facets = "priority" in entry ? [entry.priority, entry.kind, entry.access] : [];
    const fields = [entry.category, entry.name, entry.url, ...entry.topics, ...facets]
      .join(" ")
      .toLowerCase();
    return words.every((word) => fields.includes(word));
  });
}

if (import.meta.main) {
  const args = Bun.argv.slice(2);
  const json = args.includes("--json");
  const grouped = args.includes("--aggregators");
  const directory = grouped ? aggregators : catalog;
  const entries = findPublicSources(
    args.filter((arg) => arg !== "--json" && arg !== "--aggregators"),
    directory,
  );
  if (json) {
    console.log(JSON.stringify({ checkedOn: directory.checkedOn, entries }, null, 2));
  } else {
    console.log(
      `${grouped ? "聚合目录" : "校外公开入口"} · ${entries.length} 条 · ${directory.checkedOn} 核对链接，开放状态需另查`,
    );
    for (const entry of entries) {
      const scope = "priority" in entry ? ` · ${entry.priority} · ${entry.access}` : "";
      console.log(`[${entry.category}${scope}] ${entry.name}\n  ${entry.url}`);
      if ("note" in entry) console.log(`  ${entry.note}`);
    }
  }
}
