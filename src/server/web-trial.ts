import { ExaContentProvider } from "../search/exa-content-provider";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { ExaSearchProvider } from "../search/exa-provider";
import Exa from "exa-js";
import { z } from "zod";

const creds = process.env.CREDENTIALS_DIRECTORY!;
const key = readFileSync(creds + "/search", "utf8").trim();
if (!key) throw Error("No trial search service");
const endpoint = process.env.LUMEN_WEB_URL;
export const content = new ExaContentProvider(key, undefined, endpoint);
export const engine = new ExaSearchProvider(key, undefined, endpoint);
const ai = new Exa(key, endpoint, { timeout: 45000, warnings: "silent" });
export const db = new Database("trial-counts.sqlite", { create: true });
db.run(
  "CREATE TABLE IF NOT EXISTS daily (account TEXT NOT NULL, day INTEGER NOT NULL, calls INTEGER NOT NULL, PRIMARY KEY(account,day))",
);
const increment = db.query(
  "INSERT INTO daily(account,day,calls) VALUES (?, ?, ?) ON CONFLICT(account,day) DO UPDATE SET calls=calls+excluded.calls WHERE calls+excluded.calls<=10 RETURNING calls",
);
const count = db.query("SELECT COALESCE(sum(calls),0) AS n FROM daily WHERE account=?");
const input = z
  .object({ query: z.string().trim().min(2).max(700), mode: z.enum(["search", "answer"]) })
  .strict();
const pending = new Set<string>();
function item(x: { url: string; title?: string | null; highlights?: string[] }) {
  try {
    const u = new URL(x.url);
    if (u.protocol !== "https:" || u.username || u.password) return [];
    return [
      {
        url: u.href,
        title: x.title?.trim().slice(0, 280) || u.hostname,
        excerpt: x.highlights?.join(" ").slice(0, 380) || "",
      },
    ];
  } catch {
    return [];
  }
}
export type TrialAccount = { user: string; unlimited: boolean };
export async function webTrial(req: Request, account: TrialAccount) {
  const data = input.safeParse(await req.json().catch(() => null));
  if (!data.success) return Response.json({ error: "请输入 2 到 700 个字符。" }, { status: 400 });
  const { query, mode } = data.data;
  return withUsage(account, req.signal, async (signal, remaining) => {
    if (mode === "answer") {
      const r = await ai.answer(
        query,
        {
          text: false,
          systemPrompt:
            "用简洁中文回答，根据公开网页的证据说明适用范围和时间，保留缺失信息。不要使用 HTML。",
        },
        { signal, timeout: 45000 },
      );
      const items = r.citations.flatMap(item).slice(0, 12);
      if (!items.length || typeof r.answer !== "string" || !r.answer.trim())
        return Response.json({ error: "未得到带有来源的回答，请改用网页搜索。" }, { status: 502 });
      return Response.json({ answer: r.answer.slice(0, 8000), items, remaining });
    }
    const r = await engine.search({ query, limit: 5, signal });
    return Response.json({ items: r.results.flatMap(item), remaining });
  });
}
export function quota({ user: id, unlimited }: TrialAccount) {
  if (unlimited) return null;
  const today = Math.floor((Date.now() + 28800000) / 86400000);
  const used = db
    .query<{ calls: number }, [string, number]>("SELECT calls FROM daily WHERE account=? AND day=?")
    .get(id, today);
  return Math.max(0, Math.min(10 - (used?.calls ?? 0), 70 - (count.get(id) as { n: number }).n));
}
export async function withUsage(
  account: TrialAccount,
  source: AbortSignal,
  run: (signal: AbortSignal, remaining: number | null) => Promise<Response>,
  units = 1,
  long = false,
) {
  const id = account.user;
  if (pending.has(id) || pending.size >= 4)
    return Response.json({ error: "请求处理中，请稍后再试。" }, { status: 429 });

  let remaining: number | null = null;
  if (!account.unlimited) {
    const day = Math.floor((Date.now() + 28800000) / 86400000);
    const total = (count.get(id) as { n: number }).n;
    if (total + units > 70)
      return Response.json(
        { error: "本次试用的联网额度已用完。校内检索仍可用。" },
        { status: 429 },
      );
    const used = increment.get(id, day, units) as { calls: number } | null;
    if (!used)
      return Response.json(
        { error: "今天的联网额度不足，明天可以再试。校内检索仍可用。" },
        { status: 429 },
      );
    remaining = Math.min(10 - used.calls, 70 - total - units);
  }
  pending.add(id);
  const signal = AbortSignal.any([source, AbortSignal.timeout(long ? 300000 : 45000)]);
  try {
    const res = await run(signal, remaining);
    if (long && res.body) {
      // Keep the concurrency slot until the research stream ends or is cancelled.
      const stream = new TransformStream();
      res.body
        .pipeTo(stream.writable, { signal })
        .catch(() => {})
        .finally(() => pending.delete(id));
      return new Response(stream.readable, { status: res.status, headers: res.headers });
    }
    pending.delete(id);
    return res;
  } catch {
    pending.delete(id);
    return Response.json({ error: "外部检索暂时不可用。校内资料仍可查询。" }, { status: 502 });
  }
}
