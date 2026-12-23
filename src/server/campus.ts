import { localExcerptLimit } from "../domain/source-batch";
import { Hono } from "hono";
import { z } from "zod";
import { fileURLToPath } from "node:url";
import { createSourceVersionFromText, verifiesCapture } from "../domain/acquisition";
import { Brief, type ReadingProcessing } from "../domain/brief";
import {
  CampusDocumentId,
  CampusSearch,
  CampusRead,
  CampusResult,
  CampusUrl,
} from "../domain/campus";
import { verifiesEvidence, type Evidence } from "../domain/evidence";
import type { Researcher } from "../domain/research";
import { researchSources } from "./services/research";
import type { SearchProvider, SearchRequest } from "../search/types";
import type { ContentProvider, ContentRequest } from "../search/content-types";
import { candidateSource } from "./services/comparison";
import { FileSourceStore, type SourceStore } from "./source-store";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const item = z.object({
  allowExternalModel: z.boolean().optional(),
  canonical_url: CampusUrl,
  document_id: CampusDocumentId,
  title: z.string().min(1),
  source_name: z.string(),
  format: z.string(),
  published_date: z.iso.date().nullable(),
  collected_at: z.iso.datetime({ offset: true }),
  body_sha256: digest,
});
const full = item.extend({
  body: z.string().min(1),
  evidence: z
    .array(
      z.object({
        document_id: z.string(),
        body_sha256: digest,
        start: z.int().nonnegative(),
        end: z.int().positive(),
        quote: z.string().min(1),
      }),
    )
    .max(4),
  coverage: z.enum(["full", "multi_part", "partial", "none"]).optional(),
  missing: z.array(z.string()).max(8).optional(),
});
const reply = z.object({
  snapshot: digest,
  count: z.int().positive(),
  total: z.int().nonnegative().nullable(),
  nextOffset: z.int().positive().optional(),
  allowExternalModel: z.boolean().default(false),
  items: z.array(item),
});
type Job =
  | ({ action: "search" } & z.infer<typeof CampusSearch>)
  | ({ action: "read" } & z.infer<typeof CampusRead>);
type Invoke = (job: Job, signal?: AbortSignal) => Promise<unknown>;

