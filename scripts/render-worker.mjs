// Run from the existing isolated renderer directory. The fixed SSH command
// carries one URL at a time. Browser cookies and student identities stay out.
import { spawn, execFile } from "node:child_process";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";

const pages = JSON.parse(readFileSync("data/rendered-pages.json", "utf8"));
const targets = new Map([
  ["jobs", pages[0]],
  ["research", pages[1]],
  ["institutes", pages[2]],
]);
const link = spawn("ssh", ["-F", "./ssh.conf", "-T", "lumen-render-origin"], {
  stdio: ["pipe", "pipe", "ignore"],
});
link.on("close", () => process.exit(1));
link.stdin.on("error", () => process.exit(1));
const options = {
  timeout: 39000,
  maxBuffer: 800000,
  env: {
    PATH: "/usr/bin:/bin",
    LANG: "C.UTF-8",
    HOME: process.env.HOME,
    CAMPUS_LUMEN_CHROMIUM:
      process.env.CAMPUS_LUMEN_CHROMIUM ??
      process.cwd() + "/chrome-headless-shell-linux64/chrome-headless-shell",
  },
};
for await (const line of createInterface({ input: link.stdout })) {
  let task;
  try {
    task = JSON.parse(line);
  } catch {
    continue;
  }
  if (typeof task?.id !== "string" || task.id.length > 48) continue;
  const reply = { id: task.id };
  try {
    if (task.page === "public") {
      if (typeof task.url !== "string" || task.url.length > 2048) continue;
      // Bundled scripts/anonymous-page.ts validates URLs, pins addresses and
      // checks each subrequest. Never pass an arbitrary URL to render-public.
      const job = promisify(execFile)(process.execPath, ["reader.cjs"], options);
      job.child.stdin.on("error", () => {});
      job.child.stdin.end(JSON.stringify({ url: task.url }));
      reply.result = JSON.parse((await job).stdout);
    } else if (targets.has(task.page) && targets.get(task.page)) {
      const job = await promisify(execFile)(
        process.execPath,
        ["scripts/render-public.mjs", targets.get(task.page)],
        options,
      );
      reply.text = job.stdout;
    }
  } catch {}
  link.stdin.write(JSON.stringify(reply) + "\n");
}
