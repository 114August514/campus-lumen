// Interactive, per-origin Chromium. No remote debugging port, cookie export or login automation.
import { chromium } from "playwright";
import { Server, RequestError } from "proxy-chain";
import { randomUUID, createHash } from "node:crypto";
import { resolve4 } from "node:dns/promises";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { publicAddress } from "../src/server/public-address.ts";
import { PublicLink, publicLink } from "../src/domain/public-link.ts";

async function resolvePublic(host, allowSecureDns) {
  let ips = await resolve4(host);
  // Some desktop resolvers return synthetic benchmark addresses for all public sites.
  if (ips.length && ips.every((ip) => /^198\.(18|19)\./.test(ip))) {
    if (!allowSecureDns) throw Error("DNS_CONFIRM");
    const r = await fetch(
      "https://cloudflare-dns.com/dns-query?type=A&name=" + encodeURIComponent(host),
      {
        headers: { accept: "application/dns-json" },
        redirect: "error",
        signal: AbortSignal.timeout(6500),
      },
    );
    if (!r.ok) throw Error("UNAVAILABLE");
    ips = (await r.json()).Answer?.filter((a) => a.type === 1).map((a) => a.data) ?? [];
  }
  if (!ips.length || !ips.every(publicAddress)) throw Error("BLOCKED");
  return ips[0];
}

async function open(target, secureDns) {
  const url = new URL(PublicLink.parse(target));
  const password = randomUUID();
  const pinned = new Map([[url.hostname, await resolvePublic(url.hostname, secureDns)]]);
  // CONNECT only. The browser owns TLS including all session data. Apply this
  // to redirects, new tabs and subresources too, without inspecting their contents.
  const proxy = new Server({
    host: "127.0.0.1",
    port: 0,
    prepareRequestFunction: async (info) => {
      if (info.password !== password || info.username !== "local")
        return { requestAuthentication: true };
      const host = info.hostname.toLowerCase();
      if (info.isHttp || info.port !== 443 || !publicLink("https://" + host + "/"))
        throw new RequestError("Denied", 403);
      let ip = pinned.get(host);
      if (!ip) {
        try {
          ip = await resolvePublic(host, secureDns);
        } catch {
          throw new RequestError("Denied", 403);
        }
        pinned.set(host, ip);
      }
      return {
        ipFamily: 4,
        dnsLookup: (name, opts, done) => {
          if (name.toLowerCase() !== host) return done(Error("Host changed"));
          if (opts.all) done(null, [{ address: ip, family: 4 }]);
          else done(null, ip, 4);
        },
      };
    },
  });
  const profile = join(
    process.env.LUMEN_SITE_DIR,
    createHash("sha256").update(url.origin).digest("hex"),
  );
  await mkdir(profile, { recursive: true, mode: 0o700 });
  await proxy.listen();
  let context;
  const close = async () => {
    await context?.close().catch(() => {});
    await proxy.close(true);
  };
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CAMPUS_LUMEN_CHROMIUM,
      headless: false,
      chromiumSandbox: true,
      acceptDownloads: false,
      serviceWorkers: "block",
      viewport: null,
      ignoreDefaultArgs: ["--password-store=basic", "--use-mock-keychain"],
      proxy: {
        server: "http://127.0.0.1:" + proxy.port,
        username: "local",
        password,
        bypass: "<-loopback>",
      },
      args: [
        "--disable-quic",
        "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
        "--disable-background-networking",
        "--disable-sync",
        "--no-first-run",
        "--disable-features=PasswordManagerOnboarding",
      ],
    });
    const page = context.pages()[0] ?? (await context.newPage());
    // Do not observe form input, screenshots, headers, storage or unrelated tabs.
    const visit = async () => {
      await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.bringToFront();
    };
    await visit();
    const read = async () => {
      if (page.isClosed()) return { error: "CLOSED" };
      return page.evaluate((expected) => {
        if (location.href.split("#")[0] !== expected) return { error: "DIFFERENT_PAGE" };
        const shown = (s) =>
          Array.from(document.querySelectorAll(s)).some((el) => el.getClientRects().length);
        if (
          shown(
            'input[type="password"],input[autocomplete="one-time-code"],iframe[src*="captcha"],[data-sitekey]',
          )
        )
          return { error: "LOGIN_PENDING" };
        const root = document.querySelector("article,main,[role=main]") ?? document.body;
        if (shown('textarea,[contenteditable="true"]') && !window.getSelection()?.toString().trim())
          return { error: "SELECT_TEXT" };
        const selected = window.getSelection();
        const selection = selected && !selected.isCollapsed ? selected.toString().trim() : "";
        const text = selection || root.innerText.trim();
        if (!text || text.length > 1000000) return { error: text ? "SELECT_TEXT" : "EMPTY" };
        const clean = (s) => s.replace(/https?:\/\/\S+/gi, "[链接]");
        return {
          title: clean(document.title) || location.hostname,
          excerpt: clean(text),
          selected: !!selection,
        };
      }, url.href);
    };
    return { read, visit, close };
  } catch (e) {
    await close();
    throw e;
  }
}

async function main() {
  const lines = createInterface({ input: process.stdin });
  let site;
  const send = (v) => process.stdout.write(JSON.stringify(v) + "\n");
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await site?.close();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  try {
    for await (const line of lines) {
      const cmd = JSON.parse(line);
      if (!site) {
        site = await open(cmd.url, cmd.secureDns === true);
        send({ opened: true });
      } else if (cmd.action === "return") {
        await site.visit();
        send({ opened: true });
      } else if (cmd.action === "read") send(await site.read());
      else break;
    }
  } catch (e) {
    send({ error: ["BLOCKED", "DNS_CONFIRM"].includes(e.message) ? e.message : "UNAVAILABLE" });
  } finally {
    await stop();
  }
}
main();
