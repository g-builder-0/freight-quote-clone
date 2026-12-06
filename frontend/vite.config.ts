import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// In development the browser talks only to Vite, which forwards /api to Django.
// One origin means no CORS setup is needed on the back end.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
  test: {
    environment: "jsdom",
    // Slice 11: the form draft lives in local storage, so every test starts with it empty.
    setupFiles: ["./src/test/setup.ts"],
  },
});
