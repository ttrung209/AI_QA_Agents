import { expect, test } from "@playwright/test";

test("@requirement preserves a manually entered requirement across the workspace", async ({ page }) => {
  const requirement = "A signed-in user can change their display name.\nKeep the new name after reload.";

  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Requirement", exact: true });
  await expect(page.getByRole("button", { name: "Analyze", exact: true })).toBeDisabled();

  await input.fill(requirement);
  await page.getByRole("button", { name: "Add details" }).click();
  await expect(input).toHaveValue(requirement);
  await expect(page.getByText("Acceptance Criteria (0)")).toBeVisible();

  await page.getByRole("button", { name: "Home", exact: true }).click();
  expect(await input.inputValue()).toBe("Controlled staging verification: mismatched requirement");
  await expect(input).toHaveValue(requirement);
});

test("@provider supports switching AI providers without carrying the previous key", async ({ page }) => {
  await page.goto("/");
  const settings = page.getByRole("button", { name: "Portal settings" });
  await settings.click();

  const provider = page.getByRole("combobox", { name: /Provider/ });
  const key = page.getByLabel("API key", { exact: true });
  await key.fill("playwright-example-value");
  await provider.selectOption("openai");
  await expect(key).toHaveValue("");
  await page.getByLabel("Model", { exact: true }).fill("example-model");
  await page.getByRole("button", { name: "Save Configuration" }).click();

  await page.reload();
  await settings.click();
  await expect(provider).toHaveValue("openai");
  await expect(page.getByLabel("Model", { exact: true })).toHaveValue("example-model");
});
