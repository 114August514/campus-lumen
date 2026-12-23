import { expect, test } from "bun:test";
import { mkdtemp, writeFile, rm, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { localChannels } from "../../src/server/channels";
import { createApp } from "../../src/server/app";

// Exercise the real Python adapter and its lifetime with synthetic modules only.
// No operator home, browser, login state or network connection is used.
test.skipIf(!Bun.which("uv"))(
  "personal worker keeps signed targets private and releases the selected result on close",
  async () => {
    const home = await mkdtemp(join(tmpdir(), "lumen-worker-"));
    const origin = "http://127.0.0.1:5261",
      session = crypto.randomUUID(),
      site = "xiaohongshu";
    let close: (id: string) => void = () => {};
    try {
      const proc = Bun.spawn(["uv", "venv", "--offline", "--no-python-downloads", ".venv"], {
        cwd: home,
        env: {
          PATH: process.env.PATH,
          HOME: home,
          UV_CACHE_DIR: join(home, "cache"),
        },
        stderr: "pipe",
      });
      expect(await proc.exited).toBe(0);
      const lib = join(home, ".venv/lib");
      const python = (await readdir(lib)).find((s) => s.startsWith("python"))!;
      const root = join(lib, python, "site-packages/agent_reach");
      await mkdir(join(root, "runtime"), { recursive: true });
      await writeFile(join(home, ".venv/bin/agent-reach"), "");
      await writeFile(
        join(root, "channels.py"),
        "class Channel:\n    def can_handle(self, url): return True\ndef get_channel(site): return Channel()",
      );
      await writeFile(join(root, "runtime/result.py"), "class ReachError(Exception): pass");
      await writeFile(
        join(root, "runtime/dispatch.py"),
        `
def cooldown(site): return None
def run_action(ch, action, params, **kwargs):
    if action == "search":
        return {"ok": True, "items": [{"title": str(i)+"文"*220, "url": "https://www.xiaohongshu.com/explore/"+str(i)+"?token=synthetic"} for i in range(params["limit"])]}
    assert action == "read" and params["target"].endswith("/23?token=synthetic")
    return {"ok": True, "items": [{"title": "标题", "text": "文"*18000+"结尾"}]}
`,
      );
      const channels = localChannels(home, origin)!;
      close = channels.closeSearch!;
      const app = createApp({ channels });
      const post = (body: object, path = "personal") =>
        app.request(origin + "/api/channels/" + path, {
          method: "POST",
          headers: {
            Origin: origin,
            Host: new URL(origin).host,
            "Content-Type": "application/json",
            "X-Lumen-Intent": "reviewed",
          },
          body: JSON.stringify({ site, session, ...body }),
        });
      const first = await (await post({ approved: true, query: "测试" })).json();
      expect(first.items).toHaveLength(20);
      expect(first.items[0].title.length).toBe(221);
      expect(JSON.stringify(first)).not.toContain("synthetic");
      const more = await (await post({ approved: true, action: "more" })).json();
      expect(more.items).toHaveLength(20);
      expect(more.items[3].url).toEndWith("/23");
      const read = { approved: true, action: "read", itemId: more.items[3].itemId };
      expect((await post({ ...read, session: crypto.randomUUID() })).status).not.toBe(200);
      const result = await (await post(read)).json();
      expect(result.items[0].excerpt).toEqual("文".repeat(18000) + "结尾");
      expect(JSON.stringify(result)).not.toContain("synthetic");
      await post({}, "personal/close");
      expect(await (await post(read)).json()).toEqual({ error: "EXPIRED" });
    } finally {
      close(session);
      await rm(home, { recursive: true, force: true });
    }
  },
  15000,
);
