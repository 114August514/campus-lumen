import { existsSync } from "node:fs";
import { chromium } from "playwright-chromium";

export const browserPath =
  process.env.CHROME ||
  ["/usr/bin/chromium", "/usr/bin/google-chrome", chromium.executablePath()].find(existsSync);

if (!browserPath) throw new Error("请安装 Chromium 或设置 CHROME 为浏览器可执行文件路径。");
