// Forced SSH command. A single private Unix socket, no TCP listener.
import { createInterface } from "node:readline";
import { unlinkSync, chmodSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

const path = process.env.LUMEN_RENDER_SOCKET ?? join(homedir(), "run", "lookup.sock");
process.umask(0o077);
const input = createInterface({ input: process.stdin });
let current;
input.on("line", (line) => {
  if (!current || line.length > 800000) return;
  try {
    const r = JSON.parse(line);
    if (current.id !== r.id) return;
    if (current.page === "public") {
      // The trial validates this response with PageRead before persisting any text.
      current.done(r.result ? Response.json(r.result) : new Response(null, { status: 502 }));
      return;
    }
    const ok = typeof r.text === "string" && r.text.length >= 80 && r.text.length <= 120000;
    current.done(
      ok
        ? Response.json({ page: current.page, text: r.text })
        : new Response(null, { status: 502 }),
    );
  } catch {}
});
input.on("close", () => process.exit(0));
try {
  unlinkSync(path);
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
Bun.serve({
  unix: path,
  idleTimeout: 55,
  maxRequestBodySize: 4096,
  development: false,
  async fetch(r) {
    const page = new URL(r.url).pathname.slice(1);
    if (r.method === "GET" && page === "health")
      return Response.json({ ready: true, busy: !!current, public: true });
    if (r.method !== "POST" || !["jobs", "research", "institutes", "public"].includes(page))
      return new Response(null, { status: 404 });
    let url;
    if (page === "public") {
      const body = await r.json().catch(() => null);
      url = body?.url;
      if (typeof url !== "string" || !url.startsWith("https://") || url.length > 2048)
        return new Response(null, { status: 400 });
    }
    if (current) return new Response(null, { status: 429 });
    return new Promise((resolve) => {
      const id = randomUUID();
      const timer = setTimeout(() => current?.done(new Response(null, { status: 504 })), 41000);
      current = {
        id,
        page,
        done(value) {
          clearTimeout(timer);
          current = null;
          resolve(value);
        },
      };
      process.stdout.write(JSON.stringify({ id, page, url }) + "\n");
    });
  },
});
chmodSync(path, 0o660);
