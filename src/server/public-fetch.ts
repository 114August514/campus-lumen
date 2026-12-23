import { resolve4 } from "node:dns/promises";
import { get } from "node:https";
import { publicAddress } from "./public-address";
import { load } from "cheerio";
import { extractText } from "../domain/acquisition";
import { PublicLink, type PageRead } from "../domain/public-link";

export { publicAddress };

export type PublicResponse = { status: number; mime: string; body: Buffer };
// Connect to the validated address, retaining TLS hostname verification.
// Never inherit proxy credentials, send cookies, or follow HTTP redirects.
export async function pinnedRequest(raw: string, signal: AbortSignal): Promise<PublicResponse> {
  const url = new URL(PublicLink.parse(raw));
  const addresses = await resolve4(url.hostname);
  if (!addresses.length || !addresses.every(publicAddress)) throw Error("Non-public address");
  return new Promise((resolve, reject) => {
    const req = get(
      {
        hostname: addresses[0]!,
        port: 443,
        servername: url.hostname,
        agent: false,
        path: url.pathname + url.search,
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        headers: {
          Host: url.hostname,
          "User-Agent": "CampusLumen/2.0",
          Accept: "*/*",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const mime = res.headers["content-type"] ?? "";
        if (status !== 200) {
          res.destroy();
          resolve({ status, mime, body: Buffer.alloc(0) });
          return;
        }
        const chunks: Buffer[] = [];
        let bytes = 0;
        res.on("error", reject);
        res.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > 2_000_000) {
            res.destroy(Error("Document too large"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, mime, body: Buffer.concat(chunks) }));
      },
    );
    req.on("error", reject);
  });
}

export function inspectPage(response: PublicResponse): PageRead | { status: "dynamic" } {
  const { status, mime, body } = response;
  if (status === 401) return { status: "login" };
  if (status !== 200 || !/^text\/(html|plain)\b/i.test(mime)) return { status: "blocked" };
  const source = body.toString("utf8");
  if (/^text\/plain/i.test(mime))
    return source.trim().length >= 80
      ? { status: "ok", title: "", text: source.trim().slice(0, 120000), rendered: false }
      : { status: "unavailable" };
  const $ = load(source);
  const text = extractText(source);
  if (
    $('iframe[src*="captcha"],[data-sitekey],input[autocomplete="one-time-code"]').length &&
    text.length < 200
  )
    return { status: "blocked" };
  if ($('form input[type="password"]').length && !$("article").length && text.length < 200)
    return { status: "login" };
  if (text.length >= 80)
    return {
      status: "ok",
      text: text.slice(0, 120000),
      title: $("title").first().text().trim().slice(0, 250),
      rendered: false,
    };
  return { status: $("script").length ? "dynamic" : "unavailable" };
}
