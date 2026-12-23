import { localExcerptLimit } from "../domain/source-batch";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { Brief, briefSources, validAnswer, type ReadingProcessing } from "../domain/brief";
import { FileFormat, FileQuestion, ProjectFile, fileOrigin } from "../domain/project-files";
import { Evidence } from "../domain/evidence";
import { COMPARISON_TEXT_LIMIT } from "../ai/comparison";
import { anchor } from "../domain/opportunity-evidence";
import { ReadingDraft, type Researcher } from "../domain/research";

export function verifiesProjectFile(file: ProjectFile) {
  if (!file.text.trim()) return false;
  return createHash("sha256").update(file.text, "utf8").digest("hex") === file.versionId;
}

const raw = z.object({
  document_id: z.string(),
  body_sha256: z.string(),
  quote: z.string().min(1).max(1000),
  start: z.int().nonnegative(),
  end: z.int().positive(),
});
const coverage = z.enum(["full", "multi_part", "partial", "none"]);
const extracted = z.union([
  raw
    .array()
    .max(4)
    .transform((evidence) => ({
      evidence,
      coverage: evidence.length ? "full" : ("none" as z.infer<typeof coverage>),
      missing: [] as string[],
    })),
  z.object({
    evidence: raw.array().max(4),
    coverage,
    missing: z.array(z.string()).max(8).default([]),
  }),
]);
const limit = 10 * 1024 * 1024;

