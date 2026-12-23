import { createApp } from "./app";
import { workspaceServices } from "./runtime";
import { FileSourceStore } from "./source-store";
import { AuthorizedInvestigation } from "../domain/investigation";
import { channelRoutes, PublicReadRequest } from "./channels";
import { vlabReader, vlabPublicReader } from "./vlab-reader";
import { Database } from "bun:sqlite";
import { registration } from "./registration";
import { deliver } from "./deliver";
import { existsSync } from "node:fs";
import type { Context } from "hono";
import { trialModel, trialReader, FollowUp, TrialUnavailable } from "./trial-model";
import { CampusRead } from "../domain/campus";
import { type TrialAccount, webTrial, db, withUsage, engine, content, quota } from "./web-trial";
import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { campusRoutes, localCampus } from "./campus";
import { readdirSync, readFileSync } from "node:fs";
const users = new Map<string, string>(
  Object.entries(JSON.parse(readFileSync(process.env.CREDENTIALS_DIRECTORY + "/members", "utf8"))),
);
if (!users.size) throw Error("missing trial invitations");
const app = new Hono<{ Variables: { account: TrialAccount } }>();
const hasher = (text: string) => createHash("sha256").update(text).digest();
const base = (process.env.TRIAL_ASSETS ?? import.meta.dir + "/public") + "/";
const index = readFileSync(base + "index.html", "utf8");
const assets = new Map(
  ["campus-lumen-mark.svg", ...readdirSync(base + "assets").map((f) => "assets/" + f)].map((f) => [
    "/" + f,
    Bun.file(base + f),
  ]),
);
const catalog = localCampus(
  process.env.CAMPUS_LUMEN_KNOW_PROJECT ?? "embedded",
  process.env.CAMPUS_LUMEN_CAMPUS_STORE!,
  "versions",
);
const model = trialModel();
const reader = model ? trialReader(model, catalog, db) : undefined;
const publicReader =
  process.env.LUMEN_RENDER_SOCKET && process.env.LUMEN_PUBLIC_READER === "1"
    ? vlabPublicReader
    : undefined;
const inner = campusRoutes(catalog, reader?.read);
function ended() {
  const end = Number(readFileSync(process.env.TRIAL_STOP_FILE!, "utf8"));
  return !Number.isSafeInteger(end) || Date.now() >= end * 1000;
}
const mail = existsSync(process.env.CREDENTIALS_DIRECTORY + "/outbound")
  ? registration(new Database("trial-registrations.sqlite", { create: true }), deliver)
  : null;
