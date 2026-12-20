import catalog from "../../data/public-sources.json";

// Directory entries are pointers for discovery, never captured source versions.
export function findPublicSources(terms: string[]) {
  const words = terms.map(term => term.trim().toLowerCase()).filter(Boolean);
  return catalog.entries.filter(entry => {
    const fields = [entry.category, entry.name, entry.url, ...entry.topics].join(" ").toLowerCase();
    return words.every(word => fields.includes(word));
  });
}

if (import.meta.main) {
  const args = Bun.argv.slice(2);
  const json = args[0] === "--json";
  const entries = findPublicSources(json ? args.slice(1) : args);
  if (json) {
    console.log(JSON.stringify({ checkedOn: catalog.checkedOn, entries }, null, 2));
  } else {
    console.log(`校外公开入口 · ${entries.length} 条 · ${catalog.checkedOn} 核对链接，开放状态需另查`);
    for (const { category, name, url } of entries) {
      console.log(`[${category}] ${name}\n  ${url}`);
    }
  }
}