export function localFileRoutes(project?: string, researcher?: Researcher) {
  const api = new Hono();
  api.use(
    "*",
    bodyLimit({ maxSize: limit + 65536, onError: (c) => c.json({ error: "File too large" }, 413) }),
  );
  async function run(action: string, data: Blob, signal: AbortSignal) {
    if (!project) throw new Error("Parser unavailable");
    const helper = fileURLToPath(new URL("../../scripts/read-file.py", import.meta.url));
    const p = Bun.spawn(
      ["uv", "run", "--offline", "--no-sync", "--project", project, "python", "-B", helper, action],
      {
        stdin: data,
        stdout: "pipe",
        stderr: "ignore",
        signal: AbortSignal.any([signal, AbortSignal.timeout(55_000)]),
        env: { HOME: process.env.HOME, PATH: process.env.PATH, PYTHONNOUSERSITE: "1" },
      },
    );
    const [code, body] = await Promise.all([p.exited, new Response(p.stdout).text()]);
    if (code !== 0) throw new Error("No readable file");
    return JSON.parse(body) as unknown;
  }
  api.post("/parse", async (c) => {
    if (!project) return c.json({ error: "Parser not configured" }, 503);
    const data = await c.req.formData().catch(() => null);
    const file = data?.get("file");
    if (!(file instanceof File) || !file.size || file.size > limit)
      return c.json({ error: "Invalid upload" }, 400);
    const format = FileFormat.safeParse(file.name.split(".").at(-1)?.toLowerCase());
    if (!format.success) return c.json({ error: "Unsupported type" }, 415);
    try {
      const parsed = await run(format.data, file, c.req.raw.signal);
      return c.json(
        ProjectFile.parse({
          ...(parsed as object),
          format: format.data,
          title: file.name.slice(0, 250),
          acquiredAt: new Date().toISOString(),
        }),
      );
    } catch {
      return c.json({ error: "Unreadable file" }, 422);
    }
  });
  api.post("/read", async (c) => {
    const input = FileQuestion.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid selection" }, 400);
    try {
      const { files, question, useModel } = input.data;
      if (!files.every(verifiesProjectFile))
        return c.json({ error: "Unverified file fingerprint" }, 422);
      let processing: ReadingProcessing = "local-only";
      if (useModel && researcher) {
        try {
          const available = files.map((file, i) => ({
            file,
            version: {
              id: file.versionId,
              sourceId: file.versionId,
              scope: { kind: "private" as const, ownerId: "local" },
              origin: fileOrigin(file.versionId),
              acquiredAt: file.acquiredAt,
              publishedAt: null,
              content: file.text,
            },
            document: {
              id: "D" + (i + 1),
              title: file.title,
              acquiredAt: file.acquiredAt,
              text: file.text.slice(0, COMPARISON_TEXT_LIMIT),
            },
            excerpts: [] as Evidence[],
          }));
          const draft = ReadingDraft.parse(
            await researcher(
              {
                question,
                format: "answer",
                documents: available.map((a) => a.document),
              },
              c.req.raw.signal,
            ),
          );
          const passages = draft.passages.map((p) => {
            const refs = p.citations.map((ref) => {
              const i = available.findIndex((a) => a.document.id === ref.document);
              const target = available[i];
              if (!target) throw new Error("bad doc");
              const from = ref.start ?? 0;
              const end =
                ref.start === undefined ? target.document.text.length : from + ref.quote.length;
              if (end > target.document.text.length) throw new Error("out of bounds");
              const span = anchor(target.version, ref.quote, from, end, true);
              if (!span) throw new Error("unanchored");
              let j = target.excerpts.findIndex(
                (e) => e.start === span.start && e.end === span.end,
              );
              if (j < 0) j = target.excerpts.push(span) - 1;
              return i + 1 + "." + (j + 1);
            });
            return { text: p.text, references: [...new Set(refs)] };
          });
          const candidate = Brief.parse({
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            mode: "reading",
            goal: question,
            choices: available.map((a) => ({
              name: a.file.title,
              members: [
                {
                  source: {
                    title: a.file.title,
                    versionId: a.file.versionId,
                    url: fileOrigin(a.file.versionId),
                    acquiredAt: a.file.acquiredAt,
                  },
                  excerpts: a.excerpts,
                  findings: [],
                  incomplete:
                    a.file.status === "partial" || a.document.text.length < a.file.text.length,
                },
              ],
            })),
            requirements: [],
            turns: [],
            note: "",
            reading: {
              files: true,
              format: "answer",
              processing: "model-assisted",
              answer: { passages, unanswered: draft.unanswered },
            },
          });
          const contexts = briefSources(candidate).flatMap((s) => (s.context ? [s.context] : []));
          if (validAnswer(candidate.reading!.answer, contexts)) return c.json(candidate);
          processing = "model-fallback-local";
        } catch (error) {
          if (c.req.raw.signal.aborted) throw new Error("aborted");
          const timedOut =
            error instanceof Error &&
            (error.name === "TimeoutError" || /timeout|timed out/i.test(error.message));
          processing = timedOut ? "model-timeout-fallback-local" : "model-fallback-local";
          console.warn("[files/read] model reading failed; falling back to local FTS5 excerpts");
        }
      }
      const items = extracted
        .array()
        .length(files.length)
        .parse(await run("extract", new Blob([JSON.stringify(input.data)]), c.req.raw.signal));
      const choices = files.map((file, i) => {
        const chars = Array.from(file.text);
        const excerpts = items[i]!.evidence.slice(0, localExcerptLimit(files.length)).map((e) => {
          if (
            file.versionId !== e.document_id ||
            file.versionId !== e.body_sha256 ||
            e.end > chars.length ||
            chars.slice(e.start, e.end).join("") !== e.quote
          )
            throw new Error("Wrong file");
          const start = chars.slice(0, e.start).join("").length;
          return Evidence.parse({
            sourceVersionId: file.versionId,
            start,
            end: start + e.quote.length,
            quote: e.quote,
          });
        });
        return {
          name: file.title,
          coverage: items[i]!.coverage,
          members: [
            {
              source: {
                title: file.title,
                versionId: file.versionId,
                url: fileOrigin(file.versionId),
                acquiredAt: file.acquiredAt,
              },
              excerpts,
              findings: [],
              incomplete: file.status === "partial",
            },
          ],
        };
      });
      const passages = choices.flatMap((choice, i) =>
        choice.members[0]!.excerpts.map((e, j) => ({
          text: e.quote,
          references: [i + 1 + "." + (j + 1)],
        })),
      );
      const unanswered = choices.flatMap((choice) => {
        if (!choice.members[0]!.excerpts.length)
          return ["《" + choice.name + "》未找到直接相关的原文。"];
        if (choice.coverage === "partial") return ["《" + choice.name + "》只找到部分相关原文。"];
        return [];
      });
      return c.json(
        Brief.parse({
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          mode: "reading",
          goal: question,
          choices: choices.map(({ name, members }) => ({ name, members })),
          requirements: [],
          turns: [],
          note: "",
          reading: { files: true, format: "digest", processing, answer: { passages, unanswered } },
        }),
      );
    } catch {
      return c.json({ error: "Unverified file" }, 422);
    }
  });
  return api;
}
