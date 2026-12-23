import { execFileSync } from "node:child_process";
import { browserPath } from "./browser.mjs";

execFileSync(
  process.execPath,
  [
    "node_modules/@slidev/cli/bin/slidev.mjs",
    "export",
    "slides.md",
    "--output",
    "Campus-Lumen.pdf",
    "--with-toc",
    "--wait",
    "1450",
    "--executable-path",
    browserPath,
  ],
  { stdio: "inherit" },
);
