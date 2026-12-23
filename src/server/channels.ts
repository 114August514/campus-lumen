import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readLinks, readViaVlab } from "./services/link-reader";
import { PublicLink, type PublicReader } from "../domain/public-link";
import { createHash } from "node:crypto";
import { ReadingDraft, type Researcher } from "../domain/research";
import { Hono } from "hono";
import { z } from "zod";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import {
  capturePublicSource,
  createSourceVersionFromText,
  type FetchPage,
} from "../domain/acquisition";
import {
  siteRequest,
  browserSite,
  type SiteRequest,
  directPages,
  personalAnalysis,
  personalLink,
  personalAction,
  closePersonal,
  personalResults,
  personalSites,
  type PersonalQuery,
} from "../domain/channels";
import { candidateSource } from "./services/comparison";
import type { SourceStore } from "./source-store";

type Reach = (
  request: PersonalQuery | z.infer<typeof personalLink>,
  signal: AbortSignal,
) => Promise<unknown>;
export type ChannelAccess = {
  origin: string;
  reader?: PublicReader;
  browser?: (request: SiteRequest, signal: AbortSignal) => Promise<unknown>;
  reach?: Reach;
  closeSearch?: (id: string) => void;
  fetchPage?: FetchPage;
  render?: (url: string, signal: AbortSignal) => Promise<string>;
};

async function render(url: string, signal: AbortSignal) {
  const script = fileURLToPath(new URL("../../scripts/render-public.mjs", import.meta.url));
  const proc = Bun.spawn(["node", script, url], {
    stdout: "pipe",
    stderr: "ignore",
    stdin: "ignore",
    env: {
      PATH: "/usr/local/bin:/usr/bin:/bin",
      LANG: "C.UTF-8",
      CAMPUS_LUMEN_CHROMIUM: process.env.CAMPUS_LUMEN_CHROMIUM,
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  });
  const text = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0 || !text) throw new Error("Render failed");
  return text;
}

