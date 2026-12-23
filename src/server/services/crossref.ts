import { z } from "zod";
import { createSourceVersionFromText } from "../../domain/acquisition";
import { candidateSource } from "./comparison";
import type { SourceStore } from "../source-store";

const work = z.object({
  DOI: z.string().min(1),
  title: z.array(z.string().trim().min(1)).min(1),
  author: z
    .array(
      z.object({
        given: z.string().optional(),
        family: z.string().optional(),
        name: z.string().optional(),
        affiliation: z.array(z.object({ name: z.string() })).optional(),
      }),
    )
    .optional(),
  published: z.object({ "date-parts": z.array(z.array(z.number())) }).optional(),
  "container-title": z.array(z.string()).optional(),
});

// Public works metadata only. The DOI links back to the publisher. Do not
// fetch the resolved URL, deposit an abstract, or infer who is recruiting.
export async function lookupWorks(
  query: string,
  limit: number,
  store: SourceStore,
  signal: AbortSignal,
  request: (url: URL, options: RequestInit) => Promise<Response> = fetch,
) {
  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("query.bibliographic", query);
  url.searchParams.set("rows", String(limit));
  url.searchParams.set("select", "DOI,title,author,published,container-title");
  const response = await request(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    redirect: "error",
    headers: {
      Accept: "application/json",
      "User-Agent": "CampusLumen/2 (https://github.com/114August514/campus-lumen)",
    },
  });
  if (!response.ok) throw new Error("Crossref unavailable");
  const { message } = z
    .object({ message: z.object({ items: z.array(z.unknown()) }) })
    .parse(await response.json());
  const pages: ReturnType<typeof candidateSource>[] = [];
  for (const item of message.items.slice(0, limit)) {
    signal.throwIfAborted();
    const parsed = work.safeParse(item);
    if (!parsed.success) continue;
    const w = parsed.data;
    const page = "https://doi.org/" + w.DOI.split("/").map(encodeURIComponent).join("/");
    if (pages.some((p) => p.url === page)) continue;
    const lines = [
      w.title[0]!,
      w["container-title"]?.[0],
      w.published?.["date-parts"][0]?.join("-"),
      "DOI " + w.DOI,
    ];
    for (const author of w.author?.slice(0, 8) ?? []) {
      const name = author.name ?? [author.given, author.family].filter(Boolean).join(" ");
      if (name) lines.push([name, ...(author.affiliation ?? []).map((a) => a.name)].join(" · "));
    }
    const capture = createSourceVersionFromText(
      { kind: "crossref", title: "Crossref 题录 · " + w.title[0], url: page },
      lines.filter(Boolean).join("\n"),
    );
    await store.save(capture);
    pages.push(candidateSource(capture));
  }
  return { pages, found: message.items.length };
}