export class CampusProvider implements SearchProvider, ContentProvider {
  readonly name = "ustc-know";
  constructor(
    private invoke: Invoke,
    readonly store: SourceStore,
  ) {}
  async search(
    request: SearchRequest & {
      offset?: number;
      snapshot?: string | undefined;
      selected?: string[] | undefined;
      documentIds?: string[] | undefined;
    },
  ) {
    const start = performance.now();
    const page = CampusSearch.parse({
      query: request.query,
      limit: request.limit,
      offset: request.offset,
      snapshot: request.snapshot,
      selected: request.selected,
      documentIds: request.documentIds,
    });
    const r = reply.parse(await this.invoke({ action: "search", ...page }, request.signal));
    if (
      page.documentIds &&
      r.snapshot === page.snapshot &&
      (r.items.length !== page.documentIds.length ||
        r.items.some(
          (d, i) => d.document_id !== page.documentIds![i] || d.canonical_url !== page.selected![i],
        ))
    )
      throw new Error("Wrong selected campus documents");
    return {
      provider: this.name,
      requestId: crypto.randomUUID(),
      searchTimeMs: Math.round(performance.now() - start),
      resolvedSearchType: "sqlite",
      costUsd: 0,
      warnings: [],
      notices: [],
      snapshot: r.snapshot,
      total: r.total,
      nextOffset: r.nextOffset,
      count: r.count,
      allowExternalModel: r.allowExternalModel,
      results: r.items.map((d, i) => ({
        rank: page.offset + i + 1,
        providerResultId: d.document_id,
        allowExternalModel: r.allowExternalModel && d.allowExternalModel !== false,
        title: d.title,
        url: d.canonical_url,
        author: d.source_name,
        publishedAt: d.published_date,
        providerScore: null,
        highlights: [],
      })),
    };
  }
  async getContents(
    request: ContentRequest & {
      query?: string;
      snapshot?: string;
      documentIds?: string[] | undefined;
    },
  ) {
    const input = CampusRead.parse({
      query: request.query,
      snapshot: request.snapshot,
      urls: request.urls,
      documentIds: request.documentIds,
    });
    const output = reply
      .extend({ items: z.array(full) })
      .parse(await this.invoke({ action: "read", ...input }, request.signal));
    if (output.snapshot !== input.snapshot || output.items.length !== input.urls.length)
      throw new Error("Stale campus scope");
    const documents = output.items.map((d, i) => {
      if (
        d.canonical_url !== input.urls[i] ||
        (input.documentIds && d.document_id !== input.documentIds[i])
      )
        throw new Error("Wrong document");
      const capture = createSourceVersionFromText(
        { url: d.canonical_url, title: d.title, kind: "campus-local" },
        d.body,
        {
          acquiredAt: d.collected_at,
          publishedAt: null,
          captureMethod: "direct-http",
          preserveText: true,
        },
      );
      if (capture.contentHash !== d.body_sha256 || !verifiesCapture(capture))
        throw new Error("Changed body");
      // USTC-Know addresses Unicode code points. The reader uses UTF-16 offsets.
      const chars = Array.from(d.body);
      const excerpts: Evidence[] = d.evidence
        .slice(0, localExcerptLimit(output.items.length))
        .map((e) => {
          if (
            e.document_id !== d.document_id ||
            e.body_sha256 !== d.body_sha256 ||
            e.end > chars.length ||
            chars.slice(e.start, e.end).join("") !== e.quote
          )
            throw new Error("Wrong scope");
          const start = chars.slice(0, e.start).join("").length;
          const span = {
            sourceVersionId: capture.version.id,
            quote: e.quote,
            start,
            end: start + e.quote.length,
          };
          if (!verifiesEvidence(span, capture.version)) throw new Error("Invalid span");
          return span;
        });
      return {
        providerResultId: d.document_id,
        url: d.canonical_url,
        title: d.title,
        text: d.body,
        characterCount: d.body.length,
        author: d.source_name,
        reportedPublishedAt: d.published_date,
        format: d.format,
        capture,
        excerpts,
        coverage: d.coverage,
        missing: d.missing ?? [],
      };
    });
    return {
      provider: this.name,
      requestId: crypto.randomUUID(),
      costUsd: 0,
      documents,
      unreturnedUrls: [],
      allowExternalModel:
        output.allowExternalModel && output.items.every((d) => d.allowExternalModel !== false),
    };
  }
}

export function localCampus(project: string, root: string, storeDir = root + "/read-versions") {
  const helper = fileURLToPath(
    new URL(
      project === "embedded" ? "./scripts/know-local.py" : "../../scripts/know-local.py",
      import.meta.url,
    ),
  );
  return new CampusProvider(async (job, signal) => {
    const abort = AbortSignal.any([AbortSignal.timeout(12_000), ...(signal ? [signal] : [])]);
    // Embedded trial workers can have a read-only home. Use uv’s temporary cache.
    const envArgs =
      project === "embedded"
        ? ["--no-cache", "--no-project", "--python", process.env.LUMEN_PYTHON ?? "python3"]
        : ["--no-sync", "--project", project];
    const proc = Bun.spawn(["uv", "run", "--offline", ...envArgs, "python", "-B", helper, root], {
      stdin: new Blob([JSON.stringify(job)]),
      stdout: "pipe",
      stderr: "ignore",
      signal: abort,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        PYTHONNOUSERSITE: "1",
        UV_NO_PROGRESS: "1",
        CAMPUS_LUMEN_PUBLIC_MODEL_SNAPSHOT: process.env.CAMPUS_LUMEN_PUBLIC_MODEL_SNAPSHOT,
      },
    });
    const [code, body] = await Promise.all([proc.exited, new Response(proc.stdout).text()]);
    if (code !== 0) throw new Error("Local retrieval unavailable");
    return JSON.parse(body);
  }, new FileSourceStore(storeDir));
}