const login = readFileSync(base + "login.html", "utf8").replace(
  "__EMAIL_ENABLED__",
  mail ? "yes" : "no",
);
const publicFiles = new Set([
  "/campus-lumen-mark.svg",
  ...Array.from(login.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g), (m) => m[1]!),
]);
const cookie = "__Host-lumen";
const settings = { path: "/", secure: true, httpOnly: true, sameSite: "Strict" } as const;
const lifetime = 12 * 60 * 60;
const sessions = new Map<string, TrialAccount & { expires: number }>();
const limits = new Map<string, { until: number; count: number }>();
function prune(now: number) {
  for (const [id, s] of sessions) if (s.expires <= now) sessions.delete(id);
  for (const [ip, v] of limits) if (v.until <= now) limits.delete(ip);
}
app.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("X-Frame-Options", "DENY");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header(
    "Content-Security-Policy",
    "default-src 'self';frame-ancestors 'none';base-uri 'none';connect-src 'self';object-src 'none';style-src 'self' 'unsafe-inline';img-src 'self' data:;form-action 'self'",
  );
  if (ended()) return c.text("试用已结束", 410);
  const request = c.req.raw;
  if (request.headers.get("x-forwarded-proto") !== "https") return c.text("HTTPS required", 403);
  if (
    request.method === "POST" &&
    (request.headers.get("origin") !== "https://" + request.headers.get("host") ||
      !request.headers.get("content-type")?.startsWith("application/json"))
  )
    return c.text("Forbidden", 403);
  await next();
});
if (mail) {
  app.post("/api/email/request", async (c) => {
    const body = await c.req.json<{ email?: unknown }>().catch(() => null);
    mail.request(
      body?.email,
      c.req.header("X-Forwarded-For")?.split(",").at(-1)?.trim() || "local",
    );
    return c.json({ ok: true }, 202);
  });
  app.post("/api/email/verify", async (c) => {
    const body = await c.req.json<{ email?: unknown; code?: unknown }>().catch(() => null);
    const id = mail.verify(
      body?.email,
      body?.code,
      c.req.header("X-Forwarded-For")?.split(",").at(-1)?.trim() || "local",
    );
    if (!id) return c.json({ error: "invalid" }, 401);
    const now = Date.now();
    prune(now);
    return signIn(c, id, now, mail.unlimited(id));
  });
}
app.post("/api/login", async (c) => {
  const now = Date.now();
  prune(now);
  // The reverse proxy sets this from the connection address.
  const ip = c.req.header("X-Forwarded-For")?.split(",").at(-1)?.trim() || "local";
  const bucket = limits.get(ip) ?? { until: now + 60000, count: 0 };
  if (bucket.count >= 12 || limits.size > 4096) return c.json({ error: "slow_down" }, 429);
  const body = await c.req.json<{ username?: unknown; password?: unknown }>().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const saved = users.get(username);
  const expected = saved ? Buffer.from(saved, "hex") : Buffer.alloc(32);
  if (!timingSafeEqual(expected, hasher(username + ":" + password)) || !saved || !password) {
    bucket.count++;
    limits.set(ip, bucket);
    return c.json({ error: "invalid" }, 401);
  }
  return signIn(c, username, now);
});
function signIn(c: Context, username: string, now: number, unlimited = false) {
  sessions.delete(getCookie(c, cookie) ?? "");
  const existing = Array.from(sessions).filter(([, s]) => s.user === username);
  if (existing.length >= 8) sessions.delete(existing[0]![0]);
  const token = randomBytes(32).toString("hex");
  sessions.set(token, { user: username, unlimited, expires: now + lifetime * 1000 });
  setCookie(c, cookie, token, { ...settings, maxAge: lifetime });
  return c.json({ ok: true });
}
app.post("/api/logout", (c) => {
  sessions.delete(getCookie(c, cookie) ?? "");
  deleteCookie(c, cookie, settings);
  return c.json({ ok: true });
});
app.use("*", async (c, next) => {
  const path = c.req.path;
  if (c.req.method === "GET" && publicFiles.has(path)) return next();
  const token = getCookie(c, cookie) ?? "";
  const session = sessions.get(token);
  if (!session || session.expires <= Date.now()) {
    if (session) sessions.delete(token);
    if (c.req.method === "GET" && path === "/") return c.html(login);
    return c.json({ error: "login_required" }, 401);
  }
  const shelf = "trial-" + session.user;
  if (c.req.path.startsWith("/api/") && c.req.header("X-Lumen-Shelf") !== shelf)
    return c.json({ error: "account_changed" }, 409, { "X-Lumen-Account": "changed" });
  c.set("account", session);
  await next();
});

