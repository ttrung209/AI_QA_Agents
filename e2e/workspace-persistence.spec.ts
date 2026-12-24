import { expect, test } from "./assistant-fixture";

test("persists the workspace requirement across a reload", async ({ page }) => {
  await page.goto("/assistant");
  const requirement = "Phase 1 persistence verification requirement";
  const input = page.getByRole("textbox", { name: "Requirement", exact: true });
  await input.fill(requirement);
  await page.reload();
  await expect(input).toHaveValue(requirement);
});
