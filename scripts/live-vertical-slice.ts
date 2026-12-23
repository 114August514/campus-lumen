import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { IntentProposal } from "../src/domain/requirements";
import { CandidateComparison } from "../src/domain/comparison";
import type { SearchDiscoveryResponse } from "../src/server/services/search-discovery";
import type { SourceAnalysisBatchResponse } from "../src/server/services/source-analysis-batch";
import type { Requirement } from "../src/domain/evidence";

const scenarios = [
  {
    id: "research",
    query: "中国科学技术大学 本科生 暑期科研 夏令营 本科生研究机会 官方通知",
    domains: ["ustc.edu.cn"],
    requirement: "项目明确允许本科生参加",
  },
  {
    id: "internship",
    query: "CERN undergraduate technical studentship internship eligibility official CERN careers",
    domains: ["cern"],
    requirement: "面向在读本科生或大学学生",
  },
  {
    id: "competition",
    query: "中国科学技术大学 大学生数学建模竞赛 本科生 报名 通知 官方",
    domains: ["ustc.edu.cn", "mcm.edu.cn"],
    requirement: "明确允许本科生报名参赛",
  },
];
const chosen = process.argv[2] ? scenarios.filter((s) => s.id === process.argv[2]) : scenarios;
if (!chosen.length) throw new Error("Unknown scenario");
if (!process.env.EXA_API_KEY || !process.env.CAMPUS_LUMEN_LLM_API_KEY)
  throw new Error("Configure authorized live providers first");