app.get("/", (c) => {
  const id = c.get("account").user;
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return c.text("Invalid account", 403);
  return c.html(
    index.replace(
      '<html lang="zh-CN">',
      '<html lang="zh-CN" data-shelf="trial-' +
        id +
        '"' +
        (c.get("account").unlimited ? ' data-unlimited="yes"' : "") +
        ">",
    ),
  );
});
app.post("/api/web", (c) => webTrial(c.req.raw, c.get("account")));
app.get("/api/health", (c) =>
  c.json({
    status: "ok",
    remaining: quota(c.get("account")),
    sourceAccess: true,
    linkAvailable: !!publicReader,
    renderAvailable: !!process.env.LUMEN_RENDER_SOCKET,
    sourceStoreConfigured: true,
    contentProvider: "exa",
    campusAvailable: true,
    modelConfigured: !!reader,
    modelProvider: reader ? "qoder-cn" : null,
    searchProvider: "exa",
    answerProvider: "exa",
    mode: "campus-trial",
  }),
);
app.get("/api/campus/versions/:id", (c) => inner.request("/versions/" + c.req.param("id")));
app.post("/api/campus-question", async (c) => {
  if (!reader) return c.json({ code: "unavailable" }, 503);
  const owner = c.get("account").user;
  const input = FollowUp.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ code: "invalid" }, 400);
  return withUsage(c.get("account"), c.req.raw.signal, async (signal) => {
    try {
      return c.json(await reader.ask(owner, input.data, signal));
    } catch (error) {
      if (error instanceof TrialUnavailable && !signal.aborted)
        return c.json({ code: "unavailable" }, 503);
      return c.json(
        { code: signal.aborted ? "timeout" : "no-evidence" },
        signal.aborted ? 504 : 422,
      );
    }
  });
});
let active = 0;
const buckets = new Map<string, { start: number; n: number }>();
app.post("/api/campus/:op", async (c) => {
  const op = c.req.param("op");
  if (op !== "read" && op !== "search") return c.notFound();
  const id = c.get("account").user,
    now = Date.now(),
    bag = buckets.get(id) ?? { start: now, n: 0 };
  if (now - bag.start > 60000) {
    bag.start = now;
    bag.n = 0;
  }
  buckets.set(id, bag);
  if (++bag.n > 45 || active >= 4) return c.json({ error: "Please retry" }, 429);
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") return c.json({ error: "Invalid request" }, 400);
  const assist = op === "read" && "useModel" in body && body.useModel === true;
  if (assist && (!reader || !CampusRead.safeParse(body).success))
    return c.json({ error: "Unavailable" }, 400);
  active++;
  try {
    const run = async (signal: AbortSignal) => {
      const result = await inner.request("/" + op, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      if (op === "search" && result.ok) {
        const data = (await result.json()) as Record<string, unknown>;
        return c.json({
          ...data,
          allowExternalModel: !!reader && data.allowExternalModel === true,
        });
      }
      if (assist && reader && result.ok) {
        const data = await result.json();
        reader.remember(id, data);
        return c.json(data);
      }
      return result;
    };
    return await (assist
      ? withUsage(c.get("account"), c.req.raw.signal, run, 1, true)
      : run(c.req.raw.signal));
  } finally {
    active--;
  }
});
app.all("/api/*", async (c) => {
  const path = c.req.path;
  const id = c.get("account").user;
  const dir = "workspace/" + hasher(id).toString("hex");
  const store = new FileSourceStore(dir + "/sources");
  if (path === "/api/channels/public" && c.req.method === "POST") {
    const input = PublicReadRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success || c.req.header("X-Lumen-Intent") !== "reviewed")
      return c.json({ error: "INVALID" }, 400);
    const proxy = channelRoutes(
      {
        origin: "https://" + c.req.header("host"),
        ...(publicReader
          ? { reader: publicReader }
          : process.env.LUMEN_RENDER_SOCKET
            ? { render: vlabReader }
            : {}),
      },
      store,
    );
    return withUsage(c.get("account"), c.req.raw.signal, async (signal) => {
      const result = await proxy.request("/public", {
        method: "POST",
        headers: c.req.raw.headers,
        body: JSON.stringify(input.data),
        signal,
      });
      // 401 belongs to the trial session. A third-party login wall must not sign the student out.
      return result.status === 401 ? c.json({ error: "AUTH_REQUIRED" }, 403) : result;
    });
  }
  if (
    path.startsWith("/api/channels/") ||
    path.startsWith("/api/files/") ||
    path.startsWith("/api/campus/")
  )
    return c.notFound();
  const workspace = createApp(
    workspaceServices(model, engine, content, store, dir + "/receipts", undefined, publicReader),
  );
  if (c.req.method === "GET") return workspace.fetch(c.req.raw);
  if (c.req.method !== "POST") return c.notFound();
  let units = 1;
  if (path === "/api/research/run") {
    const request = AuthorizedInvestigation.safeParse(
      await c.req.raw
        .clone()
        .json()
        .catch(() => null),
    );
    if (!request.success) return c.json({ error: "Invalid research scope" }, 400);
    units = Math.max(1, request.data.plan.queries.length - request.data.completed.length);
  }
  return withUsage(
    c.get("account"),
    c.req.raw.signal,
    async (signal) => workspace.fetch(new Request(c.req.raw, { signal })),
    units,
    true,
  );
});
app.get("*", (c) => {
  const f = assets.get(c.req.path);
  return f ? c.body(f, 200, { "Content-Type": f.type }) : c.notFound();
});
app.onError((_e, c) => c.text("服务暂不可用", 503));
Bun.serve({
  port: Number(process.env.PORT ?? 18769),
  hostname: "127.0.0.1",
  idleTimeout: 240,
  maxRequestBodySize: 262144,
  development: false,
  fetch: app.fetch,
});
