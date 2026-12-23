import { existsSync, readFileSync } from "node:fs";
import { Database } from "bun:sqlite";
import { z } from "zod";
import { createLanguageModel } from "../ai/provider";
import { answerBrief } from "../ai/brief";
import { readDocuments } from "../ai/research";
import { Brief, BriefQuestion, briefSources } from "../domain/brief";
import { askBrief } from "./services/brief";
import { scopeReceipts } from "./scope-receipts";
import { CAMPUS_QUERY_LIMIT } from "../domain/campus";
import type { CampusProvider } from "./campus";

export function trialModel() {
  const path = process.env.CREDENTIALS_DIRECTORY + "/trial-model";
  if (!existsSync(path)) return;
  const token = readFileSync(path, "utf8").trim();
  if (token.length < 16 || token.length > 4096 || /\s/.test(token)) return;
  return createLanguageModel({
    baseURL: process.env.LUMEN_MODEL_URL ?? "http://127.0.0.1:3425/v1",
    apiKey: token,
    modelId: process.env.LUMEN_MODEL_ID ?? "qoder-cn/qmodel_latest",
  });
}

export class TrialUnavailable extends Error {}
export const FollowUp = z
  .object({
    briefId: z.uuid(),
    question: z.string().trim().min(1).max(1200),
    selected: z
      .array(z.int().min(1).max(4))
      .min(1)
      .max(4)
      .refine((a) => new Set(a).size === a.length),
    history: BriefQuestion.shape.history,
    useModel: z.literal(true),
  })
  .strict();

// A small receipt belongs to one account. Never accept the browser's version text,
// source identity or provenance as authority for forwarding an excerpt.
export function trialReader(
  model: NonNullable<ReturnType<typeof trialModel>>,
  catalog: CampusProvider,
  db: Database,
) {
  db.run(
    "CREATE TABLE IF NOT EXISTS reader_scopes (owner TEXT, brief TEXT, scope TEXT NOT NULL, PRIMARY KEY(owner,brief))",
  );
  const receipts = scopeReceipts();
  const put = db.query("INSERT OR REPLACE INTO reader_scopes VALUES (?,?,?)");
  const get = db.query<{ scope: string }, [string, string]>(
    "SELECT scope FROM reader_scopes WHERE owner=? AND brief=?",
  );
  function remember(owner: string, value: unknown) {
    const brief = Brief.parse(value);
    if (!brief.reading?.campus || brief.reading.processing !== "model-assisted") return;
    const sources = briefSources(brief).flatMap((s) =>
      s.context
        ? [
            {
              number: s.number,
              url: s.member.source.url,
              version: s.member.source.versionId,
              documentId: brief.reading!.campus!.documents[s.number - 1]!.documentId,
              spans: s.quotes.map(({ evidence: e }) => [e.start, e.end]),
            },
          ]
        : [],
    );
    if (sources.length)
      put.run(
        owner,
        brief.id,
        JSON.stringify({ snapshot: brief.reading.campus.snapshot, sources }),
      );
  }
  async function ask(owner: string, input: z.infer<typeof FollowUp>, signal: AbortSignal) {
    const row = get.get(owner, input.briefId);
    if (!row) throw Error("No receipt");
    const scope = JSON.parse(row.scope) as {
      snapshot: string;
      sources: {
        number: number;
        url: string;
        version: string;
        documentId?: string;
        spans: [number, number][];
      }[];
    };
    const selected = scope.sources.filter((s) => input.selected.includes(s.number));
    if (selected.length !== input.selected.length) throw Error("Scope changed");
    const ids = selected.flatMap((s) => (s.documentId ? [s.documentId] : []));
    const fresh = await catalog.getContents({
      snapshot: scope.snapshot,
      urls: selected.map((s) => s.url),
      ...(ids.length === selected.length ? { documentIds: ids } : {}),
      query: input.question.slice(0, CAMPUS_QUERY_LIMIT),
      signal,
    });
    if (!fresh.allowExternalModel) throw Error("Corpus permission changed");
    const contexts = selected.map((s, i) => {
      const version = fresh.documents[i]!.capture.version;
      if (version.id !== s.version) throw Error("Snapshot changed");
      return {
        number: s.number,
        data: {
          mode: "source" as const,
          versionId: s.version,
          excerpts: s.spans.map(([start, end]) => ({
            start,
            end,
            sourceVersionId: s.version,
            quote: version.content.slice(start, end),
          })),
        },
      };
    });
    const request = BriefQuestion.parse({
      question: input.question,
      contexts,
      history: input.history,
    });
    return askBrief(
      request,
      (id) => catalog.store.get(id),
      receipts,
      async (x, s) => {
        try {
          return await answerBrief(model, x, s);
        } catch {
          throw new TrialUnavailable();
        }
      },
      signal,
    );
  }
  return {
    remember,
    ask,
    read: (input: Parameters<typeof readDocuments>[1], signal?: AbortSignal) =>
      readDocuments(model, input, signal),
  };
}
