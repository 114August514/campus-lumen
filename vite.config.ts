import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backend = "http://127.0.0.1:" + (process.env.CAMPUS_LUMEN_API_PORT ?? "3001");
export default defineConfig({
  plugins: [react()],
  build: { rollupOptions: { input: { index: "index.html", login: "login.html" } } },
  server: {
    host: "127.0.0.1",
    proxy: { "/api": { target: backend, changeOrigin: false } },
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/data/private/**",
        "**/data/captures/**",
      ],
    },
  },
  preview: { host: "127.0.0.1" },
});
