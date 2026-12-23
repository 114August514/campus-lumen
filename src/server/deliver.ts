import { fileURLToPath } from "node:url";
const script = fileURLToPath(new URL("./scripts/trial-mail.py", import.meta.url));
export async function deliver(address: string, code: string) {
  const task = Bun.spawn(
    [
      "uv",
      "run",
      "--no-cache",
      "--offline",
      "--no-project",
      "--python",
      process.env.LUMEN_PYTHON ?? "python3",
      "python",
      "-I",
      "-B",
      script,
    ],
    {
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        CREDENTIALS_DIRECTORY: process.env.CREDENTIALS_DIRECTORY,
        UV_NO_PROGRESS: "1",
      },
      stdin: new Blob([JSON.stringify({ address, code })]),
      stdout: "ignore",
      stderr: "ignore",
      signal: AbortSignal.timeout(30_000),
    },
  );
  if ((await task.exited) !== 0) throw Error("Mail unavailable");
}
