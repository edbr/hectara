import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: { baseURL },
  webServer: {
    command: "serve out -l tcp://127.0.0.1:4173",
    url: baseURL,
  },
});
