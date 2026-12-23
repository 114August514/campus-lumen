import { fileURLToPath } from "node:url";
import { expect, test } from "bun:test";
import { mkdtemp, writeFile, rm, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { FileSourceStore } from "../../src/server/source-store";
import { createSourceVersionFromText } from "../../src/domain/acquisition";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
test("invited trial preserves account boundaries, shared budgets and free campus routes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lumen-test-"));
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("test") });
  const port = server.port!;
  await server.stop(true);
  const fake = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: () => Response.json({ requestId: "fixture", results: [] }),
  });
  const socket = join(dir, "reader.sock");
  const forwarded: unknown[] = [];
  const relay = Bun.serve({
    unix: socket,
    async fetch(req) {
      const data = (await req.json()) as { url: string };
      forwarded.push(data);
      return Response.json(
        data.url.endsWith("gated")
          ? { status: "login" }
          : {
              status: "ok",
              title: "测试资料",
              text: "已授权公开网页。".repeat(20),
              rendered: false,
            },
      );
    },
  });
  const url = "http://127.0.0.1:" + port;
  const base = fileURLToPath(new URL("../../src/server/trial.ts", import.meta.url));
  const creds = join(dir, "test");
  await mkdir(creds);
  await mkdir(join(dir, "web", "assets"), { recursive: true });
  for (const f of ["login.html", "index.html"])
    await writeFile(join(dir, "web", f), '<html lang="zh-CN"></html>');
  const accounts = ["a", "b"];
  await writeFile(
    join(creds, "members"),
    JSON.stringify(Object.fromEntries(accounts.map((u) => [u, hash(u + ":fixture")]))),
  );
  await writeFile(join(creds, "search"), "fixture");
  await writeFile(join(dir, "end"), String(Math.floor(Date.now() / 1000) + 600));
  const proc = Bun.spawn([process.execPath, "--no-env-file", base], {
    cwd: dir,
    stderr: "inherit",
    stdout: "ignore",
    env: {
      PATH: process.env.PATH,
      PORT: String(port),
      CREDENTIALS_DIRECTORY: creds,
      TRIAL_STOP_FILE: join(dir, "end"),
      LUMEN_WEB_URL: fake.url.origin,
      LUMEN_RENDER_SOCKET: socket,
      LUMEN_PUBLIC_READER: "1",
      CAMPUS_LUMEN_CAMPUS_STORE: dir,
      TRIAL_ASSETS: join(dir, "web"),
    },
  });
  const request = (path: string, cookie = "", account = "", body?: object) =>
    fetch(url + path, {
      headers: {
        Origin: "https://127.0.0.1:" + port,
        "X-Forwarded-Proto": "https",
        "X-Lumen-Shelf": "trial-" + account,
        Cookie: cookie,
        "Content-Type": "application/json",
        "X-Lumen-Intent": "reviewed",
      },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    });
  try {
    for (let i = 0; i < 80; i++) {
      if (proc.exitCode !== null || (await request("/api/health").catch(() => null))) break;
      await Bun.sleep(50);
    }
    expect((await request("/api/health")).status).toBe(401);
    const [a, b] = await Promise.all(
      accounts.map(async (user) => {
        const response = await request("/api/login", "", "", {
          username: user,
          password: "fixture",
        });
        expect(response.status).toBe(200);
        return response.headers.get("set-cookie")!.split(";")[0]!;
      }),
    );
    expect((await request("/api/health", b, "a")).status).toBe(409);
    expect((await request("/api/channels/personal", a, "a", {})).status).toBe(404);
    const snap = createSourceVersionFromText(
      { title: "fixture", url: "https://example.org/", kind: "public-discovery" },
      "sample",
    );
    await new FileSourceStore(join(dir, "workspace", hash("a"), "sources")).save(snap);
    const path = "/api/sources/local/" + snap.version.id;
    expect((await request(path, a, "a")).status).toBe(200);
    expect((await request(path, b, "b")).status).toBe(404);
    for (let i = 0; i < 10; i++) {
      const response = await request("/api/web", a, "a", { query: "example", mode: "search" });
      expect(response.status).toBe(200);
    }
    expect((await request("/api/web", a, "a", { query: "example", mode: "search" })).status).toBe(
      429,
    );
    expect((await (await request("/api/health", b, "b")).json()).remaining).toBe(10);
    expect((await request("/api/campus/search", a, "a", { query: "a".repeat(302) })).status).toBe(
      400,
    );
    const read = (url: string) => request("/api/channels/public", b, "b", { approved: true, url });
    const publicUrl = "https://example.org/uncatalogued";
    expect((await read("https://localhost/")).status).toBe(400);
    const gated = await read(publicUrl + "/gated");
    expect(gated.status).toBe(403);
    expect(await gated.json()).toMatchObject({ error: "AUTH_REQUIRED" });
    const result = await read(publicUrl);
    expect(result.status).toBe(200);
    const stored = (await result.json()) as { versionId: string };
    expect((await request("/api/sources/local/" + stored.versionId, b, "b")).status).toBe(200);
    expect((await request("/api/sources/local/" + stored.versionId, a, "a")).status).toBe(404);
    expect(forwarded).toEqual([{ url: publicUrl + "/gated" }, { url: publicUrl }]);
    expect((await (await request("/api/health", b, "b")).json()).remaining).toBe(8);
    // Exercise the same usage gate with synthetic roles in this private fixture DB.
    const entry = fileURLToPath(new URL("../../src/server/web-trial.ts", import.meta.url));
    const check = Bun.spawn(
      [
        process.execPath,
        "--no-env-file",
        "-e",
        `
      import {quota,withUsage,db} from "${entry}";
      import assert from "node:assert/strict";
      const user="test-seat",seat={user,unlimited:true},standard={user,unlimited:false};
      db.run("INSERT INTO daily VALUES(?,0,70)",[user]);
      const run=async(_,remaining)=>Response.json({remaining});
      const signal=new AbortController().signal;
      assert.equal(quota(standard),0);
      assert.equal((await withUsage(standard,signal,run)).status,429);
      assert.equal(quota(seat),null);
      for(let i=0;i<12;i++)assert.equal((await (await withUsage(seat,signal,run,2)).json()).remaining,null);
      const first=withUsage(seat,signal,run);
      assert.equal((await withUsage(seat,signal,run)).status,429);
      await first;
    `,
      ],
      {
        cwd: dir,
        env: { CREDENTIALS_DIRECTORY: creds, PATH: process.env.PATH },
        stderr: "inherit",
      },
    );
    expect(await check.exited).toBe(0);
    await request("/api/logout", a, "a", {});
    expect((await request("/api/health", a, "a")).status).toBe(401);
  } finally {
    proc.kill();
    await proc.exited;
    await fake.stop(true);
    await relay.stop(true);
    await rm(dir, { recursive: true, force: true });
  }
}, 15000);
