import { test, expect } from '@playwright/test';
test('TC-PHASE2 generated spec', async ({ page }) => {
  await page.goto('https://qaagent.minhstudy.com');
  await expect(page.locator('body')).toBeVisible();
});
