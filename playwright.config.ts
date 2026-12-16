import { defineConfig, devices } from "@playwright/test";

const stagingPort = Number(process.env.PLAYWRIGHT_STAGING_PORT || 3001);
const stagingUrl = `http://127.0.0.1:${stagingPort}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  forbidOnly: Boolean(process.env.CI),
  webServer: process.env.PLAYWRIGHT_CI_STAGING ? {
    command: `npm run start -- -p ${stagingPort}`,
    url: stagingUrl,
  } : undefined,
  use: {
    baseURL: process.env.PLAYWRIGHT_CI_STAGING ? stagingUrl : process.env.PLAYWRIGHT_BASE_URL || stagingUrl,
    trace: "on",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
  ],
});
