import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  forbidOnly: Boolean(process.env.CI),
  webServer: process.env.PLAYWRIGHT_CI_STAGING ? {
    command: "npm run start -- -p 3001",
    url: "http://127.0.0.1:3001",
  } : undefined,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3001",
    trace: "on",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
  ],
});
