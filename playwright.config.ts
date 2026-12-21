import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    {
      name: "firefox",
      testMatch: "**/audit.spec.ts",
      use: { browserName: "firefox" },
    },
    {
      name: "webkit",
      testMatch: "**/audit.spec.ts",
      use: { browserName: "webkit" },
    },
  ],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    timeout: 120_000,
    env: {
      CLOUD_RU_API_KEY: "clarity-e2e-test-only",
      CLOUD_RU_MODEL: "deepseek-ai/DeepSeek-V4.1-Flash-1214",
      NODE_OPTIONS: [process.env.NODE_OPTIONS, '--import="./tests/e2e/mock-cloud.mjs"']
        .filter(Boolean).join(" "),
    },
  },
});
