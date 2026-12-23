import { copyFileSync, existsSync } from "node:fs";

// Use the product mark for both served and standalone slides.
copyFileSync("../../public/campus-lumen-mark.svg", "public/campus-lumen-mark.svg");

export default {
  resolve: { alias: { "@shikijs/vitepress-twoslash/client": "floating-vue" } },
  define: {
    "import.meta.env.CL_LOCAL_DEMO": JSON.stringify(existsSync("public/Campus-Lumen-1080p.mp4")),
  },
  build: process.env.CL_PORTABLE ? { cssCodeSplit: false, modulePreload: false } : {},
};
