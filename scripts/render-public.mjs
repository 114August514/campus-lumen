// An isolated single page, not an account browser or a general fetch service.
import { chromium } from "playwright";
import pages from "../data/rendered-pages.json" with { type: "json" };

const url = process.argv[2];
if (!pages.includes(url)) throw new Error("Not a reviewed page");
const site = new URL(url).origin;
const browser = await chromium.launch({
  executablePath: process.env.CAMPUS_LUMEN_CHROMIUM,
  chromiumSandbox: true,
  timeout: 12000,
});
try {
  const page = await browser.newPage({
    acceptDownloads: false,
    serviceWorkers: "block",
    locale: "zh-CN",
  });
  const context = page.context();
  await context.route("**/*", (route) => {
    const req = route.request();
    if (
      req.method() !== "GET" ||
      req.redirectedFrom() ||
      new URL(req.url()).origin !== site ||
      (req.isNavigationRequest() && req.url() !== url) ||
      !["document", "script", "stylesheet", "fetch", "xhr"].includes(req.resourceType())
    )
      return route.abort();
    return route.continue();
  });
  await context.routeWebSocket("**/*", (ws) => ws.close());
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 14000 });
  if (response?.status() !== 200 || page.url() !== url) throw new Error("Unavailable");
  // The reviewed job views render their role sections under a main heading.
  await page.locator("main h2").first().waitFor({ state: "visible", timeout: 6500 });
  await page.waitForFunction(
    () => document.querySelector("main")?.innerText.trim().length >= 200,
    undefined,
    { timeout: 6500 },
  );
  const body = (await page.locator("main").innerText()).trim();
  if (page.url() !== url || body.length < 200 || body.length > 120000)
    throw new Error("No usable page");
  process.stdout.write(body);
} finally {
  await browser.close();
}
