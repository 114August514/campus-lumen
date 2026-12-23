// Runs in the existing Vlab Playwright installation, one public page per process.
import { chromium } from "playwright";
import { PublicLink, type PageRead } from "../src/domain/public-link";
import { inspectPage, pinnedRequest, type PublicResponse } from "../src/server/public-fetch";
import rendered from "../data/rendered-pages.json";
import { readFileSync } from "node:fs";

async function read(url: string): Promise<PageRead> {
  const signal = AbortSignal.timeout(32000);
  const first = await pinnedRequest(url, signal);
  const result = inspectPage(first);
  if (result.status !== "dynamic" && !(result.status === "ok" && rendered.includes(url)))
    return result;
  const site = new URL(url).origin;
  const browser = await chromium.launch({
    executablePath: process.env.CAMPUS_LUMEN_CHROMIUM!,
    chromiumSandbox: true,
    timeout: 12000,
    args: [
      "--host-resolver-rules=MAP * ~NOTFOUND",
      "--proxy-server=http://127.0.0.1:0",
      "--proxy-bypass-list=<-loopback>",
      "--disable-quic",
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    ],
  });
  try {
    const page = await browser.newPage({
      acceptDownloads: false,
      serviceWorkers: "block",
      locale: "zh-CN",
    });
    const context = page.context();
    await context.routeWebSocket("**/*", (ws) => ws.close());
    let requests = 0,
      bytes = 0;
    await context.route("**/*", async (route) => {
      const req = route.request();
      try {
        const target = PublicLink.parse(req.url());
        if (
          ++requests > 48 ||
          req.method() !== "GET" ||
          req.redirectedFrom() ||
          new URL(target).origin !== site ||
          (req.isNavigationRequest() && (target !== url || req.frame() !== page.mainFrame())) ||
          !["document", "script", "stylesheet", "fetch", "xhr"].includes(req.resourceType())
        )
          return route.abort();
        // Chromium never connects to a target directly. No browser headers, cookies or redirects are forwarded.
        const r: PublicResponse = req.isNavigationRequest()
          ? first
          : await pinnedRequest(target, signal);
        bytes += r.body.length;
        if (r.status !== 200 || bytes > 8_000_000) return route.abort();
        return await route.fulfill({ status: 200, body: r.body, contentType: r.mime });
      } catch {
        return route.abort().catch(() => {});
      }
    });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 14000 });
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    if (page.url() !== url || signal.aborted) return { status: "unavailable" };
    const main = page.locator("main,article,[role=main]").first();
    const text = (
      await ((await main.count()) ? main : page.locator("body")).innerText({ timeout: 2500 })
    ).trim();
    if (
      await page
        .locator('iframe[src*="captcha"],[data-sitekey],input[autocomplete="one-time-code"]')
        .first()
        .isVisible()
    )
      return { status: "blocked" };
    if (
      text.length < 200 &&
      (await page.locator('form input[type="password"]').first().isVisible())
    )
      return { status: "login" };
    if (text.length < 80) return { status: "unavailable" };
    return {
      status: "ok",
      title: (await page.title()).slice(0, 250),
      text: text.slice(0, 120000),
      rendered: true,
    };
  } finally {
    await browser.close();
  }
}
async function main() {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    return await read(PublicLink.parse(input.url));
  } catch {
    return { status: "unavailable" };
  }
}
main().then((result) => process.stdout.write(JSON.stringify(result)));