export function localChannels(
  home: string | undefined,
  origin: string | undefined,
): ChannelAccess | undefined {
  if (!origin || !URL.canParse(origin)) return;
  const u = new URL(origin);
  if (origin !== u.origin || !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) return;
  const web = {
    origin,
    ...(process.env.CAMPUS_LUMEN_VLAB_READER === "1" ? { reader: readViaVlab } : {}),
    ...(process.env.CAMPUS_LUMEN_CHROMIUM ? { render } : {}),
  };
  const reachHome = home && existsSync(join(home, ".venv/bin/agent-reach")) ? home : undefined;
  const chromium = process.env.CAMPUS_LUMEN_CHROMIUM;
  const canOpen =
    chromium && existsSync(chromium) && (process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
  if (!reachHome && !canOpen) return web;
  const startWorker = (target?: string) => {
    const script = fileURLToPath(
      new URL(
        target ? "../../scripts/site-browser.mjs" : "../../scripts/personal-query.py",
        import.meta.url,
      ),
    );
    const home = target ? homedir() : reachHome!;
    // No model keys, inherited profile settings, user content in shell commands or stderr logs.
    const env: Record<string, string> = {
      HOME: home,
      PATH:
        join(home, ".venv/bin") +
        ":" +
        join(home, ".agent-reach/tools/npm-global/bin") +
        ":/usr/local/bin:/usr/bin:/bin",
      UV_CACHE_DIR: join(home, "cache"),
      LANG: "C.UTF-8",
    };
    for (const key of [
      "DISPLAY",
      "WAYLAND_DISPLAY",
      "XDG_RUNTIME_DIR",
      "DBUS_SESSION_BUS_ADDRESS",
      "XAUTHORITY",
    ]) {
      if (process.env[key]) env[key] = process.env[key]!;
    }
    if (target) {
      env.CAMPUS_LUMEN_CHROMIUM = chromium!;
      env.LUMEN_SITE_DIR = join(home, ".local/share/campus-lumen/sites");
      env.PATH = "/usr/bin:/bin";
    }
    const proc = spawn(
      target ? "node" : "uv",
      target
        ? [script]
        : [
            "run",
            "--offline",
            "--no-project",
            "--python",
            join(home, ".venv/bin/python"),
            "python",
            "-B",
            script,
          ],
      { cwd: home, env, stdio: ["pipe", "pipe", "ignore"] },
    );
    const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
    proc.on("error", () => proc.stdout.destroy());
    proc.stdin.on("error", () => proc.kill());
    return {
      target,
      proc,
      lines,
      busy: false,
      expiry: undefined as ReturnType<typeof setTimeout> | undefined,
    };
  };
  // Each dialog owns one short-lived adapter. Chromium profiles stay local per origin.
  const workers = new Map<string, ReturnType<typeof startWorker>>();
  function closeSearch(id: string) {
    const worker = workers.get(id);
    if (!worker) return;
    workers.delete(id);
    clearTimeout(worker.expiry);
    worker.proc.kill();
  }
  async function run(request: Parameters<Reach>[0] | SiteRequest, signal: AbortSignal) {
    const id = "session" in request ? request.session : crypto.randomUUID();
    const target = "url" in request && "action" in request ? request.url : undefined;
    const existing = workers.get(id);
    if (existing?.busy) return { error: "BUSY" };
    if (
      "action" in request &&
      request.action !== "open" &&
      (!existing || existing.target !== target)
    )
      return { error: "EXPIRED" };
    if ("query" in request || ("action" in request && request.action === "open")) closeSearch(id);
    const worker = workers.get(id) ?? startWorker(target);
    workers.set(id, worker);
    worker.busy = true;
    clearTimeout(worker.expiry);
    const stop = () => {
      if (workers.get(id) === worker) closeSearch(id);
    };
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(120000)]);
    deadline.addEventListener("abort", stop, { once: true });
    try {
      deadline.throwIfAborted();
      worker.proc.stdin.write(JSON.stringify(request) + "\n");
      const line = await worker.lines.next();
      if (line.done) throw Error("Local tool unavailable");
      return JSON.parse(line.value);
    } catch {
      stop();
      throw Error("Local tool unavailable");
    } finally {
      deadline.removeEventListener("abort", stop);
      worker.busy = false;
      if ("url" in request && !target) stop();
      else if (workers.get(id) === worker) worker.expiry = setTimeout(stop, 600_000).unref();
    }
  }
  return {
    ...web,
    closeSearch,
    ...(reachHome ? { reach: run } : {}),
    ...(canOpen ? { browser: run } : {}),
  };
}

const errors = [
  "NEED_LOGIN",
  "NEED_SETUP",
  "TIMEOUT",
  "RATE_LIMITED",
  "PLATFORM_BLOCKED",
  "NOT_FOUND",
  "BUSY",
  "EXPIRED",
];
const code = (error: unknown) =>
  typeof error === "string" && errors.includes(error) ? error : "UNAVAILABLE";
