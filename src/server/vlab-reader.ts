import { PageRead, PublicLink, type PublicReader } from "../domain/public-link";
import pages from "../../data/rendered-pages.json" with { type: "json" };

// Keep the fixed-ID route for existing rendered pages.
export async function vlabReader(url: string, signal: AbortSignal) {
  const page = ["jobs", "research"][pages.indexOf(url)];
  if (!page) throw Error("Unsupported public page");
  const response = await fetch("http://localhost/" + page, {
    method: "POST",
    unix: process.env.LUMEN_RENDER_SOCKET!,
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(42000)]),
  });
  if (!response.ok) throw Error("Renderer unavailable");
  const result = (await response.json()) as { page: string; text: string };
  if (
    result.page !== page ||
    typeof result.text !== "string" ||
    result.text.length < 200 ||
    result.text.length > 120000
  )
    throw Error("Invalid page");
  return result.text;
}

// Only the reviewed URL crosses the private socket. The worker validates it
// again before pinning the destination and handling browser subrequests.
export const vlabPublicReader: PublicReader = async (value, signal) => {
  const url = PublicLink.parse(value);
  const response = await fetch("http://localhost/public", {
    method: "POST",
    unix: process.env.LUMEN_RENDER_SOCKET!,
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(42000)]),
  });
  if (!response.ok) throw Error("Public reader unavailable");
  return PageRead.parse(await response.json());
};
