import { defineConfig {(base: "/very-mythic-quests/")}, } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

export default defineConfig({
  plugins: [react()],
  server: {
    cors: true,
    port: 5173
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        modal: resolve(__dirname, "modal.html")
      }
    }
  }
});
