import { test as base } from "@playwright/test";
import { assistantTestCredentials } from "./assistant-test-account";

export { expect } from "@playwright/test";

export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    if (!baseURL) throw new Error("Set a Playwright base URL.");
    const origin = new URL(baseURL).origin;
    const response = await page.request.post(origin + "/api/commercial/login", {
      headers: { origin },
      data: assistantTestCredentials(),
    });
    if (!response.ok()) throw new Error(`Assistant test sign-in failed (HTTP ${response.status()}).`);
    await use(page);
  },
});
