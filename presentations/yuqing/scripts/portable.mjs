import fs from "node:fs";
import path from "node:path";
import { rolldown } from "rolldown";
const base = ".portable";
const read = (f) => fs.readFileSync(path.join(base, f), "utf8");
const media = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
};
const uri = (f) =>
  "data:" +
  media[path.extname(f)] +
  ";base64," +
  fs.readFileSync(path.join(base, f)).toString("base64");
const source = read("index.html");
const main = source.match(/<script type="module"[^>]*src="([^"]+)"/)[1];
const bundle = await rolldown({ input: path.resolve(path.join(base, main)) });
const { output } = await bundle.generate({ format: "es", codeSplitting: false, minify: true });
await bundle.close();
if (output.length !== 1) throw Error("Unexpected chunk count");
let js = output[0].code;
const css = Array.from(source.matchAll(/<link rel="stylesheet"[^>]+href="([^"]+)"/g))
  .map((m) => read(m[1]))
  .join("\n")
  .replace(/url\(["']?(\/assets\/[^)"']+)["']?\)/g, (_, p) => "url(" + uri(p) + ")");
js = js.replace(/\/assets\/logo-[A-Za-z0-9_-]+\.png/g, (p) => uri(p));
const movie = path.join(base, "Campus-Lumen-1080p.mp4");
const film = fs.existsSync(movie) ? fs.readFileSync(movie).toString("base64") : "";
for (const asset of fs.readdirSync("public")) {
  if (asset.endsWith(".mp4")) continue;
  const f = "/" + asset;
  if (!js.includes(f)) continue;
  js = js.replaceAll(f, () => uri(f));
}
const html = [
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Campus Lumen · 余庆杯答辩</title><link rel="icon" href="' +
    uri("campus-lumen-mark.svg") +
    '">',
  "<style>" +
    css +
    '</style></head><body><div id="app"></div><div id="mermaid-rendering-container"></div>',
  '<script id="cl-demo-embedded" type="application/octet-stream">' + film + "</script>",
  '<script type="module">' + js.replace(/<\/script/gi, "<\\/script") + "</script></body></html>",
].join("\n");
fs.writeFileSync("Campus-Lumen.html", html);
console.log(film ? "离线放映版已内嵌本地影片" : "离线放映版可按 V 选择本地影片");