export const PublicReadRequest = z.strictObject({ approved: z.literal(true), url: PublicLink });
const allowed = new Set(directPages.filter((s) => !s.render).map((s) => s.url));
const fingerprint = (text: string) => createHash("sha256").update(text).digest("hex");
export function channelRoutes(access: ChannelAccess, store?: SourceStore, researcher?: Researcher) {
  // Loopback only. Keep a short-lived single-use fingerprint, never account text or cookies.
  const reviews = new Map<string, { digest: string; checkedAt: string; session?: string }>();
  function issueReview(review: { digest: string; checkedAt: string; session?: string }) {
    const id = crypto.randomUUID();
    reviews.set(id, review);
    setTimeout(() => reviews.delete(id), 600_000).unref();
    return id;
  }
  const loginRequests = new Set<string>();
  const app = new Hono();
  app.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    if (
      c.req.header("Origin") !== access.origin ||
      c.req.header("Host") !== new URL(access.origin).host ||
      c.req.header("X-Lumen-Intent") !== "reviewed" ||
      c.req.header("Content-Type") !== "application/json"
    )
      return c.json({ error: "DENIED" }, 403);
    await next();
  });
  app.post("/public", async (c) => {
    const input = PublicReadRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success || !store) return c.json({ error: "INVALID" }, 400);
    const entry = directPages.find((e) => e.url === input.data.url);
    if (access.reader) {
      const { url } = input.data;
      const [result] = await readLinks(
        [{ url, title: entry?.name ?? new URL(url).hostname, kind: "public-discovery" }],
        access.reader,
        store,
        c.req.raw.signal,
      );
      if (result?.status === "login") return c.json({ error: "AUTH_REQUIRED" }, 401);
      if (result?.status !== "ok")
        return c.json({ error: result?.status === "blocked" ? "BLOCKED" : "UNAVAILABLE" }, 502);
      return c.json({ ...result.source, characters: result.characters });
    }
    if (!entry) return c.json({ error: "INVALID" }, 400);
    try {
      if (entry.render && !access.render) return c.json({ error: "NEED_SETUP" }, 503);
      const source = { title: entry.name, url: entry.url, kind: "public-discovery" };
      const capture =
        entry.render && access.render
          ? createSourceVersionFromText(source, await access.render(entry.url, c.req.raw.signal), {
              captureMethod: "browser-rendered",
            })
          : await capturePublicSource(source, allowed, (url, init) =>
              (access.fetchPage ?? fetch)(url, {
                ...init,
                signal: init.signal
                  ? AbortSignal.any([c.req.raw.signal, init.signal])
                  : c.req.raw.signal,
              }),
            );
      c.req.raw.signal.throwIfAborted();
      await store.save(capture);
      const saved = await store.get(capture.version.id);
      if (!saved) throw new Error("Storage unavailable");
      return c.json({
        ...candidateSource(saved),
        kind: saved.source.kind,
        characters: saved.version.content.length,
      });
    } catch {
      return c.json({ error: "UNAVAILABLE" }, 502);
    }
  });
  app.post("/personal/close", async (c) => {
    const req = closePersonal.safeParse(await c.req.json().catch(() => null));
    if (!req.success) return c.json({ error: "INVALID" }, 400);
    access.closeSearch?.(req.data.session);
    for (const [id, review] of reviews) if (review.session === req.data.session) reviews.delete(id);
    return c.json({ closed: true });
  });
  app.post("/personal/site", async (c) => {
    const input = siteRequest.safeParse(await c.req.json().catch(() => null));
    if (
      !input.success ||
      !access.browser ||
      !["127.0.0.1", "localhost", "[::1]"].includes(new URL(access.origin).hostname)
    )
      return c.json({ error: "DENIED" }, 403);
    const { session, url, action } = input.data;
    try {
      const value = await access.browser(input.data, c.req.raw.signal);
      const error = z
        .object({
          error: z.enum([
            "DNS_CONFIRM",
            "BLOCKED",
            "LOGIN_PENDING",
            "DIFFERENT_PAGE",
            "CLOSED",
            "EXPIRED",
            "EMPTY",
            "SELECT_TEXT",
            "BUSY",
            "UNAVAILABLE",
          ]),
        })
        .safeParse(value);
      if (error.success) return c.json(error.data, 409);
      if (action !== "read") {
        z.object({ opened: z.literal(true) }).parse(value);
        return c.json({ opened: true });
      }
      const { title, excerpt, selected } = z
        .object({ title: z.string(), excerpt: z.string().min(1), selected: z.boolean() })
        .parse(value);
      const checkedAt = new Date().toISOString();
      const reviewId = researcher
        ? issueReview({ digest: fingerprint(excerpt), checkedAt, session })
        : undefined;
      return c.json({
        site: browserSite,
        checkedAt,
        items: [{ title, excerpt, selected, reviewId, date: "", url }],
      });
    } catch {
      return c.json({ error: "UNAVAILABLE" }, 502);
    }
  });
  app.post("/personal", async (c) => {
    const req = z
      .union([personalAction, personalLink])
      .safeParse(await c.req.json().catch(() => null));
    if (!req.success) return c.json({ error: "INVALID" }, 400);
    if (!access.reach) return c.json({ error: "NEED_SETUP" }, 503);
    const site = personalSites.find((s) => s.id === req.data.site)!;
    if ("login" in req.data && req.data.login && !loginRequests.delete(req.data.url))
      return c.json({ error: "DENIED" }, 403);
    try {
      const response = z
        .object({
          opened: z.boolean().optional(),
          more: personalResults.shape.more,
          items: personalResults.shape.items.optional(),
          error: z.string().optional(),
        })
        .parse(await access.reach(req.data, c.req.raw.signal));
      if (response.opened && "login" in req.data && req.data.login) return c.json({ opened: true });
      if ("url" in req.data) {
        const { url } = req.data;
        if (response.error === "NEED_LOGIN") {
          loginRequests.add(url);
          setTimeout(() => loginRequests.delete(url), 120_000).unref();
        } else loginRequests.delete(url);
      }
      if (!response.items) return c.json({ error: code(response.error) }, 502);
      const checkedAt = new Date().toISOString();
      const input = req.data;
      const reading = "url" in input || ("action" in input && input.action === "read");
      if (
        reading &&
        (response.items.length !== 1 ||
          ("itemId" in input && response.items[0]?.itemId !== input.itemId))
      )
        return c.json({ error: "INVALID_SCOPE" }, 403);
      const items = response.items.map((item) => {
        const u = item.url && URL.canParse(item.url) ? new URL(item.url) : null;
        const url =
          u &&
          u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          !u.port &&
          site.domains.some((domain) => u.hostname === domain || u.hostname.endsWith("." + domain))
            ? u.origin + u.pathname
            : null;
        let reviewId: string | undefined;
        if (
          reading &&
          researcher &&
          url &&
          item.excerpt &&
          item.allowExternalModel !== false &&
          !item.error
        ) {
          reviewId = issueReview({
            digest: fingerprint(item.excerpt),
            checkedAt,
            ...("session" in input ? { session: input.session } : {}),
          });
        }
        return {
          title: item.title,
          date: item.date,
          url,
          reviewId,
          summary: item.summary,
          itemId: url && site.detail ? item.itemId : undefined,
          ...(reading && url
            ? { excerpt: item.excerpt, error: item.error ? code(item.error) : undefined }
            : {}),
        };
      });
      return c.json({ items, site: site.id, checkedAt, more: response.more });
    } catch {
      return c.json({ error: "UNAVAILABLE" }, 502);
    }
  });
  app.post("/personal/analyze", async (c) => {
    const input = personalAnalysis.safeParse(await c.req.json().catch(() => null));
    if (!input.success || (!access.reach && !access.browser) || !researcher)
      return c.json({ error: "DENIED" }, 403);
    const { reviewId, original, excerpt, question } = input.data;
    const review = reviews.get(reviewId);
    if (!review || review.digest !== fingerprint(original))
      return c.json({ error: "INVALID_SCOPE" }, 403);
    reviews.delete(reviewId);
    try {
      const answer = ReadingDraft.parse(
        await researcher(
          {
            question,
            format: "answer",
            documents: [
              {
                id: "D1",
                title: "所选摘录",
                acquiredAt: review.checkedAt.slice(0, 10),
                text: excerpt,
              },
            ],
          },
          c.req.raw.signal,
        ),
      );
      for (const p of answer.passages)
        for (const ref of p.citations) {
          const start = ref.start ?? excerpt.indexOf(ref.quote);
          if (ref.document !== "D1" || start < 0 || !excerpt.startsWith(ref.quote, start))
            throw new Error("Invalid quote");
        }
      if (!answer.passages.length && !answer.unanswered.length) throw new Error("Empty response");
      return c.json({ ...answer, reviewId: issueReview(review) });
    } catch {
      return c.json({ error: "UNAVAILABLE" }, 502);
    }
  });
  return app;
}