const dir = await mkdtemp(join(tmpdir(), "campus-lumen-live-"));
const port = Number(process.env.CAMPUS_LUMEN_LIVE_PORT ?? 18371);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("Invalid live verification port");
// Do not accidentally exercise a pre-existing server instead of the isolated fixture.
const probe = Bun.listen({ hostname: "127.0.0.1", port, socket: { data() {} } });
probe.stop(true);
const base = "http://127.0.0.1:" + port;
const server = Bun.spawn(["bun", "src/server/index.ts"], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: String(port),
    CAMPUS_LUMEN_SOURCE_STORE: join(dir, "snapshots"),
    CAMPUS_LUMEN_PUBLIC_SNAPSHOTS: "",
    CAMPUS_LUMEN_SEARCH_PLANNER: "0",
  },
  stdout: "ignore",
  stderr: "ignore",
});
const report: Array<Record<string, unknown>> = [];
const out = resolve(
  "data/captures/live-vertical-slice-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json",
);
async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(base + path, {
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
    signal: AbortSignal.timeout(130000),
  });
  if (!res.ok) throw new Error(path + " HTTP " + res.status);
  return (await res.json()) as T;
}
function allowed(url: string, domains: string[]) {
  const u = new URL(url);
  return (
    u.protocol === "https:" &&
    !u.username &&
    !u.password &&
    !u.port &&
    domains.some((d) => u.hostname === d || u.hostname.endsWith("." + d))
  );
}
try {
  let ready = false;
  for (let i = 0; i < 40; i++) {
    if (server.exitCode !== null) throw new Error("Isolated API exited before readiness");
    try {
      const h = await request<{
        modelConfigured: boolean;
        searchProvider: string;
        contentProvider: string;
      }>("/api/health");
      if (h.modelConfigured && h.searchProvider && h.contentProvider) {
        ready = true;
        break;
      }
    } catch {}
    await Bun.sleep(200);
  }
  if (!ready) throw new Error("Live API not ready");
  for (const s of chosen) {
    const entry: Record<string, unknown> = { id: s.id, query: s.query };
    report.push(entry);
    const start = Date.now();
    try {
      const intent = IntentProposal.parse(
        await request("/api/requirements/propose", { text: s.query + "；" + s.requirement }),
      );
      if (
        intent.suggestions.some(
          (x) => x.requirement.origin !== "inferred" || x.requirement.importance !== "unresolved",
        )
      )
        throw new Error("Intent invariant");
      entry.intent = { suggestions: intent.suggestions.length, questions: intent.questions.length };
      // Explicit acceptance by this script's operator, never auto-confirm a model proposal.
      const requirements: Requirement[] = [
        { id: "confirmed-1", description: s.requirement, origin: "user", importance: "hard" },
      ];
      const found = await request<SearchDiscoveryResponse>("/api/search/discover", {
        query: s.query,
        confirmedRequirements: requirements,
        limit: 5,
      });
      const selected = found.results.filter((r) => allowed(r.url, s.domains)).slice(0, 2);
      entry.discovery = {
        count: found.results.length,
        costUsd: found.costUsd,
        selected: selected.map((r) => ({ url: r.url, title: r.title })),
        all: found.results.map((r) => ({ url: r.url, title: r.title })),
      };
      console.log(s.id + " discovery=" + found.results.length + " selected=" + selected.length);
      if (!selected.length)
        throw new Error("No source matching the predeclared institutional domain");
      const batch = await request<SourceAnalysisBatchResponse>("/api/sources/analyze-batch", {
        sources: selected.map((r) => ({
          url: r.url,
          title: (r.title || r.url).slice(0, 200),
          kind: s.id,
        })),
      });
      entry.batch = {
        costUsd: batch.costUsd,
        results: batch.results.map((r) => ({
          url: r.url,
          status: r.status,
          version: r.source?.sourceVersionId,
          characters: r.source?.contentCharacters,
          proposals: r.extraction?.proposals.length,
          grounded: r.extraction?.proposals.filter((p) => p.grounding === "quote-attached").length,
          unanchored: r.extraction?.proposals.filter((p) => p.grounding === "unanchored").length,
        })),
      };
      console.log(s.id + " batch=" + batch.results.map((r) => r.status).join(","));
      const available = await request<{ sources: Array<{ versionId: string }> }>(
        "/api/comparison/sources",
      );
      const comparisons: Array<{
        versionId: string;
        url: string;
        status: "done" | "failed";
        coverage?: string;
        assessments?: Array<{ status: string; reason: string; evidenceCount: number }>;
        error?: string;
      }> = [];
      for (const item of batch.results) {
        if (!item.source) continue;
        const id = item.source.sourceVersionId;
        if (!available.sources.some((r) => r.versionId === id))
          throw new Error("Saved version missing from comparison");
        try {
          const snapshot = await request<{ versionId: string; content: string }>(
            "/api/sources/local/" + id,
          );
          const verify = (e: {
            sourceVersionId: string;
            start: number;
            end: number;
            quote: string;
          }) => e.sourceVersionId === id && snapshot.content.slice(e.start, e.end) === e.quote;
          if (!item.extraction?.proposals.every((p) => p.evidence.every(verify)) && item.extraction)
            throw new Error("Extraction quote mismatch");
          const compared = CandidateComparison.parse(
            await request("/api/comparison/assess", { versionId: id, requirements }),
          );
          if (
            compared.source.versionId !== id ||
            compared.assessments.length !== requirements.length ||
            !compared.assessments.every(
              (a) => a.evidence.every(verify) && (a.status === "unknown" || a.evidence.length > 0),
            )
          )
            throw new Error("Assessment invariant");
          comparisons.push({
            versionId: id,
            url: item.url,
            status: "done",
            coverage: compared.textCoverage,
            assessments: compared.assessments.map((a) => ({
              status: a.status,
              reason: a.reason,
              evidenceCount: a.evidence.length,
            })),
          });
        } catch (e) {
          comparisons.push({
            versionId: id,
            url: item.url,
            status: "failed",
            error: e instanceof Error ? e.message : "unknown",
          });
        }
      }
      entry.comparisons = comparisons;
      entry.pass = batch.results.some(
        (r) =>
          r.status === "done" &&
          r.extraction?.proposals.some((p) => p.grounding === "quote-attached") &&
          comparisons.some((c) => c.versionId === r.source?.sourceVersionId && c.status === "done"),
      );
      console.log(
        s.id + " comparisons=" + comparisons.map((c) => c.status).join(",") + " pass=" + entry.pass,
      );
    } catch (e) {
      entry.pass = false;
      entry.error = e instanceof Error ? e.message : "unknown";
      console.log(s.id + " failed: " + entry.error);
    }
    entry.elapsedMs = Date.now() - start;
    await mkdir(resolve("data/captures"), { recursive: true });
    await writeFile(
      out,
      JSON.stringify(
        {
          model: process.env.CAMPUS_LUMEN_LLM_MODEL,
          planner: "off",
          snapshotDirectory: dir,
          results: report,
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
  }
} finally {
  server.kill();
  await server.exited;
}
console.log("Report: " + out);
if (report.some((r) => !r.pass)) process.exitCode = 1;
