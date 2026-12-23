import { expect, test } from "bun:test";
import { publicAddress, inspectPage } from "../../src/server/public-fetch";
import { publicLink } from "../../src/domain/public-link";
import { readLinks } from "../../src/server/services/link-reader";
import { createApp } from "../../src/server/app";
import type { Capture } from "../../src/domain/acquisition";

test("anonymous URLs and resolved addresses must be public, without embedded login tokens", () => {
  for (const url of [
    "file:///etc/example",
    "http://example.org",
    "https://localhost/",
    "https://a.internal/",
    "https://user@example.org/",
    "https://example.org/?token=private",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://example.org:8443/",
  ])
    expect(publicLink(url)).toBeUndefined();
  for (const ip of [
    "0.0.0.0",
    "127.0.0.1",
    "10.1.2.3",
    "192.168.1.1",
    "172.30.0.1",
    "169.254.169.254",
    "100.100.100.200",
    "168.63.129.16",
    "::1",
    "fd00::1",
    "198.18.0.1",
  ])
    expect(publicAddress(ip)).toBe(false);
  expect(publicAddress("93.184.216.34")).toBe(true);
  expect(publicLink("https://example.org/docs#heading")).toBe("https://example.org/docs");
});

test("redirects, captcha, blocked and empty documents are not sign-in requests", () => {
  const inspect = (status: number, html = "") =>
    inspectPage({ status, mime: "text/html", body: Buffer.from(html) }).status;
  expect(inspect(302)).toBe("blocked");
  expect(inspect(403)).toBe("blocked");
  expect(inspect(200)).toBe("unavailable");
  expect(inspect(200, '<script src="/app.js"></script>')).toBe("dynamic");
  expect(inspect(200, '<form><input type="password"></form>')).toBe("login");
  expect(inspect(200, '<form><input type="password"><div data-sitekey="x"></div></form>')).toBe(
    "blocked",
  );
});

test("waiting and unavailable results never block or contaminate the remaining public captures", async () => {
  const saved: Capture[] = [];
  const urls = ["login", "empty", "page"].map((s) => "https://example.org/" + s);
  const out = await readLinks(
    urls.map((url) => ({ url, title: url, kind: "research-web" })),
    async (url) => {
      if (url === urls[0]) return { status: "login" };
      if (url === urls[1]) throw Error("offline");
      return { status: "ok", title: "独立页面", rendered: true, text: "可核对的正文。".repeat(20) };
    },
    {
      get: async () => null,
      save: async (c) => {
        saved.push(c);
        return { created: true };
      },
    },
    new AbortController().signal,
  );
  expect(out.map((o) => o.status)).toEqual(["login", "unavailable", "ok"]);
  expect(saved.map((c) => c.source.url)).toEqual([urls[2]!]);
  expect(saved[0]?.captureMethod).toBe("browser-rendered");
});

test("the personal tool requires separate read approval and a real session miss before login", async () => {
  const origin = "http://127.0.0.1:5261",
    url = "https://www.xiaohongshu.com/explore/test";
  const headers = {
    Origin: origin,
    Host: new URL(origin).host,
    "X-Lumen-Intent": "reviewed",
    "Content-Type": "application/json",
  };
  const actions: boolean[] = [];
  let authenticated = false;
  const app = createApp({
    channels: {
      origin,
      reader: async () => ({ status: "login" }),
      reach: async (r) => {
        if (!("login" in r)) throw Error();
        actions.push(r.login);
        if (r.login) {
          authenticated = true;
          return { opened: true };
        }
        return authenticated
          ? { items: [{ title: "私人摘录", date: "", url, excerpt: "仅本机" }] }
          : { error: "NEED_LOGIN" };
      },
    },
    sourceStore: {
      get: async () => null,
      save: async () => {
        throw Error("must not persist");
      },
    },
  });
  const post = (endpoint: string, body: object) =>
    app.request(origin + "/api/channels/" + endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  const read = { approved: true, site: "xiaohongshu", detail: true, url, login: false };
  expect((await post("public", { approved: true, url })).status).toBe(401);
  expect((await post("personal", { ...read, login: true })).status).toBe(403);
  expect((await post("personal", { ...read, approved: false })).status).toBe(400);
  expect(actions).toHaveLength(0);
  expect(await (await post("personal", read)).json()).toEqual({ error: "NEED_LOGIN" });
  expect(await (await post("personal", { ...read, login: true })).json()).toEqual({ opened: true });
  expect((await (await post("personal", read)).json()).items[0].excerpt).toBe("仅本机");
  expect((await post("personal", read)).status).toBe(200);
  expect(actions).toEqual([false, true, false, false]);
});

test("private browser requests require explicit local review and never publish the page", async () => {
  const origin = "http://127.0.0.1:5261",
    url = "https://dept.example.org/portal";
  const session = crypto.randomUUID();
  let calls = 0,
    saves = 0;
  const received: unknown[] = [];
  const app = createApp({
    channels: {
      origin,
      browser: async (req) => {
        calls++;
        if (req.action === "open") return { opened: true };
        return {
          title: "个人页面",
          excerpt: "开头。仅此段。结尾。",
          selected: true,
          private: "not-for-export",
        };
      },
    },
    sourceStore: {
      save: async () => {
        saves++;
        return { created: true };
      },
      get: async () => null,
    },
    researcher: async (input) => {
      received.push(input);
      return {
        passages: [{ text: "原文", citations: [{ document: "D1", quote: "仅此段" }] }],
        unanswered: [],
      };
    },
  });
  const post = (body: object, action = "site", from = origin) =>
    app.request(origin + "/api/channels/personal/" + action, {
      method: "POST",
      headers: {
        Origin: from,
        Host: new URL(origin).host,
        "X-Lumen-Intent": "reviewed",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const input = { session, approved: true, url, action: "open" };
  expect((await post(input, "site", "https://other.example.org")).status).toBe(403);
  for (const patch of [
    { approved: false },
    { url: "https://127.0.0.1/" },
    { cookie: "denied" },
    { action: "submit" },
  ])
    expect((await post({ ...input, ...patch })).status).toBe(403);
  expect(calls).toBe(0);
  expect(await (await post(input)).json()).toEqual({ opened: true });
  const result = await (await post({ ...input, action: "read" })).json();
  expect(JSON.stringify(result)).not.toContain("not-for-export");
  expect(received).toHaveLength(0);
  const item = result.items[0],
    request = {
      reviewId: item.reviewId,
      original: item.excerpt,
      excerpt: "仅此段",
      question: "写了什么？",
      useModel: true,
      permissionConfirmed: true,
    };
  expect((await post({ ...request, permissionConfirmed: false }, "analyze")).status).toBe(403);
  expect((await post(request, "analyze")).status).toBe(200);
  expect(received).toHaveLength(1);
  expect(JSON.stringify(received)).not.toContain("开头");
  expect(JSON.stringify(received)).not.toContain(url);
  expect(saves).toBe(0);
});
