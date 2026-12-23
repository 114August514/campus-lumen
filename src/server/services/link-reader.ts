import { PageRead, PublicLink, type PublicReader } from "../../domain/public-link";
import { createSourceVersionFromText, type PublicSource } from "../../domain/acquisition";
import { candidateSource } from "./comparison";
import type { SourceStore } from "../source-store";

// The SSH command is fixed. The reviewed URL travels as JSON on stdin.
export const readViaVlab: PublicReader = async (value, signal) => {
  const url = PublicLink.parse(value);
  const proc = Bun.spawn(
    [
      "ssh",
      "-T",
      "-o",
      "BatchMode=yes",
      "-o",
      "StrictHostKeyChecking=yes",
      "-o",
      "ConnectTimeout=8",
      "-o",
      "ClearAllForwardings=yes",
      "-o",
      "ForwardAgent=no",
      "vlab",
      "cd ~/.local/share/campus-lumen-render && CAMPUS_LUMEN_CHROMIUM=$PWD/chrome-headless-shell-linux64/chrome-headless-shell ./node/bin/node reader-56.cjs",
    ],
    {
      stdin: new Blob([JSON.stringify({ url })]),
      stdout: "pipe",
      stderr: "ignore",
      env: {
        PATH: "/usr/bin:/bin",
        HOME: process.env.HOME,
        SSH_AUTH_SOCK: process.env.SSH_AUTH_SOCK,
      },
      signal: AbortSignal.any([signal, AbortSignal.timeout(46000)]),
    },
  );
  const [code, body] = await Promise.all([proc.exited, new Response(proc.stdout).text()]);
  if (code !== 0) throw Error("Public page unavailable");
  return PageRead.parse(JSON.parse(body));
};

export async function readLinks(
  sources: PublicSource[],
  reader: PublicReader,
  store: SourceStore,
  signal: AbortSignal,
) {
  const outcomes = await Promise.all(
    sources.map(async (source) => {
      try {
        const url = PublicLink.parse(source.url);
        const page = await reader(url, signal);
        if (page.status !== "ok") return { status: page.status, url };
        const capture = createSourceVersionFromText(
          { ...source, url, title: page.title || source.title },
          page.text,
          { captureMethod: page.rendered ? "browser-rendered" : "direct-http" },
        );
        signal.throwIfAborted();
        await store.save(capture);
        return {
          status: "ok" as const,
          url,
          source: candidateSource(capture),
          characters: capture.version.content.length,
        };
      } catch {
        return { status: "unavailable" as const, url: source.url };
      }
    }),
  );
  signal.throwIfAborted();
  return outcomes;
}
