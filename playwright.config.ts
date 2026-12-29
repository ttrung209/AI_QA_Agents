import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const stagingPort = Number(process.env.PLAYWRIGHT_STAGING_PORT || 3001);
const stagingUrl = `http://127.0.0.1:${stagingPort}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  forbidOnly: Boolean(process.env.CI),
  webServer: process.env.PLAYWRIGHT_CI_STAGING ? {
    command: `node --import tsx e2e/bootstrap-assistant.ts && npm run start -- -H 127.0.0.1 -p ${stagingPort}`,
    env: { QA_DB_PATH: join(mkdtempSync(join(tmpdir(), "qa-legacy-e2e-")), "workspace.sqlite"), QA_PUBLIC_ORIGIN: stagingUrl },
    url: stagingUrl,
  } : undefined,
  use: {
    baseURL: process.env.PLAYWRIGHT_CI_STAGING ? stagingUrl : process.env.PLAYWRIGHT_BASE_URL || stagingUrl,
    trace: "on",
    launchOptions: process.env.QA_CHROMIUM_EXECUTABLE ? {executablePath:process.env.QA_CHROMIUM_EXECUTABLE} : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
  ],
});