// A deliberately separate snapshot store. No campus version is inserted into
// the model-enabled library, source analyzer, search planner or external fallback.
export function campusRoutes(provider?: CampusProvider, researcher?: Researcher) {
  const api = new Hono();
  api.post("/search", async (c) => {
    const input = CampusSearch.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid local query" }, 400);
    if (!provider) return c.json({ error: "Campus catalog unavailable" }, 503);
    try {
      const result = CampusResult.parse(
        await provider.search({ ...input.data, signal: c.req.raw.signal }),
      );
      if (input.data.snapshot && input.data.snapshot !== result.snapshot)
        return c.json({ error: "Campus snapshot changed" }, 409);
      return c.json(result);
    } catch {
      return c.json({ error: "Cannot verify the local index" }, 503);
    }
  });
  api.post("/read", async (c) => {
    const input = CampusRead.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid source selection" }, 400);
    if (!provider) return c.json({ error: "Campus catalog unavailable" }, 503);
    try {
      const { documents, allowExternalModel } = await provider.getContents({
        ...input.data,
        signal: c.req.raw.signal,
      });
      const provenance = {
        snapshot: input.data.snapshot,
        documents: documents.map((d) => ({
          documentId: d.providerResultId,
          publisher: d.author,
          publishedAt: d.reportedPublishedAt,
          format: d.format,
        })),
      };
      let result: Brief | undefined;
      let processing: ReadingProcessing = "local-only";
      // Recheck the whole selected set on read, independently of the browser search result.
      if (allowExternalModel && input.data.useModel && researcher) {
        try {
          // Resolve only this authorized batch, never the shared web library.
          const captures = new Map(documents.map((d) => [d.capture.version.id, d.capture]));
          const generated = await researchSources(
            {
              question: input.data.query,
              format: input.data.format ?? "answer",
              versionIds: [...captures.keys()],
            },
            async (id) => captures.get(id),
            researcher,
            c.req.raw.signal,
          );
          result = Brief.parse({
            ...generated,
            reading: { ...generated.reading, campus: provenance },
          });
        } catch (error) {
          if (c.req.raw.signal.aborted) throw new Error("aborted");
          const timedOut =
            error instanceof Error &&
            (error.name === "TimeoutError" || /timeout|timed out/i.test(error.message));
          processing = timedOut ? "model-timeout-fallback-local" : "model-fallback-local";
          console.warn("[campus/read] model synthesis failed; falling back to local FTS5 excerpts");
        }
      }
      if (!result) {
        const passages = documents.flatMap((doc, i) =>
          doc.excerpts.map((e, j) => ({
            text: e.quote,
            references: [i + 1 + "." + (j + 1)],
          })),
        );
        result = Brief.parse({
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          mode: "reading",
          goal: input.data.query,
          reading: {
            format: "digest",
            campus: provenance,
            processing,
            answer: {
              passages,
              unanswered: documents.flatMap((d) => {
                if (!d.excerpts.length) return ["《" + d.title + "》未找到直接相关的原文。"];
                if (d.coverage === "partial") return ["《" + d.title + "》只找到部分相关原文。"];
                return [];
              }),
            },
          },
          requirements: [],
          note: "",
          turns: [],
          choices: documents.map((d) => ({
            name: d.title,
            members: [
              {
                source: candidateSource(d.capture),
                excerpts: d.excerpts,
                findings: [],
                incomplete: false,
              },
            ],
          })),
        });
      }
      c.req.raw.signal.throwIfAborted();
      for (const d of documents) await provider.store.save(d.capture);
      return c.json(result);
    } catch {
      return c.json({ error: "Campus versions unavailable or changed" }, 409);
    }
  });
  api.get("/versions/:id", async (c) => {
    const id = c.req.param("id");
    if (provider && digest.safeParse(id).success) {
      const capture = await provider.store.get(id).catch(() => null);
      if (
        capture &&
        verifiesCapture(capture) &&
        capture.source.kind === "campus-local" &&
        capture.version.id === id
      )
        return c.json({ versionId: id, content: capture.version.content });
    }
    return c.json({ error: "Unavailable campus version" }, 404);
  });
  return api;
}
