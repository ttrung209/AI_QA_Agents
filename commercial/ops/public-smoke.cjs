/* Read-only production public smoke; does not log in or mutate the workspace. */
const { chromium, devices } = require("playwright");
const assert = require("node:assert/strict");
const origin = "https://qaagent.minhstudy.com";
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [profile, options] of [
      ["desktop", { viewport: { width: 1440, height: 900 } }],
      ["mobile", { ...devices["iPhone 13"], viewport: { width: 390, height: 844 } }],
    ]) {
      const context = await browser.newContext(options);
      try {
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", err => errors.push(err.name));
        const response = await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 30000 });
        assert.equal(response.status(), 200);
        await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor({ timeout: 20000 });
        await page.getByLabel("Email", { exact: true }).waitFor();
        await page.getByLabel("Password", { exact: true }).waitFor();
        assert.equal(await page.getByRole("button", { name: "Sign in", exact: true }).isVisible(), true);
        const measured = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, height: innerHeight }));
        assert.ok(measured.scrollWidth <= measured.width, "Horizontal overflow");
        assert.deepEqual(errors, []);
        const health = await context.request.get(origin + "/api/commercial/health");
        assert.equal(health.status(), 200);
        const unauth = await context.request.get(origin + "/api/commercial/session");
        assert.equal(unauth.status(), 401);
        console.log(JSON.stringify({ profile, ...measured, login: "PASS", publicHealth: 200, unauthorizedSession: 401, pageErrors: errors.length }));
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error("Public smoke failed: " + error.message); process.exitCode = 1; });

