import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "node:path";

export default defineConfig({
  base: "/partner/",
  plugins: [vue()],
  build: {
    outDir: path.resolve(__dirname, "../web/public/partner"),
    emptyOutDir: true,
  },
});
